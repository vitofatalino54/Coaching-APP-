/* Diretta: pacchetti dall'app ogni secondo, giri divisi sul server. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../src/db.js";
import { ambiente, databasePulito, orologio, scenario, StripeFinto } from "./aiuto.js";
import { ArchivioFinto } from "../src/archivio/archivio.js";
import { Diretta, type Pacchetto } from "../src/telemetria/diretta.js";

/* Pista di 3 km a 60 m/s (50 s al giro), campioni a 20 Hz. Si parte dai box
   a 300 m; il giro 4 ha un incidente a metà. */
const L = 3000, HZ = 20;
function guida(secondi: number, opz: { incidenteA?: number } = {}) {
  const righe: Pacchetto[] = [];
  let k: Pacchetto = vuoto(), d = 300, giro = 1, inc = 0, ll = 0;
  for (let i = 0; i < secondi * HZ; i++) {
    const t = 100 + i / HZ;
    const box = t < 101;
    if (!box) { d += 60 / HZ; if (d >= L) { d -= L; giro++; if (giro > 2) ll = 50; } }
    if (opz.incidenteA && t >= opz.incidenteA && inc === 0) inc = 1;
    const v = box ? 0 : 216;
    const r: Record<string, number> = { t, d, p: d / L, v, gas: 100, freno: 0, marcia: 5, sterzo: 0, lat: 45 + d / 1e5, lon: 9, ok: 1, box: box ? 1 : 0, inc, ll };
    for (const c of Object.keys(k) as (keyof Pacchetto)[]) k[c].push(r[c]!);
    if (k.t.length === HZ) { righe.push(k); k = vuoto(); }
  }
  if (k.t.length) righe.push(k);
  return righe;
}
const vuoto = (): Pacchetto => ({ t: [], d: [], p: [], v: [], gas: [], freno: [], marcia: [], sterzo: [], lat: [], lon: [], ok: [], box: [], inc: [], ll: [] });
const info = { pista: "Pista di prova", pistaId: 1, auto: "Auto GT3", autoId: 2, lunghezzaM: L, tipo: "Practice" };

describe("divisione in giri", () => {
  it("uscita, giri validi con il tempo giusto, giro con incidente", () => {
    const x = new Diretta(0);
    // uscita (2700 m), giri 2 e 3 validi, giro 4 con incidente a metà, poi parte del 5
    guida(1 + 45 + 50 * 3 + 10, { incidenteA: 100 + 1 + 45 + 100 + 25 }).forEach((p, i) => x.aggiungi(p, i * 1000, i === 0 ? info : undefined));
    expect(x.giri.map((g) => g.tipo)).toEqual(["uscita", "valido", "valido", "nonvalido"]);
    expect(x.giri[1]!.tempo).toBeCloseTo(50, 2);
    expect(x.migliore!.numero).toBe(2);
    expect(x.migliore!.c.m[0]).toBe(0);
    expect(x.migliore!.c.m[x.migliore!.c.m.length - 1]).toBe(L);
    expect(x.corrente!.numero).toBe(5);
    // il giro in corso arriva a pezzi: si chiede solo quello che manca
    const v = x.vista(1000 * 300, 5, 3);
    expect(v.corrente!.da).toBe(3);
    expect(v.corrente!.campioni.m!.length).toBe(x.corrente!.c.m.length - 3);
  });

  it("ai box il giro si interrompe; ripartendo è un nuovo giro di uscita", () => {
    const x = new Diretta(0);
    const p = guida(1 + 45 + 20);
    p.forEach((q, i) => x.aggiungi(q, i, info));
    const fermo = guida(2); fermo.forEach((q) => { q.ok = q.ok.map(() => 0); q.t = q.t.map((t) => t + 70); x.aggiungi(q, 0); });
    expect(x.corrente).toBeNull();
    expect(x.giri.map((g) => g.tipo)).toEqual(["uscita"]);
  });
});

let db: Db, app: any, s: Awaited<ReturnType<typeof scenario>>, altro: Awaited<ReturnType<typeof scenario>>;
const ora = orologio("2026-12-12T20:00:00Z");
beforeAll(async () => { db = await databasePulito(); });
afterAll(async () => { await app?.close(); await db.end(); });
beforeEach(async () => {
  app = await ambiente(db, new StripeFinto(), ora.adesso, new ArchivioFinto(), { TELEMETRIA_EMAILS: "*" }).app;
  s = await scenario(app, db);
  altro = await scenario(app, db);
});
async function richiesta(method: string, url: string, token?: string, payload?: any) {
  const r = await app.inject({ method, url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.statusCode, body: r.body ? r.json() : null };
}

describe("diretta sul server", () => {
  it("l'app manda i pacchetti, il pilota la vede, gli estranei no", async () => {
    const c = await s.P("POST", "/api/tele/codice");
    const tok = (await richiesta("POST", "/api/tele/app/collega", undefined, { codice: c.body.codice, nome: "PC" })).body.token;
    const pacchetti = guida(1 + 45 + 50 + 5);
    for (const [i, p] of pacchetti.entries()) {
      const r = await richiesta("POST", "/api/tele/app/live", tok, { info: i === 0 ? info : undefined, c: p });
      expect(r.status).toBe(200);
    }
    const id = s.pilota.utente.id;
    expect((await s.P("GET", "/api/tele/live")).body.dirette).toMatchObject([{ utente_id: id, mia: true, pista: "Pista di prova" }]);
    const v = (await s.P("GET", `/api/tele/live/${id}`)).body;
    expect(v.attiva).toBe(true);
    expect(v.giri.map((g: any) => g.tipo)).toEqual(["uscita", "valido"]);
    expect(v.corrente.numero).toBe(3);
    expect(v.info.pista).toBe("Pista di prova");
    const m = (await s.P("GET", `/api/tele/live/${id}/migliore`)).body;
    expect(m.numero).toBe(2);
    expect(m.campioni.v.length).toBe(m.campioni.m.length);
    // estranei e senza token dell'app
    expect((await altro.P("GET", `/api/tele/live/${id}`)).status).toBe(403);
    expect((await altro.P("GET", "/api/tele/live")).body.dirette).toEqual([]);
    expect((await richiesta("POST", "/api/tele/app/live", s.pilota.token, { c: pacchetti[0] })).status).toBe(401);
    // dati rovinati
    expect((await richiesta("POST", "/api/tele/app/live", tok, { c: { ...pacchetti[0], v: [1] } })).status).toBe(400);
    // dopo 20 s senza dati la diretta è ferma
    ora.avanti(0.01);
    expect((await s.P("GET", `/api/tele/live/${id}`)).body.attiva).toBe(false);
  });
});
