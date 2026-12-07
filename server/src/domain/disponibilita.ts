/* Disponibilità reale del coach: regole ricorrenti nel suo fuso, slot
   aperti o chiusi a mano, sospensioni. Ogni slot dura un'ora e comincia a
   un'ora intera. */
import type { Q } from "../db.js";
import { err } from "../errori.js";

export const ORA_MS = 3_600_000;

/* giorno (1=lun…7=dom) e ora locale di un istante nel fuso dato */
export function giornoOraLocali(istante: Date, fuso: string) {
  const parti = new Intl.DateTimeFormat("en-GB", {
    timeZone: fuso, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(istante);
  const v = (t: string) => parti.find((p) => p.type === t)?.value ?? "";
  const giorno = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(v("weekday")) + 1;
  return { giorno, ora: Number(v("hour")), minuto: Number(v("minute")) };
}

type Contesto = {
  fuso: string;
  regole: Array<{ giorno: number; dalle: number; alle: number }>;
  slot: Map<number, boolean>;
  sospensioni: Array<{ dal: Date; al: Date }>;
};

async function contesto(q: Q, coachId: string, da: Date, a: Date): Promise<Contesto> {
  // in sequenza: q può essere il client di una transazione
  const u = await q.query("select fuso from utente where id = $1", [coachId]);
  const r = await q.query("select giorno, dalle, alle from disponibilita_regola where coach_id = $1", [coachId]);
  const s = await q.query("select inizio, aperto from disponibilita_slot where coach_id = $1 and inizio >= $2 and inizio < $3", [coachId, da, a]);
  const sp = await q.query("select dal, al from sospensione where coach_id = $1 and al > $2 and dal < $3", [coachId, da, a]);
  if (!u.rowCount) throw err.nonTrovato("Il coach");
  return {
    fuso: u.rows[0].fuso,
    regole: r.rows,
    slot: new Map(s.rows.map((x) => [new Date(x.inizio).getTime(), x.aperto])),
    sospensioni: sp.rows,
  };
}

function apertoIn(c: Contesto, inizio: Date): boolean {
  const t = inizio.getTime();
  if (c.sospensioni.some((s) => t < s.al.getTime() && t + ORA_MS > s.dal.getTime())) return false;
  const aMano = c.slot.get(t);
  if (aMano !== undefined) return aMano;
  const { giorno, ora, minuto } = giornoOraLocali(inizio, c.fuso);
  if (minuto !== 0) return false;
  return c.regole.some((r) => r.giorno === giorno && ora >= r.dalle && ora < r.alle);
}

export const eOraIntera = (d: Date) => d.getTime() % ORA_MS === 0;

/* Slot aperti e liberi in un intervallo (massimo 31 giorni). */
export async function slotLiberi(q: Q, coachId: string, da: Date, a: Date, ora: Date) {
  if (a.getTime() - da.getTime() > 31 * 24 * ORA_MS) throw err.regola("intervallo_troppo_lungo", "L'intervallo richiesto supera i 31 giorni.", "Chiedi un intervallo più breve.");
  const c = await contesto(q, coachId, da, a);
  const occ = await q.query(
    `select inizio from sessione where coach_id = $1 and inizio >= $2 and inizio < $3
        and stato in ('allocata','svolta','in_contestazione')`, [coachId, da, a]);
  const occupati = new Set(occ.rows.map((x) => new Date(x.inizio).getTime()));
  const primo = Math.max(Math.ceil(da.getTime() / ORA_MS), Math.ceil(ora.getTime() / ORA_MS + 1e-9)) * ORA_MS;
  const out: string[] = [];
  for (let t = primo; t < a.getTime(); t += ORA_MS) {
    const d = new Date(t);
    if (!occupati.has(t) && apertoIn(c, d)) out.push(d.toISOString());
  }
  return out;
}

/* Verifica un singolo slot per allocazione o spostamento. escludi = la
   sessione che si sta spostando (il suo slot attuale non conta come occupato). */
export async function verificaSlot(q: Q, coachId: string, pilotaId: string, inizio: Date, ora: Date, escludi?: string) {
  if (!eOraIntera(inizio))
    throw err.regola("slot_non_valido", "Gli slot cominciano a un'ora intera e durano un'ora.", "Scegli uno slot dal calendario del coach.");
  if (inizio.getTime() <= ora.getTime())
    throw err.regola("slot_nel_passato", "Lo slot scelto è già iniziato o passato.", "Scegli uno slot futuro.", { inizio: inizio.toISOString() });
  const c = await contesto(q, coachId, inizio, new Date(inizio.getTime() + ORA_MS));
  if (!apertoIn(c, inizio))
    throw err.regola("slot_non_disponibile", "Il coach non è disponibile in questo slot.", "Scegli uno degli slot aperti nel calendario del coach.", { inizio: inizio.toISOString() });
  const occ = await q.query(
    `select 1 from sessione where (coach_id = $1 or pilota_id = $2) and inizio = $3
        and stato in ('allocata','svolta','in_contestazione') and ($4::uuid is null or id <> $4)`,
    [coachId, pilotaId, inizio, escludi ?? null]);
  if (occ.rowCount)
    throw err.conflitto("slot_occupato", "Lo slot è già occupato.", "Scegli un altro slot: il calendario è stato aggiornato.", { inizio: inizio.toISOString() });
}
