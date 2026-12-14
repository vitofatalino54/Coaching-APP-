/* Registro dei movimenti: in sola aggiunta (il database rifiuta UPDATE e
   DELETE). Non esiste un campo saldo: ogni saldo è una somma di righe. */
import type { Q } from "../db.js";

export type TipoMovimento =
  | "acquisto" | "uso_credito" | "allocazione" | "cancellazione_oltre_24h" | "cancellazione_entro_24h"
  | "spostamento" | "no_show_coach" | "apertura_contestazione" | "risoluzione_contestazione"
  | "conferma" | "maturazione_compenso" | "trasferimento_coach" | "rimborso_credito" | "rimborso_contanti";

export type Conto = "incasso" | "credito_pilota" | "compenso_coach" | "rimborso";

export type NuovoMovimento = {
  tipo: TipoMovimento;
  chiave: string;            // chiave di idempotenza della riga
  condizioni: Record<string, unknown>;
  pilotaId?: string | null;
  coachId?: string | null;
  sessioneId?: string | null;
  acquistoId?: string | null;
  ore?: number;
  conto?: Conto | null;
  importoCents?: number;
  valuta?: string;
  nota?: string;
};

/* Scrive una riga. Se la chiave esiste già non scrive niente e restituisce
   false: un retry non può mai accreditare o addebitare due volte. */
export async function scriviMovimento(q: Q, m: NuovoMovimento): Promise<boolean> {
  const importo = m.importoCents ?? 0;
  if (!Number.isSafeInteger(importo) || !Number.isSafeInteger(m.ore ?? 0))
    throw new Error("ore e importi devono essere interi");
  const r = await q.query(
    `insert into movimento (tipo, chiave_idem, condizioni, pilota_id, coach_id, sessione_id, acquisto_id,
                            ore, conto, importo_cents, valuta, nota)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     on conflict (chiave_idem) do nothing`,
    [m.tipo, m.chiave, m.condizioni, m.pilotaId ?? null, m.coachId ?? null, m.sessioneId ?? null,
     m.acquistoId ?? null, m.ore ?? 0, importo === 0 ? null : m.conto, importo, m.valuta ?? "EUR", m.nota ?? null],
  );
  return r.rowCount === 1;
}

/* ── Saldi ──────────────────────────────────────────────────────────── */

export async function oreLotto(q: Q, acquistoId: string): Promise<number> {
  const r = await q.query("select coalesce(sum(ore),0)::int as ore from movimento where acquisto_id = $1", [acquistoId]);
  return r.rows[0].ore;
}

/* Lotti (acquisti pagati) della coppia con le ore ancora disponibili, dal
   più vecchio: le ore si consumano in ordine di acquisto. */
export async function lottiDisponibili(q: Q, pilotaId: string, coachId: string) {
  const r = await q.query(
    `select a.id, a.ore as ore_comprate, a.prezzo_cents, a.credito_cents, a.servizio_cents, a.valuta, a.listino, a.pagato_il,
            a.stripe_payment_intent, coalesce(sum(m.ore),0)::int as disponibili
       from acquisto a left join movimento m on m.acquisto_id = a.id
      where a.pilota_id = $1 and a.coach_id = $2 and a.stato = 'pagato'
      group by a.id
     having coalesce(sum(m.ore),0) > 0
      order by a.pagato_il, a.id`,
    [pilotaId, coachId],
  );
  return r.rows as Array<{
    id: string; ore_comprate: number; prezzo_cents: number; credito_cents: number; servizio_cents: number; valuta: string;
    listino: Array<{ ore: number; prezzo_cents: number }>; pagato_il: Date; stripe_payment_intent: string | null;
    disponibili: number;
  }>;
}

export async function oreConCoach(q: Q, pilotaId: string, coachId: string): Promise<number> {
  const r = await q.query(
    "select coalesce(sum(ore),0)::int as ore from movimento where pilota_id = $1 and coach_id = $2", [pilotaId, coachId]);
  return r.rows[0].ore;
}

export async function oreTotaliPilota(q: Q, pilotaId: string): Promise<number> {
  const r = await q.query("select coalesce(sum(ore),0)::int as ore from movimento where pilota_id = $1", [pilotaId]);
  return r.rows[0].ore;
}

export async function portafoglioPilota(q: Q, pilotaId: string) {
  const r = await q.query(
    `select m.coach_id, u.nome as coach_nome, sum(m.ore)::int as ore
       from movimento m join utente u on u.id = m.coach_id
      where m.pilota_id = $1 and m.coach_id is not null
      group by m.coach_id, u.nome
     having sum(m.ore) <> 0
      order by u.nome`,
    [pilotaId],
  );
  return r.rows as Array<{ coach_id: string; coach_nome: string; ore: number }>;
}

export async function creditoPilota(q: Q, pilotaId: string): Promise<number> {
  const r = await q.query(
    `select coalesce(sum(importo_cents),0)::bigint as c from movimento where pilota_id = $1 and conto = 'credito_pilota'`,
    [pilotaId],
  );
  return r.rows[0].c;
}

/* Compenso maturato e non ancora trasferito al coach. */
export async function compensoDaTrasferire(q: Q, coachId: string): Promise<number> {
  const r = await q.query(
    `select coalesce(sum(importo_cents),0)::bigint as c from movimento where coach_id = $1 and conto = 'compenso_coach'`,
    [coachId],
  );
  return r.rows[0].c;
}

/* Valore di un'ora del lotto: prezzo del pacchetto diviso per le ore, per
   difetto al centesimo (il resto della divisione resta a CORDA ed è scritto
   nella fotografia delle condizioni). */
export const valoreOra = (prezzoCents: number, ore: number) => Math.floor(prezzoCents / ore);

/* importo × punti base / 10000, arrotondato al centesimo (metà per eccesso) */
export const quotaBp = (importoCents: number, bp: number) => Math.round((importoCents * bp) / 10000);
