import type { Tx } from "../db.js";
import { err } from "../errori.js";

/* Esegue fn una volta sola per (utente, chiave). La risposta si salva nella
   stessa transazione del lavoro: se la richiesta viene ripetuta (doppio
   clic, retry di rete) torna la risposta di allora e non si rifà niente. */
export async function unaVolta<T>(tx: Tx, utenteId: string, chiave: string, operazione: string, fn: () => Promise<T>): Promise<T> {
  if (!chiave || chiave.length < 8 || chiave.length > 200)
    throw err.regola("chiave_idempotenza_mancante", "Manca la chiave di idempotenza della richiesta.",
      "Invia l'intestazione Idempotency-Key con un valore univoco per ogni operazione.");
  // il lock serializza due richieste parallele con la stessa chiave
  await tx.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`${utenteId}:${chiave}`]);
  const gia = await tx.query("select operazione, risposta from richiesta_idem where utente_id = $1 and chiave = $2", [utenteId, chiave]);
  if (gia.rowCount) {
    if (gia.rows[0].operazione !== operazione)
      throw err.conflitto("chiave_riusata", "Questa chiave di idempotenza è già stata usata per un'altra operazione.", "Genera una chiave nuova per ogni operazione.");
    return gia.rows[0].risposta as T;
  }
  const r = await fn();
  await tx.query("insert into richiesta_idem (utente_id, chiave, operazione, risposta) values ($1,$2,$3,$4)",
    [utenteId, chiave, operazione, JSON.stringify(r ?? null)]);
  return r;
}
