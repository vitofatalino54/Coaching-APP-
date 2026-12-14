/* Rimborso delle ore non utilizzate con un coach. Sempre possibile.
   - Ore consumate rivalutate al prezzo del pacchetto corrispondente a quante
     se ne sono usate davvero (listino salvato al momento dell'acquisto).
   - Credito CORDA: nessuna trattenuta. Contanti: trattenuta (TRATTENUTA_CONTANTI_BP).
   - Recesso (primi N giorni dall'acquisto, configurabile): rimborso pieno
     della parte non fruita, senza ricalcolo né trattenuta, compresa la quota
     del costo di servizio delle ore non usate. Dopo il recesso il costo di
     servizio non si rimborsa (il pagamento è stato fatto davvero). */
import type { Db, Tx } from "../db.js";
import type { Regole } from "../config.js";
import { inTx } from "../db.js";
import { err } from "../errori.js";
import type { Gateway } from "../stripe/gateway.js";
import { unaVolta } from "./idempotenza.js";
import { lottiDisponibili, quotaBp, scriviMovimento } from "./registro.js";

type Listino = Array<{ ore: number; prezzo_cents: number }>;

/* Prezzo di N ore consumate: tariffa oraria del pacchetto più grande con
   ore <= N; se N è sotto il pacchetto più piccolo, la tariffa di quello. */
export function prezzoOreConsumate(listino: Listino, consumate: number, lotto: { ore: number; prezzo_cents: number }): { cents: number; pacchetto: { ore: number; prezzo_cents: number } } {
  if (consumate <= 0) return { cents: 0, pacchetto: lotto };
  const voci = [...listino, lotto].filter((v) => v.ore > 0).sort((a, b) => a.ore - b.ore);
  const rif = [...voci].reverse().find((v) => v.ore <= consumate) ?? voci[0]!;
  return { cents: Math.round((consumate * rif.prezzo_cents) / rif.ore), pacchetto: { ore: rif.ore, prezzo_cents: rif.prezzo_cents } };
}

export type RigaCalcolo = {
  lotto: string; ore_comprate: number; ore_restituite: number; ore_consumate: number;
  prezzo_cents: number; credito_usato_cents: number; recesso: boolean;
  valore_consumato_cents: number; pacchetto_riferimento: { ore: number; prezzo_cents: number } | null;
  lordo_cents: number;
  // costo di servizio pagato per il lotto e quota restituita (solo nel recesso)
  servizio_cents: number; servizio_rimborsato_cents: number;
  // ripartizione: la parte pagata con credito torna sempre come credito
  in_credito_cents: number; in_contanti_lordo_cents: number; trattenuta_cents: number; in_contanti_netto_cents: number;
  payment_intent: string | null;
};

export async function calcolaRimborso(tx: Tx, pilotaId: string, coachId: string, modo: "credito" | "contanti", ora: Date, regole: Regole) {
  const lotti = await lottiDisponibili(tx, pilotaId, coachId);
  const righe: RigaCalcolo[] = lotti.map((l) => {
    const consumate = l.ore_comprate - l.disponibili;
    const recesso = ora.getTime() - new Date(l.pagato_il).getTime() < regole.recessoGiorni * 86_400_000;
    let lordo: number, valoreConsumato = 0, rif: RigaCalcolo["pacchetto_riferimento"] = null;
    const servizio = Number(l.servizio_cents ?? 0);
    const servizioRimb = recesso ? Math.floor((servizio * l.disponibili) / l.ore_comprate) : 0;
    if (recesso) {
      lordo = Math.floor((l.prezzo_cents * l.disponibili) / l.ore_comprate);
    } else {
      const p = prezzoOreConsumate(l.listino ?? [], consumate, { ore: l.ore_comprate, prezzo_cents: l.prezzo_cents });
      valoreConsumato = p.cents; rif = consumate > 0 ? p.pacchetto : null;
      lordo = Math.max(0, l.prezzo_cents - valoreConsumato);
    }
    // quota pagata con credito, in proporzione
    const quotaCredito = l.prezzo_cents > 0 ? Math.round((lordo * l.credito_cents) / l.prezzo_cents) : 0;
    // il costo di servizio è stato pagato con la carta: torna con il resto
    lordo += servizioRimb;
    const contantiLordo = modo === "contanti" ? lordo - quotaCredito : 0;
    const trattenuta = modo === "contanti" && !recesso ? quotaBp(contantiLordo, regole.trattenutaContantiBp) : 0;
    return {
      lotto: l.id, ore_comprate: l.ore_comprate, ore_restituite: l.disponibili, ore_consumate: consumate,
      prezzo_cents: l.prezzo_cents, credito_usato_cents: l.credito_cents, recesso,
      valore_consumato_cents: valoreConsumato, pacchetto_riferimento: rif, lordo_cents: lordo,
      servizio_cents: servizio, servizio_rimborsato_cents: servizioRimb,
      in_credito_cents: modo === "credito" ? lordo : quotaCredito,
      in_contanti_lordo_cents: contantiLordo, trattenuta_cents: trattenuta, in_contanti_netto_cents: contantiLordo - trattenuta,
      payment_intent: l.stripe_payment_intent,
    };
  });
  const somma = (k: keyof RigaCalcolo) => righe.reduce((s, r) => s + (r[k] as number), 0);
  return {
    modo, righe,
    ore: somma("ore_restituite"),
    credito_cents: somma("in_credito_cents"),
    contanti_cents: somma("in_contanti_netto_cents"),
    trattenuta_cents: somma("trattenuta_cents"),
    regole: { trattenuta_contanti_bp: regole.trattenutaContantiBp, recesso_giorni: regole.recessoGiorni },
  };
}

export async function rimborsa(db: Db, gw: Gateway, p: { pilotaId: string; coachId: string; modo: "credito" | "contanti"; chiave: string; ora: Date; regole: Regole }) {
  const esito = await inTx(db, (tx) => unaVolta(tx, p.pilotaId, p.chiave, `rimborso:${p.modo}`, async () => {
    await tx.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`portafoglio:${p.pilotaId}:${p.coachId}`]);
    const c = await calcolaRimborso(tx, p.pilotaId, p.coachId, p.modo, p.ora, p.regole);
    if (c.ore === 0) throw err.regola("niente_da_rimborsare", "Con questo coach non hai ore inutilizzate.", "Le ore già allocate a una sessione non si rimborsano: cancella prima la sessione, se sei in tempo.");
    const r = await tx.query(
      `insert into rimborso (pilota_id, coach_id, modo, ore, importo_cents, dettaglio, chiave_idem, stato)
       values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [p.pilotaId, p.coachId, p.modo, c.ore, c.credito_cents + c.contanti_cents, JSON.stringify(c), `${p.pilotaId}:${p.chiave}`,
       c.contanti_cents > 0 ? "registrato" : "eseguito"]);
    const id: string = r.rows[0].id;
    for (const riga of c.righe) {
      const condizioni = { rimborso: id, ...riga, payment_intent: undefined, trattenuta_contanti_bp: p.regole.trattenutaContantiBp, recesso_giorni: p.regole.recessoGiorni };
      // le ore escono dal lotto; il denaro va sul conto giusto
      if (riga.in_credito_cents > 0 || p.modo === "credito")
        await scriviMovimento(tx, { tipo: "rimborso_credito", chiave: `rimborso_credito:${id}:${riga.lotto}`, pilotaId: p.pilotaId,
          coachId: p.coachId, acquistoId: riga.lotto, ore: p.modo === "credito" ? -riga.ore_restituite : 0,
          conto: "credito_pilota", importoCents: riga.in_credito_cents, condizioni });
      if (p.modo === "contanti")
        await scriviMovimento(tx, { tipo: "rimborso_contanti", chiave: `rimborso_contanti:${id}:${riga.lotto}`, pilotaId: p.pilotaId,
          coachId: p.coachId, acquistoId: riga.lotto, ore: -riga.ore_restituite,
          conto: "rimborso", importoCents: -riga.in_contanti_netto_cents, condizioni });
    }
    return { rimborso: id, modo: p.modo, ore: c.ore, credito_cents: c.credito_cents, contanti_cents: c.contanti_cents, trattenuta_cents: c.trattenuta_cents };
  }));
  if (esito.contanti_cents > 0) await eseguiRimborsoStripe(db, gw, esito.rimborso);
  return esito;
}

/* Rimborso in contanti su Stripe, lotto per lotto sul pagamento originale.
   Idempotente: si può ripetere (lo rifà il lavoro pianificato se fallisce). */
export async function eseguiRimborsoStripe(db: Db, gw: Gateway, rimborsoId: string) {
  const r = (await db.query("select * from rimborso where id = $1", [rimborsoId])).rows[0];
  if (!r || r.stato === "eseguito") return;
  const ids: string[] = [];
  try {
    for (const riga of r.dettaglio.righe as RigaCalcolo[]) {
      if (riga.in_contanti_netto_cents <= 0) continue;
      if (!riga.payment_intent) throw new Error(`il lotto ${riga.lotto} non ha un pagamento Stripe da rimborsare`);
      const x = await gw.creaRimborso({ paymentIntent: riga.payment_intent, importoCents: riga.in_contanti_netto_cents,
        chiave: `rimborso:${r.id}:${riga.lotto}`, motivo: `CORDA rimborso ore ${r.id}` });
      ids.push(x.id);
    }
    await db.query("update rimborso set stato = 'eseguito', stripe_refunds = $2 where id = $1", [r.id, ids]);
  } catch (e) {
    await db.query("update rimborso set stato = 'fallito' where id = $1", [r.id]);
    console.error(`rimborso ${r.id} non eseguito su Stripe:`, (e as Error).message);
  }
}
