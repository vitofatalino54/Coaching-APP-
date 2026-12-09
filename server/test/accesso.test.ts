import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../src/db.js";
import { ambiente, chiave, databasePulito, orologio, scenario, StripeFinto } from "./aiuto.js";
import type { Email } from "../src/email/invio.js";
import { avvisoLancio, riepilogoSettimanale } from "../src/jobs/comunicazioni.js";

let db: Db;
const app: any[] = [];
beforeAll(async () => { db = await databasePulito(); });
afterAll(async () => { for (const a of app) await a.close(); await db.end(); });

const crea = async (beta: boolean) => {
  const a = await ambiente(db, new StripeFinto(), orologio("2026-12-07T10:00:00Z").adesso, null, { ACCESSO_ANTICIPATO: beta ? "true" : "false" }).app;
  app.push(a); return a;
};

describe("accesso anticipato", () => {
  it("il coach si registra senza dati fiscali, ma non avvia Stripe; il pilota non compra", async () => {
    const a = await crea(true);
    const s = await scenario(a, db);
    expect((await a.inject({ method: "GET", url: "/api/regole" })).json().accesso_anticipato).toBe(true);

    const r = await a.inject({ method: "POST", url: "/api/auth/registrazione",
      payload: { email: "beta-coach@corda.test", password: "password-lunga-3", nome: "Coach Beta", ruolo: "coach", accetto_termini: true } });
    expect(r.statusCode).toBe(201);
    const tok = r.json().token;
    const C = (method: string, url: string, payload?: any) => a.inject({ method, url, payload, headers: { authorization: `Bearer ${tok}` } });
    expect((await C("GET", "/api/coach-area/profilo")).json().codice_fiscale).toBeNull();
    // il coach prepara offerte e profilo
    expect((await C("POST", "/api/coach-area/offerte", { nome: "Prova", ore: 4, prezzo_cents: 20000 })).statusCode).toBeLessThan(300);
    const st = await C("POST", "/api/coach-area/stripe/onboarding");
    expect(st.statusCode).toBe(422);
    expect(st.json().errore.codice).toBe("accesso_anticipato");

    const acq = await s.P("POST", "/api/pilota/acquisti", { offerta_id: s.offerte[0].id }, chiave());
    expect(acq.status).toBe(422);
    expect(acq.body.errore.codice).toBe("accesso_anticipato");
  });

  it("lista d'attesa: stessa risposta se ripeti, una sola email al lancio", async () => {
    const a = await crea(true);
    const s = await scenario(a, db);
    for (let i = 0; i < 2; i++) {
      const r = await a.inject({ method: "POST", url: "/api/lista-attesa", payload: { email: " Uno@Esempio.it ", lingua: "en", coach_id: s.coach.utente.id } });
      expect(r.statusCode).toBe(200);
    }
    expect((await a.inject({ method: "POST", url: "/api/lista-attesa", payload: { email: "non-una-email" } })).statusCode).toBe(400);
    const righe = (await db.query("select email, lingua, coach_id from lista_attesa where email = 'uno@esempio.it'")).rows;
    expect(righe).toHaveLength(1);
    expect(righe[0]).toMatchObject({ lingua: "en", coach_id: s.coach.utente.id });

    const posta: Email[] = [];
    const invia = async (e: Email) => { posta.push(e); };
    expect(await avvisoLancio(db, invia, "https://corda.test", true)).toMatchObject({ inviate: 0 });
    await avvisoLancio(db, invia, "https://corda.test", false);
    await avvisoLancio(db, invia, "https://corda.test", false);
    const mie = posta.filter((e) => e.a === "uno@esempio.it");
    expect(mie).toHaveLength(1);
    expect(mie[0]!.oggetto).toContain("is open");
    const avv = await db.query("select count(*)::int n from notifica where tipo = 'lancio_coach'");
    expect(avv.rows[0].n).toBeGreaterThan(0);
  });

  it("fuori dall'accesso anticipato servono i dati fiscali, e si possono dare dopo", async () => {
    const beta = await crea(true);
    const r = await beta.inject({ method: "POST", url: "/api/auth/registrazione",
      payload: { email: "beta-coach2@corda.test", password: "password-lunga-3", nome: "Coach Beta Due", ruolo: "coach", accetto_termini: true } });
    const tok = r.json().token;
    const a = await crea(false);
    const C = (method: string, url: string, payload?: any) => a.inject({ method, url, payload, headers: { authorization: `Bearer ${tok}` } });
    const st = await C("POST", "/api/coach-area/stripe/onboarding");
    expect(st.json().errore.codice).toBe("dati_fiscali_mancanti");
    const f = await C("PUT", "/api/coach-area/fiscale", { nome_fiscale: "Coach Beta Due", codice_fiscale: "cbtcdu80a01h501z",
      indirizzo: { via: "Via Roma 2", citta: "Roma", cap: "00100" }, paese: "IT" });
    expect(f.statusCode).toBe(200);
    expect((await C("POST", "/api/coach-area/stripe/onboarding")).statusCode).toBe(200);
    // partita la verifica, i dati non si cambiano più da qui
    expect((await C("PUT", "/api/coach-area/fiscale", { nome_fiscale: "Altro Nome", codice_fiscale: "CBTCDU80A01H501Z",
      indirizzo: { via: "Via Roma 2", citta: "Roma", cap: "00100" }, paese: "IT" })).statusCode).toBe(422);
  });

  it("riepilogo settimanale: lunedì mattina, una volta sola", async () => {
    const posta: Email[] = [];
    const invia = async (e: Email) => { posta.push(e); };
    const domenica = new Date("2026-12-13T10:00:00Z"), lunedi = new Date("2026-12-14T08:30:00Z");
    expect(await riepilogoSettimanale(db, invia, "https://corda.test", ["admin@corda.test"], true, domenica)).toBe("non_oggi");
    const n = await riepilogoSettimanale(db, invia, "https://corda.test", ["admin@corda.test"], true, lunedi);
    expect(n).toHaveProperty("coach_totali");
    expect(await riepilogoSettimanale(db, invia, "https://corda.test", ["admin@corda.test"], true, new Date("2026-12-14T09:00:00Z"))).toBe("gia_inviato");
    expect(posta).toHaveLength(1);
    expect(posta[0]!.testo).toContain("lista d'attesa");
  });
});

describe("avviso registrazioni", () => {
  it("a ogni nuovo pilota o coach l'amministratore riceve un'email con i totali", async () => {
    const { inviaNotifiche } = await import("../src/email/invio.js");
    const a = await crea(true);
    const adm = await a.inject({ method: "POST", url: "/api/auth/registrazione",
      payload: { email: "capo@corda.test", password: "password-lunga-3", nome: "Capo", ruolo: "pilota", accetto_termini: true } });
    await db.query("update utente set ruoli = array_append(ruoli, 'admin') where id = $1", [adm.json().utente.id]);
    await a.inject({ method: "POST", url: "/api/auth/registrazione",
      payload: { email: "nuovo-coach@corda.test", password: "password-lunga-3", nome: "Anna Veloce", ruolo: "coach", accetto_termini: true } });
    const posta: Email[] = [];
    await inviaNotifiche(db, async (e) => { posta.push(e); }, "https://corda.test", 500);
    const mie = posta.filter((e) => e.a === "capo@corda.test");
    expect(mie).toHaveLength(1);
    expect(mie[0]!.oggetto).toContain("nuovo coach — Anna Veloce");
    expect(mie[0]!.testo).toMatch(/piloti: \d+\n• coach: \d+/);
    // nessun avviso al nuovo iscritto
    expect(posta.some((e) => e.a === "nuovo-coach@corda.test" && e.oggetto.includes("nuovo"))).toBe(false);
  });
});

describe("iRating dichiarato", () => {
  it("il pilota lo inserisce, il coach lo vede come non verificato", async () => {
    const a = await crea(false);
    const s = await scenario(a, db);
    const ko = await s.P("PUT", "/api/pilota/irating", { irating: 99999, licenza: "A" });
    expect(ko.status).toBe(400);
    const ok = await s.P("PUT", "/api/pilota/irating", { irating: 1842, licenza: "A" });
    expect(ok.body).toMatchObject({ irating: 1842, licenza: "A", verificato: false });
    // il coach lo vede quando il pilota è suo allievo
    await s.P("POST", "/api/pilota/acquisti", { offerta_id: s.offerte[0].id }, chiave());
    await db.query("update acquisto set stato = 'pagato' where pilota_id = $1", [s.pilota.utente.id]);
    const lista = await s.C("GET", "/api/coach-area/allievi");
    expect(lista.body.find((x: any) => x.id === s.pilota.utente.id)).toMatchObject({ irating: 1842, licenza: "A", verificato: false });
    const det = await s.C("GET", `/api/coach-area/allievi/${s.pilota.utente.id}`);
    expect(det.body.pilota).toMatchObject({ irating: 1842, licenza: "A", verificato: false });
    expect((await s.P("PUT", "/api/pilota/irating", { irating: null, licenza: null })).body.irating).toBeNull();
    // targa: numero e banda salvati, il coach li vede
    expect((await s.P("PUT", "/api/pilota/targa", { numero: "123", banda: null })).status).toBe(400);
    expect((await s.P("PUT", "/api/pilota/targa", { numero: "7", banda: "red" })).status).toBe(400);
    await s.P("PUT", "/api/pilota/targa", { numero: "7", banda: "#E8862E" });
    const l2 = await s.C("GET", "/api/coach-area/allievi");
    expect(l2.body.find((x: any) => x.id === s.pilota.utente.id)).toMatchObject({ numero: "7", banda: "#E8862E" });
    expect((await s.P("GET", "/api/pilota/profilo")).body).toMatchObject({ numero: "7", banda: "#E8862E", nome: "Luca Pilota" });
  });
});
