/* Liquidazione: il compenso matura alla conferma e si trasferisce al coach
   entro 3 giorni lavorativi. Trasferire (CORDA → saldo Stripe del coach) e
   ricevere sul conto (versamento) sono due cose diverse: il versamento
   segue il calendario dell'account del coach. */
import type { Db } from "../db.js";
import { inTx } from "../db.js";
import type { Regole } from "../config.js";
import type { Gateway } from "../stripe/gateway.js";
import { scriviMovimento } from "./registro.js";

/* aggiunge n giorni lavorativi (lun–ven) */
export function piuGiorniLavorativi(d: Date, n: number): Date {
  const x = new Date(d);
  let aggiunti = 0;
  while (aggiunti < n) {
    x.setUTCDate(x.getUTCDate() + 1);
    const g = x.getUTCDay();
    if (g !== 0 && g !== 6) aggiunti++;
  }
  return x;
}

/* Maturazioni non ancora coperte da un trasferimento riuscito o in corso. */
async function maturazioniAperte(db: Db) {
  const r = await db.query(
    `select m.id, m.coach_id, m.importo_cents, m.valuta, m.creato_il, c.stripe_account_id, c.stripe_trasferimenti_attivi
       from movimento m join profilo_coach c on c.utente_id = m.coach_id
      where m.tipo = 'maturazione_compenso' and m.importo_cents > 0
        and not exists (select 1 from trasferimento t where m.id = any(t.maturazioni) and t.stato in ('in_corso','eseguito'))
      order by m.coach_id, m.id`);
  return r.rows;
}

export async function liquida(db: Db, gw: Gateway, ora: Date, regole: Regole) {
  const report = { trasferiti: [] as string[], bloccati: [] as Array<{ coach: string; motivo: string; in_ritardo: boolean }>, falliti: [] as string[] };

  // 1) trasferimenti rimasti "in_corso" (es. crash dopo la chiamata): si
  //    ripetono con la stessa chiave, Stripe restituisce lo stesso trasferimento
  const sospesi = (await db.query("select id from trasferimento where stato = 'in_corso'")).rows;
  for (const t of sospesi) await eseguiTrasferimento(db, gw, t.id, report);

  // 2) nuove maturazioni, raggruppate per coach
  const aperte = await maturazioniAperte(db);
  const perCoach = new Map<string, typeof aperte>();
  for (const m of aperte) perCoach.set(m.coach_id, [...(perCoach.get(m.coach_id) ?? []), m]);

  let disponibile = perCoach.size ? await gw.saldoDisponibile("EUR") : 0;
  for (const [coachId, righe] of perCoach) {
    const scadenza = piuGiorniLavorativi(new Date(righe[0].creato_il), regole.giorniLavorativiLiquidazione);
    const inRitardo = ora.getTime() > scadenza.getTime();
    const c = righe[0];
    if (!c.stripe_account_id || !c.stripe_trasferimenti_attivi) {
      report.bloccati.push({ coach: coachId, motivo: "verifica Stripe incompleta", in_ritardo: inRitardo });
      continue;
    }
    const totale = righe.reduce((s: number, m: any) => s + m.importo_cents, 0);
    // il saldo della piattaforma deve coprire i trasferimenti dovuti
    if (totale > disponibile) {
      report.bloccati.push({ coach: coachId, motivo: `saldo piattaforma insufficiente (${disponibile} < ${totale})`, in_ritardo: inRitardo });
      continue;
    }
    disponibile -= totale;
    const t = await db.query(
      `insert into trasferimento (coach_id, importo_cents, valuta, maturazioni, chiave_idem) values ($1,$2,'EUR',$3, gen_random_uuid()::text) returning id`,
      [coachId, totale, righe.map((m: any) => m.id)]);
    await eseguiTrasferimento(db, gw, t.rows[0].id, report);
  }
  return report;
}

async function eseguiTrasferimento(db: Db, gw: Gateway, id: string, report: { trasferiti: string[]; falliti: string[] }) {
  const t = (await db.query(
    `select t.*, c.stripe_account_id from trasferimento t join profilo_coach c on c.utente_id = t.coach_id where t.id = $1`, [id])).rows[0];
  try {
    const x = await gw.creaTrasferimento({ accountId: t.stripe_account_id, importoCents: t.importo_cents, valuta: t.valuta,
      chiave: `trasferimento:${t.id}`, gruppo: `coach_${t.coach_id}`, descrizione: `CORDA compensi (${t.maturazioni.length} sessioni)` });
    await inTx(db, async (tx) => {
      const u = await tx.query("update trasferimento set stato = 'eseguito', stripe_transfer_id = $2 where id = $1 and stato = 'in_corso' returning id", [t.id, x.id]);
      if (!u.rowCount) return;
      await scriviMovimento(tx, { tipo: "trasferimento_coach", chiave: `trasferimento:${t.id}`, coachId: t.coach_id,
        conto: "compenso_coach", importoCents: -t.importo_cents, valuta: t.valuta,
        condizioni: { trasferimento: t.id, stripe_transfer: x.id, maturazioni: t.maturazioni } });
    });
    report.trasferiti.push(t.id);
  } catch (e) {
    // Solo un rifiuto certo di Stripe chiude il trasferimento come fallito.
    // Un errore di rete o un 5xx non dice se il trasferimento è avvenuto:
    // resta "in_corso" e il prossimo giro lo ripete con la STESSA chiave di
    // idempotenza, così Stripe non può eseguirlo due volte.
    const tipo = (e as any)?.type;
    const rifiutoCerto = tipo === "StripeInvalidRequestError" || tipo === "StripePermissionError" || tipo === "StripeCardError";
    const msg = String((e as Error).message).slice(0, 500);
    if (rifiutoCerto) await db.query("update trasferimento set stato = 'fallito', errore = $2 where id = $1 and stato = 'in_corso'", [t.id, msg]);
    else await db.query("update trasferimento set errore = $2 where id = $1", [t.id, msg]);
    report.falliti.push(t.id);
  }
}

/* Estratto del coach: maturato, trasferito, in attesa. */
export async function estrattoCoach(db: Db, coachId: string) {
  const r = await db.query(
    `select m.id, m.creato_il, m.tipo, m.sessione_id, m.importo_cents, m.valuta, m.condizioni
       from movimento m where m.coach_id = $1 and m.conto = 'compenso_coach' order by m.id desc limit 500`, [coachId]);
  const tot = await db.query(
    `select coalesce(sum(importo_cents) filter (where tipo = 'maturazione_compenso'),0)::bigint as maturato,
            coalesce(-sum(importo_cents) filter (where tipo = 'trasferimento_coach'),0)::bigint as trasferito
       from movimento where coach_id = $1 and conto = 'compenso_coach'`, [coachId]);
  const { maturato, trasferito } = tot.rows[0];
  return { maturato_cents: maturato, trasferito_cents: trasferito, da_trasferire_cents: maturato - trasferito, movimenti: r.rows };
}
