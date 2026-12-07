import pg from "pg";

// bigint (int8) come numero: gli importi in centesimi restano ben sotto 2^53
pg.types.setTypeParser(20, (v) => {
  const n = Number(v);
  if (!Number.isSafeInteger(n)) throw new Error(`intero fuori scala: ${v}`);
  return n;
});

export type Db = pg.Pool;
export type Tx = pg.PoolClient;
export type Q = Pick<pg.PoolClient, "query">;

export const creaDb = (url: string): Db => new pg.Pool({ connectionString: url, max: 10 });

/* Transazione SERIALIZABLE con nuovo tentativo sui conflitti: le operazioni
   su ore e denaro leggono un saldo e scrivono in base a quello, e due
   richieste parallele non devono poter spendere la stessa ora. */
export async function inTx<T>(db: Db, fn: (tx: Tx) => Promise<T>, tentativi = 5): Promise<T> {
  for (let i = 1; ; i++) {
    const tx = await db.connect();
    try {
      await tx.query("begin isolation level serializable");
      const r = await fn(tx);
      await tx.query("commit");
      return r;
    } catch (e: any) {
      await tx.query("rollback").catch(() => {});
      // 40001 serializzazione, 40P01 stallo: si riprova
      // 23505 (vincolo di unicità): un'altra transazione ha appena scritto
      // la stessa cosa. Il nuovo tentativo parte da una fotografia fresca:
      // trova la risposta già salvata (stessa chiave di idempotenza) oppure
      // solleva l'errore di dominio giusto (es. slot occupato).
      const ripetibile = e?.code === "40001" || e?.code === "40P01" || e?.code === "23505";
      if (ripetibile && i < tentativi) {
        await new Promise((r) => setTimeout(r, 10 * i + Math.random() * 20));
        continue;
      }
      throw e;
    } finally {
      tx.release();
    }
  }
}
