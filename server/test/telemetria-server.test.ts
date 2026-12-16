/* Collegamento dell'app, invio delle sessioni, chi le vede. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../src/db.js";
import { ambiente, databasePulito, orologio, scenario, StripeFinto } from "./aiuto.js";
import { ArchivioFinto } from "../src/archivio/archivio.js";
import { gzipSync } from "node:zlib";
import { puliziaTelemetria, SESSIONI_AL_GIORNO } from "../src/http/telemetria.js";

let db: Db, app: any, arch: ArchivioFinto, s: Awaited<ReturnType<typeof scenario>>, altro: Awaited<ReturnType<typeof scenario>>;
const ora = orologio("2026-12-11T10:00:00Z");

beforeAll(async () => { db = await databasePulito(); });
afterAll(async () => { await app?.close(); await db.end(); });
beforeEach(async () => {
  arch = new ArchivioFinto();
  app = await ambiente(db, new StripeFinto(), ora.adesso, arch, { TELEMETRIA_EMAILS: "*" }).app;
  s = await scenario(app, db);
  altro = await scenario(app, db);
});

const cond = { aria: 24.4, pista: 51.1, umidita: 76, ventoKmh: 9.7, ventoDa: 90, cielo: "Poco nuvoloso", pioggia: 0, asfalto: "Asciutto" };
const sessione = (impronta = "impronta-di-prova-0001", extra: any = {}) => ({
  impronta, pista: "Mount Panorama Circuit", pistaId: 219, lunghezzaM: 6144, auto: "BMW M4 GT3 EVO", autoId: 132,
  tipo: "Offline Testing", gommatura: "Alta", inizio: "2026-12-11T09:00:00Z",
  giri: [
    { numero: 1, tipo: "uscita", tempo: null, daM: 305, aM: 6144, incidenti: 0, fuoriPista: 0, condizioni: cond, dimensione: 100 },
    { numero: 2, tipo: "valido", tempo: 123.456, daM: 0, aM: 6144, incidenti: 0, fuoriPista: 0, condizioni: cond, dimensione: 200 },
    { numero: 3, tipo: "nonvalido", tempo: 124.1, daM: 0, aM: 6144, incidenti: 1, fuoriPista: 20, condizioni: cond, dimensione: 300 },
  ], ...extra,
});

async function richiesta(method: string, url: string, token?: string, payload?: any) {
  const r = await app.inject({ method, url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.statusCode, body: r.body ? r.json() : null };
}
async function collega(chi = s.P) {
  const c = await chi("POST", "/api/tele/codice");
  expect(c.status).toBe(200);
  const r = await richiesta("POST", "/api/tele/app/collega", undefined, { codice: c.body.codice, nome: "PC di casa", versione: "0.1.0" });
  expect(r.status).toBe(200);
  return r.body.token as string;
}
/* invia e carica tutti i giri, come fa l'app */
async function invia(token: string, body = sessione()) {
  const r = await richiesta("POST", "/api/tele/app/sessioni", token, body);
  expect(r.status).toBe(200);
  for (const c of r.body.caricamenti) {
    const chiave = decodeURIComponent(new URL(c.url).pathname.replace("/__archivio/", ""));
    const g = body.giri.find((x: any) => x.numero === c.numero)!;
    arch.oggetti.set(chiave, { tipo: "application/gzip", dati: Buffer.alloc(g.dimensione) });
  }
  const f = await richiesta("POST", `/api/tele/app/sessioni/${r.body.id}/fatto`, token);
  expect(f.body).toEqual({ pronta: true, mancanti: [] });
  return r.body.id as string;
}

/* ore del pilota con il coach: è suo allievo */
const diventaAllievo = (coach: string, pilota: string) => db.query(
  `insert into movimento (tipo, pilota_id, coach_id, ore, chiave_idem, condizioni) values ('allocazione', $1, $2, 4, $3, '{}')`,
  [pilota, coach, `test-allievo-${pilota}`]);

describe("telemetria in prova", () => {
  it("solo per chi è nell'elenco: gli altri non vedono la pagina né chiedono il codice", async () => {
    const app2 = await ambiente(db, new StripeFinto(), ora.adesso, arch, { TELEMETRIA_EMAILS: "altro@corda.test, Coach@Prova.test" }).app;
    const r = await app2.inject({ method: "GET", url: "/api/tele/accesso", headers: { authorization: `Bearer ${s.pilota.token}` } });
    expect(r.json()).toMatchObject({ attiva: false, app_url: null, prezzo_cents: 690, abbonamento: null });
    const c = await app2.inject({ method: "POST", url: "/api/tele/codice", headers: { authorization: `Bearer ${s.pilota.token}` } });
    expect(c.statusCode).toBe(403);
    await db.query("update utente set email = 'coach@prova.test' where id = $1", [s.pilota.utente.id]);
    const r2 = await app2.inject({ method: "GET", url: "/api/tele/accesso", headers: { authorization: `Bearer ${s.pilota.token}` } });
    expect(r2.json().attiva).toBe(true);
    await db.query("update utente set email = $2 where id = $1", [s.pilota.utente.id, `p-${s.pilota.utente.id}@corda.test`]);
    await app2.close();
  });
});

describe("collegamento dell'app", () => {
  it("codice di 6 cifre, una volta sola, poi token dell'app", async () => {
    const c = await s.P("POST", "/api/tele/codice");
    expect(c.body.codice).toMatch(/^\d{6}$/);
    const r = await richiesta("POST", "/api/tele/app/collega", undefined, { codice: c.body.codice, nome: "PC di casa" });
    expect(r.body.nome).toBe("Luca Pilota");
    expect(r.body.token).toMatch(/^app_/);
    const di = await richiesta("POST", "/api/tele/app/collega", undefined, { codice: c.body.codice, nome: "Altro PC" });
    expect(di.status).toBe(422); expect(di.body.errore.codice).toBe("codice_non_valido");
    expect((await richiesta("GET", "/api/tele/app/io", r.body.token)).body).toEqual({ nome: "Luca Pilota" });
  });

  it("il codice scade dopo 10 minuti", async () => {
    const c = await s.P("POST", "/api/tele/codice");
    ora.avanti(11 / 60);
    const r = await richiesta("POST", "/api/tele/app/collega", undefined, { codice: c.body.codice, nome: "PC" });
    expect(r.status).toBe(422);
  });

  it("il token dell'app non apre l'account, e scollegato non funziona più", async () => {
    const t = await collega();
    expect((await richiesta("GET", "/api/tele/sessioni", t)).status).toBe(401);
    const d = await s.P("GET", "/api/tele/dispositivi");
    expect(d.body.dispositivi).toHaveLength(1);
    expect((await s.P("DELETE", `/api/tele/dispositivi/${d.body.dispositivi[0].id}`)).status).toBe(200);
    const r = await richiesta("GET", "/api/tele/app/io", t);
    expect(r.status).toBe(401); expect(r.body.errore.codice).toBe("app_scollegata");
    // un altro utente non scollega i PC altrui
    const t2 = await collega();
    const d2 = await s.P("GET", "/api/tele/dispositivi");
    expect((await altro.P("DELETE", `/api/tele/dispositivi/${d2.body.dispositivi[0].id}`)).status).toBe(404);
    expect((await richiesta("GET", "/api/tele/app/io", t2)).status).toBe(200);
  });
});

describe("invio delle sessioni", () => {
  it("riassunto, caricamento dei giri, poi la sessione compare", async () => {
    const t = await collega();
    const r = await richiesta("POST", "/api/tele/app/sessioni", t, sessione());
    expect(r.body.caricamenti).toHaveLength(3);
    expect((await s.P("GET", "/api/tele/sessioni")).body.sessioni).toHaveLength(0); // non ancora pronta
    const f = await richiesta("POST", `/api/tele/app/sessioni/${r.body.id}/fatto`, t);
    expect(f.body).toEqual({ pronta: false, mancanti: [1, 2, 3] });
    // stesso file inviato di nuovo: stessa sessione, nessun doppione
    const r2 = await richiesta("POST", "/api/tele/app/sessioni", t, sessione());
    expect(r2.body.id).toBe(r.body.id);
    await invia(t);
    const l = await s.P("GET", "/api/tele/sessioni");
    expect(l.body.sessioni).toHaveLength(1);
    expect(l.body.sessioni[0]).toMatchObject({ pista: "Mount Panorama Circuit", giri: 3, migliore: 123.456, gommatura: "Alta", condizioni: cond });
    // una sola sessione su questa pista e auto: indice calcolato ma senza percentuale
    expect(l.body.sessioni[0].indice).toMatchObject({ percentuale: null, confrontate: 1, secondi: 0 });
    expect(l.body.sessioni[0].condizioni_migliore).toBeUndefined();
    const d = await s.P("GET", `/api/tele/sessioni/${r.body.id}`);
    expect(d.body.giri.map((g: any) => [g.numero, g.tipo, g.tempo])).toEqual([[1, "uscita", null], [2, "valido", 123.456], [3, "nonvalido", 124.1]]);
    expect(d.body.giri[1].condizioni).toEqual(cond);
    expect(d.body.giri[1].url).toContain("__archivio");
    expect(d.body.sessione.settori).toBeNull();
  });

  it("settori di iRacing: salvati con la sessione e prestati alle sessioni della stessa pista che non li hanno", async () => {
    const t = await collega();
    const vecchia = await invia(t, sessione("impronta-di-prova-0101"));
    const nuova = await invia(t, sessione("impronta-di-prova-0102", { settori: [0, .3, .6] }));
    expect((await s.P("GET", `/api/tele/sessioni/${nuova}`)).body.sessione.settori).toEqual([0, .3, .6]);
    expect((await s.P("GET", `/api/tele/sessioni/${vecchia}`)).body.sessione.settori).toEqual([0, .3, .6]);
    expect((await richiesta("POST", "/api/tele/app/sessioni", t, sessione("impronta-di-prova-0103", { settori: [0, 1.5] }))).status).toBe(400);
  });

  it("un file caricato con la dimensione sbagliata non rende pronta la sessione", async () => {
    const t = await collega();
    const r = await richiesta("POST", "/api/tele/app/sessioni", t, sessione());
    for (const c of r.body.caricamenti) arch.oggetti.set(decodeURIComponent(new URL(c.url).pathname.replace("/__archivio/", "")), { tipo: "x", dati: Buffer.alloc(5) });
    expect((await richiesta("POST", `/api/tele/app/sessioni/${r.body.id}/fatto`, t)).body.pronta).toBe(false);
  });

  it("rifiuta dati fuori scala e giri ripetuti", async () => {
    const t = await collega();
    const male = sessione(); male.giri[1]!.dimensione = 50 * 1024 * 1024;
    expect((await richiesta("POST", "/api/tele/app/sessioni", t, male)).status).toBe(400);
    const doppi = sessione(); doppi.giri[2]!.numero = 2;
    expect((await richiesta("POST", "/api/tele/app/sessioni", t, doppi)).status).toBe(400);
    expect((await richiesta("POST", "/api/tele/app/sessioni", "app_finto", sessione())).status).toBe(401);
  });

  it("limite di sessioni al giorno", async () => {
    const t = await collega();
    for (let i = 0; i < SESSIONI_AL_GIORNO; i++)
      await db.query(`insert into tele_sessione (utente_id, impronta, pista, lunghezza_m, auto, creata_il) values ($1,$2,'p',0,'a',$3)`,
        [s.pilota.utente.id, `riempimento-${i}-xxxxxxxx`, ora.adesso()]);
    const r = await richiesta("POST", "/api/tele/app/sessioni", t, sessione());
    expect(r.body.errore.codice).toBe("troppe_sessioni");
  });
});

describe("chi vede la telemetria", () => {
  it("il pilota vede le sue, il coach quelle dei suoi allievi, gli altri no", async () => {
    const id = await invia(await collega());
    expect((await altro.P("GET", `/api/tele/sessioni/${id}`)).status).toBe(404);
    expect((await altro.P("GET", `/api/tele/sessioni?utente=${s.pilota.utente.id}`)).status).toBe(403);
    expect((await s.C("GET", `/api/tele/sessioni/${id}`)).status).toBe(404); // non ancora allievo
    // diventa allievo: ha ore con il coach
    await diventaAllievo(s.coach.utente.id, s.pilota.utente.id);
    expect((await s.C("GET", `/api/tele/sessioni/${id}`)).status).toBe(200);
    expect((await s.C("GET", `/api/tele/sessioni?utente=${s.pilota.utente.id}`)).body.sessioni).toHaveLength(1);
    // il coach non la può cancellare
    expect((await s.C("DELETE", `/api/tele/sessioni/${id}`)).status).toBe(404);
  });

  it("i campioni di un giro per i grafici: solo a chi vede la sessione", async () => {
    const id = await invia(await collega());
    const chiave = (await db.query("select chiave from tele_giro where sessione_id = $1 and numero = 2", [id])).rows[0].chiave;
    const n = 5, giro = { passo: 2, m: [0, 2, 4, 6, 8], t: [0, .1, .2, .3, .4], v: [100, 101, 102, 103, 104], gas: [100, 100, 50, 0, 0],
      freno: [0, 0, 0, 40, 90], marcia: [4, 4, 4, 3, 3], sterzo: [0, 1, 2, 3, 4], lat: [1, 1, 1, 1, 1], lon: [2, 2, 2, 2, 2], abs: [0, 0, 0, 0, 1],
      fuori: [0, 0, 0, 0, 0], rpm: new Array(n).fill(7000), gLat: new Array(n).fill(0) };
    arch.oggetti.set(chiave, { tipo: "application/gzip", dati: gzipSync(JSON.stringify(giro)) });
    const r = await s.P("GET", `/api/tele/sessioni/${id}/giri/2`);
    expect(r.status).toBe(200);
    expect(r.body.v).toEqual(giro.v);
    expect(r.body.freno).toEqual(giro.freno);
    expect(r.body.rpm).toEqual(giro.rpm);
    expect(r.body.gLon).toEqual(new Array(n).fill(0)); // canale che manca: zeri
    expect(r.body.s0).toEqual(new Array(n).fill(0));
    expect(r.body.h0).toBeUndefined(); // altezza da terra solo dai file dell'app 0.4.0
    expect(r.body.gomme).toBeUndefined();
    // file nuovo: sospensioni, altezza e gomme
    const ruota = { t: [80, 85, 82], tMax: [90, 95, 92], p: 170, pMax: 175 };
    arch.oggetti.set(chiave, { tipo: "application/gzip", dati: gzipSync(JSON.stringify({ ...giro,
      sosp: [0, 1, 2, 3].map((k) => new Array(n).fill(40 + k)), altezza: [0, 1, 2, 3].map(() => new Array(n).fill(55)),
      gomme: { ruote: [ruota, ruota, ruota, { ...ruota, p: "x" }] } })) });
    const r2 = await s.P("GET", `/api/tele/sessioni/${id}/giri/2`);
    expect(r2.body.s3).toEqual(new Array(n).fill(43));
    expect(r2.body.h1).toEqual(new Array(n).fill(55));
    expect(r2.body.gomme).toBeUndefined(); // una ruota con un valore non valido: niente gomme
    arch.oggetti.set(chiave, { tipo: "application/gzip", dati: gzipSync(JSON.stringify({ ...giro, gomme: { ruote: [ruota, ruota, ruota, ruota] } })) });
    expect((await s.P("GET", `/api/tele/sessioni/${id}/giri/2`)).body.gomme.ruote[3]).toEqual(ruota);
    expect((await altro.P("GET", `/api/tele/sessioni/${id}/giri/2`)).status).toBe(404);
    expect((await s.P("GET", `/api/tele/sessioni/${id}/giri/9`)).status).toBe(404);
    // un file rovinato dà un messaggio che dice cosa fare
    arch.oggetti.set(chiave, { tipo: "application/gzip", dati: Buffer.from("non è gzip") });
    const e = await s.P("GET", `/api/tele/sessioni/${id}/giri/2`);
    expect(e.status).toBeGreaterThanOrEqual(500);
    expect(JSON.stringify(e.body)).toContain("danneggiato");
  });

  it("riferimento: il miglior giro del coach sulla stessa pista e auto", async () => {
    const tc = await collega(s.C);
    const rif = sessione("impronta-coach-0000001");
    rif.giri[1]!.tempo = 121.9;
    await invia(tc, rif);
    // un coach che non è il mio non compare
    await invia(await collega(altro.C), sessione("impronta-altro-coach-01"));
    await diventaAllievo(s.coach.utente.id, s.pilota.utente.id);
    const r = await s.P("GET", "/api/tele/riferimenti?pista_id=219&auto_id=132");
    expect(r.body.riferimenti).toHaveLength(1);
    expect(r.body.riferimenti[0]).toMatchObject({ nome: "Marco Coach", numero: 2, tempo: 121.9 });
    // e il pilota può aprire quella sessione del coach
    expect((await s.P("GET", `/api/tele/sessioni/${r.body.riferimenti[0].sessione_id}`)).status).toBe(200);
  });
});

describe("pulizia ed eliminazione", () => {
  it("elimina una sessione: via anche i file", async () => {
    const id = await invia(await collega());
    expect(arch.oggetti.size).toBe(3);
    expect((await s.P("DELETE", `/api/tele/sessioni/${id}`)).status).toBe(200);
    expect(arch.oggetti.size).toBe(0);
    expect((await s.P("GET", "/api/tele/sessioni")).body.sessioni).toHaveLength(0);
    // lo stesso file si può reinviare
    await invia(await collega());
  });

  it("toglie le sessioni rimaste a metà da più di un giorno", async () => {
    const t = await collega();
    const r = await richiesta("POST", "/api/tele/app/sessioni", t, sessione());
    const k = decodeURIComponent(new URL(r.body.caricamenti[0].url).pathname.replace("/__archivio/", ""));
    arch.oggetti.set(k, { tipo: "x", dati: Buffer.alloc(100) });
    const viva = async () => (await db.query("select eliminata_il from tele_sessione where id = $1", [r.body.id])).rows[0].eliminata_il === null;
    await puliziaTelemetria(db, arch, ora.adesso());
    expect(await viva()).toBe(true);
    ora.avanti(25);
    await puliziaTelemetria(db, arch, ora.adesso());
    expect(await viva()).toBe(false);
    expect(arch.oggetti.size).toBe(0);
  });

  it("cancellando l'account spariscono sessioni, file e PC collegati", async () => {
    const t = await collega(); await invia(t);
    const r = await s.P("POST", "/api/io/elimina", { password: "password-lunga-1", rinuncia_credito: true });
    expect(r.status).toBe(200);
    expect(arch.oggetti.size).toBe(0);
    expect((await richiesta("GET", "/api/tele/app/io", t)).status).toBe(401);
  });
});
