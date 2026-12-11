/* Prova completa dell'app contro il vero server CORDA (in locale, con
   database di prova e archivio in memoria): collegamento con il codice,
   file nella cartella di iRacing, invio, sessione visibile sul sito. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { ambiente, databasePulito, scenario, StripeFinto } from "../../server/test/aiuto.js";
import { file } from "../../server/test/ibt-finto.js";
import { ArchivioFinto } from "../../server/src/archivio/archivio.js";
import { creaApi } from "../src/api.js";
import { creaMotore, statoVuoto, type Stato } from "../src/motore.js";

let db: any, app: any, base: string, arch: ArchivioFinto, s: Awaited<ReturnType<typeof scenario>>;
let cartella: string, stato: Stato, t: number, registrazioni: number, guasto: boolean;

beforeAll(async () => { db = await databasePulito(); });
afterAll(async () => { await db.end(); });

// un server nuovo per ogni prova (i limiti di frequenza ripartono da zero)
beforeEach(async () => {
  arch = new ArchivioFinto("http://127.0.0.1:0");
  app = await ambiente(db, new StripeFinto(), () => new Date(), arch, { TELEMETRIA_EMAILS: "*" }).app;
  await app.register(async (sub: any) => {
    sub.addContentTypeParser("*", { parseAs: "buffer", bodyLimit: 10 * 1024 * 1024 }, (_r: any, body: any, done: any) => done(null, body));
    sub.put("/__archivio/:chiave", async (req: any, rep: any) => {
      if (guasto) return rep.status(503).send();
      arch.oggetti.set(req.params.chiave, { tipo: String(req.headers["content-type"]), dati: req.body });
      return rep.status(200).send();
    });
  });
  base = await app.listen({ port: 0, host: "127.0.0.1" });
  (arch as any).base = base;
  s = await scenario(app, db);
  cartella = await mkdtemp(path.join(tmpdir(), "iracing-telemetry-"));
  stato = statoVuoto(); t = Date.now(); registrazioni = 0; guasto = false;
});
afterEach(async () => { await app.close(); await rm(cartella, { recursive: true, force: true }); });

const motore = () => creaMotore({
  cartella, stato, salva: async () => {}, adesso: () => t,
  api: creaApi(base, () => stato.token, 10_000),
  iracing: { attivo: () => true, registra: () => { registrazioni++; return true; } },
});
async function collega(m: ReturnType<typeof motore>) {
  const c = await s.P("POST", "/api/tele/codice");
  return m.collega(c.body.codice, "PC di prova", "0.1.0");
}
/* scrive un file .ibt "registrato" adesso, con data di modifica `fa` ms fa */
async function registra(nome: string, dati: Uint8Array, faMs = 0) {
  const p = path.join(cartella, nome);
  await writeFile(p, dati);
  const q = new Date(t - faMs); await utimes(p, q, q);
}

describe("app di telemetria", () => {
  it("senza collegamento non fa nulla", async () => {
    const m = motore();
    await registra("a.ibt", file(), 60_000);
    expect(await m.giro()).toEqual([]);
    expect(registrazioni).toBe(0);
  });

  it("collegata: accende la registrazione, aspetta che il file sia finito, lo invia", async () => {
    const m = motore();
    expect(await collega(m)).toBe("Luca Pilota");
    t += 5_000;
    await registra("bmw_bathurst.ibt", file(), 1_000);
    // primo controllo: il file è appena stato scritto, si aspetta
    expect(await m.giro()).toEqual(["registrazione"]);
    t += 30_000;
    expect(await m.giro()).toEqual(["registrazione", "inviato:bmw_bathurst.ibt"]);
    expect(registrazioni).toBe(2);
    const v = stato.file["bmw_bathurst.ibt"]!;
    expect(v).toMatchObject({ esito: "inviato", pista: "Pista di prova", auto: "Auto GT3", giri: 4 });
    // sul sito: la sessione c'è, con i giri e i campioni leggibili
    const l = await s.P("GET", "/api/tele/sessioni");
    expect(l.body.sessioni).toHaveLength(1);
    const d = await s.P("GET", `/api/tele/sessioni/${v.sessione}`);
    expect(d.body.giri.map((g: any) => g.tipo)).toEqual(["uscita", "valido", "valido", "nonvalido"]);
    const k = decodeURIComponent(new URL(d.body.giri[1].url).pathname.replace("/__archivio/", ""));
    const c = JSON.parse(gunzipSync(arch.oggetti.get(k)!.dati).toString());
    expect(c.m[0]).toBe(0); expect(c.v.length).toBeGreaterThan(1400);
    // controlli successivi: niente da rifare
    t += 30_000;
    expect(await m.giro()).toEqual(["registrazione"]);
  });

  it("non invia le sessioni registrate prima del collegamento", async () => {
    const m = motore();
    await registra("vecchia.ibt", file(), 3_600_000);
    await collega(m);
    await m.giro(); t += 30_000;
    expect(await m.giro()).toEqual(["registrazione"]);
    expect(stato.file["vecchia.ibt"]).toBeUndefined();
  });

  it("file non valido o senza giri: scartato senza bloccare gli altri", async () => {
    const m = motore();
    await collega(m); t += 5_000;
    await registra("rotto.ibt", new Uint8Array(5000), 1_000);
    await m.giro(); t += 30_000;
    expect(await m.giro()).toContain("scartato:rotto.ibt");
  });

  it("se il caricamento non riesce riprova più tardi e poi ci riesce", async () => {
    const m = motore();
    await collega(m); t += 5_000;
    await registra("s.ibt", file(), 1_000);
    await m.giro(); t += 30_000;
    guasto = true;
    expect(await m.giro()).toContain("errore:s.ibt");
    expect(stato.file["s.ibt"]).toMatchObject({ esito: "in_attesa", tentativi: 1 });
    guasto = false;
    t += 10_000;
    expect(await m.giro()).not.toContain("inviato:s.ibt"); // aspetta il minuto
    t += 60_000;
    expect(await m.giro()).toContain("inviato:s.ibt");
    // nessun doppione sul server
    expect((await s.P("GET", "/api/tele/sessioni")).body.sessioni).toHaveLength(1);
  });

  it("scollegata dal sito: torna a chiedere il codice", async () => {
    const m = motore();
    await collega(m); t += 5_000;
    const d = await s.P("GET", "/api/tele/dispositivi");
    await s.P("DELETE", `/api/tele/dispositivi/${d.body.dispositivi[0].id}`);
    await registra("s.ibt", file(), 1_000);
    await m.giro(); t += 30_000;
    expect(await m.giro()).toContain("scollegata");
    expect(stato.token).toBeNull();
  });

  it("codice sbagliato: errore chiaro", async () => {
    const m = motore();
    await expect(m.collega("000000", "PC", "0.1.0")).rejects.toMatchObject({ codice: "codice_non_valido" });
  });
});

