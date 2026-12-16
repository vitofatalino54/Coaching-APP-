/* Coach AI sul server: debrief, compiti misurati, domande, limiti e costi.
   L'AI vera non si chiama mai nei test: c'è uno scrittore finto. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { gzipSync } from "node:zlib";
import type { Db } from "../src/db.js";
import { ambiente, databasePulito, orologio, scenario, StripeFinto } from "./aiuto.js";
import { ArchivioFinto } from "../src/archivio/archivio.js";
import type { Debrief, Scrittore, Uso } from "../src/coach/ai.js";
import { CURVE, giro } from "./giri-finti.js";
import type { CampioniGiro } from "../src/coach/misure.js";

let db: Db, arch: ArchivioFinto, s: Awaited<ReturnType<typeof scenario>>;
const apps: any[] = [];
const ora = orologio("2026-12-16T10:00:00Z");
beforeAll(async () => { db = await databasePulito(); });
afterAll(async () => { for (const a of apps) await a.close(); await db.end(); });

const uso: Uso = { modello: "claude-opus-5-5", input: 3000, output: 500, cache_scritti: 0, cache_letti: 0 };
class ScrittoreFinto implements Scrittore {
  modello = "claude-opus-5-5";
  debriefs: Array<Debrief | null> = [];
  risposte: Array<string | null> = [];
  chiamate = 0;
  async debrief() { this.chiamate++; return { dati: this.debriefs.length ? this.debriefs.shift()! : buono(), uso }; }
  async risposta() { this.chiamate++; return { testo: this.risposte.length ? this.risposte.shift()! : "Alla C1 freni 2 m prima del coach.", uso }; }
}
const buono = (): Debrief => ({
  sintesi: "Sessione solida: il distacco viene quasi tutto dalla C1.",
  punti: [{ curva: "1", titolo: "C1: frenata", spiegazione: "Freni 2 m prima del coach e hai 5 km/h in meno di minima." }],
  esercizio: { titolo: "C1, 10 giri", istruzioni: "Stacca come il coach e porta più velocità al punto più lento." },
});

async function app(extra: Record<string, string> = {}, scrittore: Scrittore | null = new ScrittoreFinto()) {
  const a = await ambiente(db, new StripeFinto(), ora.adesso, arch,
    { TELEMETRIA_EMAILS: "*", COACH_AI_EMAILS: "*", COACH_AI_DOMANDE_GIORNO: "2", ...extra }, scrittore).app;
  apps.push(a);
  const call = (token: string) => async (method: string, url: string, payload?: any) => {
    const r = await a.inject({ method: method as any, url, payload, headers: { authorization: `Bearer ${token}` } });
    return { status: r.statusCode, body: r.body ? r.json() : null };
  };
  return { a, P: call(s.pilota.token), C: call(s.coach.token) };
}

/* una sessione già pronta con i suoi giri sull'archivio finto */
async function sessione(utente: string, giri: CampioniGiro[], pista = 999) {
  const id = (await db.query(
    `insert into tele_sessione (utente_id, impronta, pista, pista_id, lunghezza_m, auto, auto_id, tipo, gommatura, iniziata_il, stato)
     values ($1, $2, 'Pista di prova', $3, 2000, 'GT3 di prova', 7, 'Offline Testing', 'Media', $4, 'pronta') returning id`,
    [utente, `prova-coach-ai-${Math.random().toString(36).slice(2)}`, pista, ora.adesso()])).rows[0].id;
  for (const [i, c] of giri.entries()) {
    const chiave = `tele/${utente}/${id}/${i + 1}.json.gz`;
    arch.oggetti.set(chiave, { tipo: "application/gzip", dati: gzipSync(Buffer.from(JSON.stringify(c))) });
    await db.query(`insert into tele_giro (sessione_id, numero, tipo, tempo_ms, da_m, a_m, condizioni, chiave, dimensione, pronto)
                    values ($1,$2,'valido',$3,0,2000,$4,$5,100,true)`,
      [id, i + 1, Math.round(c.t[c.t.length - 1]! * 1000), JSON.stringify({ aria: 20, pista: 25, umidita: 50, ventoKmh: 5, ventoDa: 0, cielo: "Sereno", pioggia: 0, asfalto: "Asciutto" }), chiave]);
  }
  return id as string;
}
const pilota = (anticipo: number) => giro([{ ...CURVE[0]!, frena: CURVE[0]!.frena - anticipo, vmin: 85 }, CURVE[1]!]);
/* ore con il coach (vede la telemetria) e un messaggio (può assegnare compiti) */
const diventaAllievo = async () => {
  await db.query(`insert into movimento (tipo, pilota_id, coach_id, ore, chiave_idem, condizioni) values ('allocazione', $1, $2, 4, $3, '{}')`,
    [s.pilota.utente.id, s.coach.utente.id, `coach-ai-${s.pilota.utente.id}`]);
  await db.query("insert into messaggio (coach_id, pilota_id, autore_id, testo) values ($2, $1, $1, 'Ciao coach')", [s.pilota.utente.id, s.coach.utente.id]);
};

beforeEach(async () => {
  arch = new ArchivioFinto();
  const a0 = await ambiente(db, new StripeFinto(), ora.adesso, arch, { TELEMETRIA_EMAILS: "*" }).app;
  s = await scenario(a0, db);
  await a0.close();
});

describe("debrief", () => {
  it("contro il giro del coach, con un compito misurato; si salva e non si ripaga", async () => {
    const f = new ScrittoreFinto();
    const { P, C } = await app({}, f);
    await diventaAllievo();
    await sessione(s.coach.utente.id, [giro(CURVE)]);
    const id = await sessione(s.pilota.utente.id, [pilota(10), pilota(3), pilota(12)]);
    // il coach vede le sue combinazioni e le curve del suo giro, poi assegna il compito
    const comb = await C("GET", "/api/coach-ai/combinazioni");
    expect(comb.body.combinazioni).toEqual([expect.objectContaining({ pista_id: 999, auto_id: 7, pista: "Pista di prova" })]);
    const cu = await C("GET", "/api/coach-ai/curve?pista_id=999&auto_id=7");
    expect(cu.body.curve).toEqual([{ et: "1", nome: "" }, { et: "2", nome: "" }]);
    const k = await C("POST", "/api/coach-area/compiti", { pilota_id: s.pilota.utente.id, testo: "Alla 1 stacca come me",
      misura: { tipo: "frenata", soglia: 5, curva: "1", pista_id: 999, auto_id: 7, pista: "Pista di prova", auto: "GT3 di prova" } });
    expect(k.status).toBe(201);
    expect(k.body).toMatchObject({ tipo: "frenata", curva: "1", pista_id: 999 });

    const r = await P("GET", `/api/coach-ai/sessioni/${id}?lingua=it`);
    expect(r.status).toBe(200);
    expect(r.body.debrief.fonte).toBe("ai");
    expect(r.body.debrief.testo).toEqual(buono());
    expect(r.body.debrief.misure).toMatchObject({ confronto: "coach", coach: "Marco", giri_validi: 3, principali: ["1"] });
    expect(r.body.debrief.misure.compiti[0]).toMatchObject({ testo: "Alla 1 stacca come me", misurabile: true, riusciti: 1, totale: 3 });
    expect(r.body.chat).toMatchObject({ attiva: true, disponibile: true, domande_oggi: 0, limite_giorno: 2 });
    expect(f.chiamate).toBe(1);
    const u = (await db.query("select * from coach_uso where utente_id = $1", [s.pilota.utente.id])).rows;
    expect(u).toHaveLength(1);
    expect(Number(u[0].costo_micro)).toBe(3000 * 4 + 500 * 20);

    // riaperto: nessuna nuova chiamata. Il coach lo vede uguale.
    await P("GET", `/api/coach-ai/sessioni/${id}?lingua=it`);
    const c = await C("GET", `/api/coach-ai/sessioni/${id}?lingua=it`);
    expect(c.body.debrief.fonte).toBe("ai");
    expect(c.body.chat).toMatchObject({ attiva: false, motivo: "non_tua" });
    expect(f.chiamate).toBe(1);

    // un compito nuovo cambia la firma: il debrief si rifà
    await C("POST", "/api/coach-area/compiti", { pilota_id: s.pilota.utente.id, testo: "Costanza", misura: { tipo: "costanza", soglia: 0.1 } });
    const r2 = await P("GET", `/api/coach-ai/sessioni/${id}?lingua=it`);
    expect(r2.body.debrief.misure.compiti.map((x: any) => x.tipo)).toEqual(["costanza", "frenata"]);
    expect(f.chiamate).toBe(2);
  });

  it("numeri inventati: si chiede di nuovo, poi testo automatico", async () => {
    const f = new ScrittoreFinto();
    const inventato = { ...buono(), sintesi: "Perdi 7,35 s alla C1 e freni 48 m prima." };
    f.debriefs = [inventato, buono()];
    const { P } = await app({}, f);
    const id = await sessione(s.pilota.utente.id, [pilota(10), pilota(3)]);
    const r = await P("GET", `/api/coach-ai/sessioni/${id}?lingua=it`);
    expect(r.body.debrief.fonte).toBe("ai");
    expect(f.chiamate).toBe(2);

    const g = new ScrittoreFinto();
    g.debriefs = [inventato, inventato];
    const { P: P2 } = await app({}, g);
    const id2 = await sessione(s.pilota.utente.id, [pilota(10), pilota(3)]);
    const r2 = await P2("GET", `/api/coach-ai/sessioni/${id2}?lingua=it`);
    expect(r2.body.debrief.fonte).toBe("automatico");
    expect(r2.body.debrief.misure.confronto).toBe("ideale");     // nessun coach: confronto con se stesso
    expect(r2.body.debrief.testo.sintesi).toMatch(/giro ideale/);
  });

  it("senza chiave, oltre il tetto di spesa o senza il Coach AI: debrief automatico, nessuna chiamata", async () => {
    const id = await sessione(s.pilota.utente.id, [pilota(10), pilota(3)]);
    const { P } = await app({}, null);
    const r = await P("GET", `/api/coach-ai/sessioni/${id}?lingua=en`);
    expect(r.body.debrief.fonte).toBe("automatico");
    expect(r.body.debrief.testo.sintesi).toMatch(/Best lap/);
    expect(r.body.chat).toMatchObject({ attiva: true, disponibile: false, motivo: "in_arrivo" });
    expect((await P("POST", `/api/coach-ai/sessioni/${id}/domande`, { testo: "Dove perdo?", lingua: "en" })).status).toBe(503);

    const f = new ScrittoreFinto();
    const { P: P2 } = await app({ COACH_AI_SPESA_MESE_USD: "0" }, f);
    expect((await P2("GET", `/api/coach-ai/sessioni/${id}?lingua=it`)).body.debrief.fonte).toBe("automatico");
    const { P: P3 } = await app({ COACH_AI_EMAILS: "" }, f);
    const r3 = await P3("GET", `/api/coach-ai/sessioni/${id}?lingua=fr`);
    expect(r3.body.debrief.fonte).toBe("automatico");
    expect(r3.body.chat.motivo).toBe("non_attivo");
    expect(f.chiamate).toBe(0);
  });
});

describe("domande al Coach AI", () => {
  it("risponde, controlla i numeri, rispetta il limite e solo il pilota della sessione chiede", async () => {
    const f = new ScrittoreFinto();
    const { P, C } = await app({}, f);
    await diventaAllievo();
    await sessione(s.coach.utente.id, [giro(CURVE)]);
    const id = await sessione(s.pilota.utente.id, [pilota(10), pilota(3)]);
    const d = await P("POST", `/api/coach-ai/sessioni/${id}/domande`, { testo: "Dove perdo di più?", lingua: "it" });
    expect(d.status).toBe(200);
    expect(d.body.messaggio).toMatchObject({ ruolo: "ai", testo: "Alla C1 freni 2 m prima del coach." });
    expect(d.body.chat.domande_oggi).toBe(1);

    // numeri inventati due volte: risposta prudente
    f.risposte = ["Perdi 9,9 s.", "Perdi 9,9 s."];
    const d2 = await P("POST", `/api/coach-ai/sessioni/${id}/domande`, { testo: "Quanto perdo?", lingua: "it" });
    expect(d2.body.messaggio.testo).toMatch(/Non sono sicuro/);

    // limite di 2 al giorno
    const d3 = await P("POST", `/api/coach-ai/sessioni/${id}/domande`, { testo: "E alla 2?", lingua: "it" });
    expect(d3.status).toBe(422);
    expect(d3.body.errore.codice).toBe("limite_giorno");
    ora.avanti(25);
    expect((await P("POST", `/api/coach-ai/sessioni/${id}/domande`, { testo: "E alla 2?", lingua: "it" })).status).toBe(200);

    // il coach legge la conversazione ma non chiede al posto del pilota
    const c = await C("GET", `/api/coach-ai/sessioni/${id}?lingua=it`);
    expect(c.body.messaggi.map((m: any) => m.ruolo)).toEqual(["pilota", "ai", "pilota", "ai", "pilota", "ai"]);
    expect((await C("POST", `/api/coach-ai/sessioni/${id}/domande`, { testo: "Ciao", lingua: "it" })).status).toBe(403);

    // eliminata la sessione, debrief e domande spariscono
    expect((await P("DELETE", `/api/tele/sessioni/${id}`)).status).toBe(200);
    expect((await db.query("select 1 from coach_debrief where sessione_id = $1 union all select 1 from coach_messaggio where sessione_id = $1", [id])).rowCount).toBe(0);
  });

  it("un estraneo non vede il debrief", async () => {
    const { a } = await app();
    const id = await sessione(s.pilota.utente.id, [pilota(10)]);
    const r = await a.inject({ method: "GET", url: `/api/coach-ai/sessioni/${id}`, headers: { authorization: `Bearer ${s.coach.token}` } });
    expect(r.statusCode).toBe(404);
  });
});
