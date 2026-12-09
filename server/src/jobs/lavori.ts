/* Lavori pianificati. Tutti idempotenti (girare due volte non paga due
   volte: chiavi uniche su movimenti, notifiche e trasferimenti) e ognuno
   lascia traccia in esecuzione_lavoro. Un lock impedisce due esecuzioni
   contemporanee dello stesso lavoro. */
import type { Db } from "../db.js";
import { inTx } from "../db.js";
import type { Regole } from "../config.js";
import type { Gateway } from "../stripe/gateway.js";
import { confermaScadute } from "../domain/sessioni.js";
import { liquida } from "../domain/liquidazioni.js";
import { eseguiRimborsoStripe } from "../domain/rimborsi.js";

export async function conTraccia<T>(db: Db, lavoro: string, fn: () => Promise<T>): Promise<T | "gia_in_esecuzione"> {
  const c = await db.connect();
  try {
    const lock = await c.query("select pg_try_advisory_lock(hashtextextended($1, 0)) as ok", [`lavoro:${lavoro}`]);
    if (!lock.rows[0].ok) return "gia_in_esecuzione";
    const e = await db.query("insert into esecuzione_lavoro (lavoro) values ($1) returning id", [lavoro]);
    try {
      const r = await fn();
      await db.query("update esecuzione_lavoro set finito_il = now(), esito = 'ok', dettaglio = $2 where id = $1", [e.rows[0].id, JSON.stringify(r ?? null)]);
      return r;
    } catch (err) {
      await db.query("update esecuzione_lavoro set finito_il = now(), esito = 'errore', dettaglio = $2 where id = $1",
        [e.rows[0].id, JSON.stringify({ errore: String((err as Error).message) })]);
      throw err;
    } finally {
      await c.query("select pg_advisory_unlock(hashtextextended($1, 0))", [`lavoro:${lavoro}`]);
    }
  } finally {
    c.release();
  }
}

/* Conferma automatica a 72 ore dalla fine, con avviso al pilota prima. */
export const confermaAutomatica = (db: Db, ora: Date, regole: Regole) =>
  conTraccia(db, "conferma_automatica", async () => {
    const avvisi = await db.query(
      `insert into notifica (utente_id, tipo, dati, chiave)
       select s.pilota_id, 'avviso_conferma',
              jsonb_build_object('sessione', s.id, 'scade_il', s.fine + make_interval(hours => $2)),
              'avviso_conferma:' || s.id
         from sessione s
        where s.stato in ('allocata','svolta')
          and s.fine + make_interval(hours => $2) - make_interval(hours => $3) <= $1
          and s.fine + make_interval(hours => $2) > $1
       on conflict (chiave) do nothing`,
      [ora, regole.confermaAutomaticaOre, regole.avvisoConfermaOrePrima]);
    const confermate = await inTx(db, (tx) => confermaScadute(tx, ora, regole));
    return { avvisi: avvisi.rowCount, confermate: confermate.length };
  });

/* Promemoria al pilota 24 ore e 1 ora prima della sessione. */
export const promemoria = (db: Db, ora: Date) =>
  conTraccia(db, "promemoria", async () => {
    let creati = 0;
    for (const ore of [24, 1]) {
      const r = await db.query(
        `insert into notifica (utente_id, tipo, dati, chiave)
         select s.pilota_id, 'promemoria_sessione', jsonb_build_object('sessione', s.id, 'inizio', s.inizio, 'ore_prima', $2::int),
                'promemoria_' || $2 || 'h:' || s.id || ':' || extract(epoch from s.inizio)::bigint
           from sessione s
          where s.stato = 'allocata' and s.inizio > $1 and s.inizio - make_interval(hours => $2) <= $1
         on conflict (chiave) do nothing`, [ora, ore]);
      creati += r.rowCount ?? 0;
    }
    return { creati };
  });

/* Maturazioni → trasferimenti; poi i rimborsi in contanti rimasti indietro. */
export const liquidazione = (db: Db, gw: Gateway, ora: Date, regole: Regole) =>
  conTraccia(db, "liquidazione", () => liquida(db, gw, ora, regole));

export const rimborsiInSospeso = (db: Db, gw: Gateway) =>
  conTraccia(db, "rimborsi", async () => {
    const r = await db.query("select id from rimborso where stato in ('registrato','fallito') order by creato_il limit 50");
    for (const x of r.rows) await eseguiRimborsoStripe(db, gw, x.id);
    return { tentati: r.rowCount };
  });
