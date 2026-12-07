/* Migrazioni versionate: ogni file migrations/NNN_nome.sql si applica una
   volta sola, in ordine, dentro una transazione. Un file già applicato non
   si modifica: si aggiunge un file nuovo. */
import { readdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";

const CARTELLA = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "migrations");

export async function migra(url: string, log = console.log): Promise<void> {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    await c.query(`create table if not exists migrazione (
      nome text primary key, impronta text not null, applicata_il timestamptz not null default now())`);
    // un solo processo alla volta applica migrazioni
    await c.query("select pg_advisory_lock(7342001)");
    const fatte = new Map((await c.query("select nome, impronta from migrazione")).rows.map((r) => [r.nome, r.impronta]));
    const files = (await readdir(CARTELLA)).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
    for (const f of files) {
      const sql = await readFile(path.join(CARTELLA, f), "utf8");
      const impronta = createHash("sha256").update(sql).digest("hex");
      if (fatte.has(f)) {
        if (fatte.get(f) !== impronta) throw new Error(`la migrazione ${f} è stata modificata dopo essere stata applicata`);
        continue;
      }
      await c.query("begin");
      try {
        await c.query(sql);
        await c.query("insert into migrazione (nome, impronta) values ($1, $2)", [f, impronta]);
        await c.query("commit");
        log(`migrazione applicata: ${f}`);
      } catch (e) {
        await c.query("rollback");
        throw e;
      }
    }
  } finally {
    await c.query("select pg_advisory_unlock(7342001)").catch(() => {});
    await c.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL mancante");
  await migra(url);
}
