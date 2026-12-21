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

/* coach visibile ai piloti: approvato, con presentazione e un pacchetto di ore */
async function rendiPronto(id: string) {
  await db.query("update profilo_coach set candidatura = 'approvata', bio = 'Coach di prova con una presentazione completa.' where utente_id = $1", [id]);
  await db.query("insert into offerta (coach_id, nome, ore, prezzo_cents) values ($1, 'Pacchetto', 4, 16000)", [id]);
}

describe("accesso anticipato", () => {
  it("il coach si registra senza dati fiscali, ma non avvia Stripe; il pilota non compra", async () => {
    const a = await crea(true);
    const s = await scenario(a, db);
    expect((await a.inject({ method: "GET", url: "/api/regole" })).json().accesso_anticipato).toBe(true);

    const r = await a.inject({ method: "POST", url: "/api/auth/registrazione",
      payload: { email: "beta-coach@corda.test", password: "password-lunga-3", nome: "Coach Beta", ruolo: "coach", nazionalita: "IT", lingue: ["it"], irating: 2400, accetto_termini: true } });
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

  it("l'abbonamento alla telemetria si apre solo al lancio", async () => {
    const gw = new StripeFinto();
    const a = await ambiente(db, gw, orologio("2026-12-07T10:00:00Z").adesso, null, { ACCESSO_ANTICIPATO: "true", TELEMETRIA_EMAILS: "" }).app;
    const s = await scenario(a, db);
    const r = await s.P("POST", "/api/tele/abbonamento", {});
    expect(r.status).toBe(422);
    expect(r.body.errore.codice).toBe("accesso_anticipato");
    expect(gw.checkoutAbbonamento ?? []).toHaveLength(0);
    // il coach resta gratis e vede la sua telemetria
    expect((await s.C("GET", "/api/tele/accesso")).body).toMatchObject({ attiva: true, motivo: "coach" });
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
      payload: { email: "beta-coach2@corda.test", password: "password-lunga-3", nome: "Coach Beta Due", ruolo: "coach", nazionalita: "IT", lingue: ["it"], irating: 2400, accetto_termini: true } });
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

  it("modulo dei pagamenti dentro CORDA: senza chiave pubblicabile si usa la pagina di Stripe", async () => {
    const reg = async (a: any, email: string) => (await a.inject({ method: "POST", url: "/api/auth/registrazione",
      payload: { email, password: "password-lunga-3", nome: "Coach Modulo", ruolo: "coach", nazionalita: "IT", lingue: ["it"], irating: 2400, accetto_termini: true,
        fiscale: { nome_fiscale: "Coach Modulo", codice_fiscale: "CMDCMD80A01H501Z", indirizzo: { via: "Via Roma 2", citta: "Roma", cap: "00100" }, paese: "IT" } } })).json().token;
    // senza chiave pubblicabile
    const a = await crea(false);
    const tok = await reg(a, "modulo1@corda.test");
    const C = (url: string) => a.inject({ method: "POST", url, headers: { authorization: `Bearer ${tok}` } });
    const r1 = await C("/api/coach-area/stripe/sessione");
    expect(r1.statusCode).toBe(200);
    expect(r1.json()).toEqual({ incorporato: false });
    // con la chiave: sessione per lo stesso account, creato una volta sola
    const gw = new StripeFinto();
    const b = await ambiente(db, gw, orologio("2026-12-07T10:00:00Z").adesso, null, { ACCESSO_ANTICIPATO: "false", STRIPE_PUBLISHABLE_KEY: "pk_test_prova" }).app;
    app.push(b);
    const D = (url: string) => b.inject({ method: "POST", url, headers: { authorization: `Bearer ${tok}` } });
    const r2 = (await D("/api/coach-area/stripe/sessione")).json();
    expect(r2.incorporato).toBe(true);
    expect(r2.chiave_pubblica).toBe("pk_test_prova");
    const acc = (await db.query("select stripe_account_id from profilo_coach p join utente u on u.id = p.utente_id where u.email = 'modulo1@corda.test'")).rows[0].stripe_account_id;
    expect(r2.client_secret).toBe(`accs_secret_${acc}`);
    const r3 = (await D("/api/coach-area/stripe/sessione")).json();
    expect(r3.client_secret).toBe(`accs_secret_${acc}`);
    // un pilota non può chiederla
    const s = await scenario(b, db);
    expect((await s.P("POST", "/api/coach-area/stripe/sessione")).status).toBe(403);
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
      payload: { email: "nuovo-coach@corda.test", password: "password-lunga-3", nome: "Anna Veloce", ruolo: "coach", nazionalita: "IT", lingue: ["it"], irating: 2400, accetto_termini: true } });
    const posta: Email[] = [];
    await inviaNotifiche(db, async (e) => { posta.push(e); }, "https://corda.test", 500);
    const mie = posta.filter((e) => e.a === "capo@corda.test");
    expect(mie).toHaveLength(1);
    expect(mie[0]!.oggetto).toContain("nuovo coach — Anna Veloce");
    expect(mie[0]!.testo).toMatch(/piloti: \d+\n• coach: \d+/);
    // nessun avviso al nuovo iscritto
    expect(posta.some((e) => e.a === "nuovo-coach@corda.test" && e.oggetto.includes("nuovo"))).toBe(false);

    // ondata di iscrizioni: entro l'ora nessuna nuova email all'amministratore,
    // poi una sola con l'elenco
    for (const n of ["Uno", "Due", "Tre"])
      await a.inject({ method: "POST", url: "/api/auth/registrazione",
        payload: { email: `onda-${n.toLowerCase()}@corda.test`, password: "password-lunga-3", nome: `Pilota ${n}`, ruolo: "pilota", accetto_termini: true } });
    const posta2: Email[] = [];
    await inviaNotifiche(db, async (e) => { posta2.push(e); }, "https://corda.test", 500);
    expect(posta2.filter((e) => e.a === "capo@corda.test")).toHaveLength(0);
    await db.query("update notifica set inviata_il = inviata_il - interval '61 minutes' where tipo = 'nuova_registrazione' and inviata_il is not null");
    const posta3: Email[] = [];
    await inviaNotifiche(db, async (e) => { posta3.push(e); }, "https://corda.test", 500);
    const riass = posta3.filter((e) => e.a === "capo@corda.test");
    expect(riass).toHaveLength(1);
    expect(riass[0]!.oggetto).toContain("3 nuove registrazioni (0 coach, 3 piloti)");
    expect(riass[0]!.testo).toContain("Pilota Due (onda-due@corda.test) come pilota");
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

describe("nazionalità e lingue del coach", () => {
  it("obbligatorie alla registrazione, visibili ai piloti e filtrabili", async () => {
    const a = await crea(true);
    const s = await scenario(a, db);
    const reg = (extra: any) => a.inject({ method: "POST", url: "/api/auth/registrazione",
      payload: { email: `lingue-${Math.random().toString(36).slice(2, 8)}@corda.test`, password: "password-lunga-3", nome: "Coach Lingue",
        ruolo: "coach", accetto_termini: true, irating: 2100, ...extra } });
    // senza nazionalità o senza lingue: rifiutato con un messaggio che dice cosa fare
    const senza = await reg({ lingue: ["en"] });
    expect(senza.statusCode).toBe(400);
    expect(senza.json().errore.codice).toBe("profilo_coach_incompleto");
    expect((await reg({ nazionalita: "GB", lingue: [] })).statusCode).toBe(400);
    // lingua fuori elenco o nazionalità non valida
    expect((await reg({ nazionalita: "GB", lingue: ["klingon"] })).statusCode).toBe(400);
    expect((await reg({ nazionalita: "Inghilterra", lingue: ["en"] })).statusCode).toBe(400);
    // valida: minuscolo accettato, lingue ripetute tolte
    const ok = await reg({ nazionalita: "gb", lingue: ["en", "en", "it"] });
    expect(ok.statusCode).toBe(201);
    const id = ok.json().utente.id;
    await rendiPronto(id);
    const tok = ok.json().token;
    const C = (method: string, url: string, payload?: any) => a.inject({ method, url, payload, headers: { authorization: `Bearer ${tok}` } });
    expect((await C("GET", "/api/coach-area/profilo")).json()).toMatchObject({ nazionalita: "GB", lingue: ["en", "it"] });
    // il pilota vede nazionalità e lingue e filtra per lingua
    const tutti = (await s.P("GET", "/api/coach")).body;
    expect(tutti.find((c: any) => c.id === id)).toMatchObject({ nazionalita: "GB" });
    const solo = (await s.P("GET", "/api/coach?lingua=en")).body.map((c: any) => c.id);
    expect(solo).toContain(id);
    expect((await s.P("GET", "/api/coach?lingua=fr")).body.map((c: any) => c.id)).not.toContain(id);
    expect((await s.P("GET", `/api/coach/${id}`)).body).toMatchObject({ nazionalita: "GB" });
    // dal profilo si cambiano; testo libero non più accettato
    expect((await C("PUT", "/api/coach-area/profilo", { lingue: ["Inglese"] })).statusCode).toBe(400);
    expect((await C("PUT", "/api/coach-area/profilo", { lingue: [] })).statusCode).toBe(400);
    await C("PUT", "/api/coach-area/profilo", { lingue: ["fr"], nazionalita: "FR" });
    expect((await C("GET", "/api/coach-area/profilo")).json()).toMatchObject({ nazionalita: "FR", lingue: ["fr"] });
  });
});

describe("iRating del coach", () => {
  it("obbligatorio alla registrazione, aggiornabile, ordina il catalogo", async () => {
    const a = await crea(true);
    const s = await scenario(a, db);
    const reg = (extra: any) => a.inject({ method: "POST", url: "/api/auth/registrazione",
      payload: { email: `ir-${Math.random().toString(36).slice(2, 8)}@corda.test`, password: "password-lunga-3", nome: "Coach iR",
        ruolo: "coach", accetto_termini: true, nazionalita: "IT", lingue: ["it"], ...extra } });
    const senza = await reg({});
    expect(senza.statusCode).toBe(400);
    expect(senza.json().errore.codice).toBe("profilo_coach_incompleto");
    expect((await reg({ irating: 0 })).statusCode).toBe(400);
    expect((await reg({ irating: 20000 })).statusCode).toBe(400);
    expect((await reg({ irating: "alto" })).statusCode).toBe(400);
    const ok = await reg({ irating: 14900 });
    expect(ok.statusCode).toBe(201);
    const id = ok.json().utente.id;
    await rendiPronto(id);
    const C = (method: string, url: string, payload?: any) =>
      a.inject({ method, url, payload, headers: { authorization: `Bearer ${ok.json().token}` } });
    const p0 = (await C("GET", "/api/coach-area/profilo")).json();
    expect(p0.irating).toBe(14900);
    expect(p0.irating_aggiornato_il).toBeTruthy();
    // il catalogo mette per primo l'iRating più alto
    const tutti = (await s.P("GET", "/api/coach")).body;
    expect(tutti[0]).toMatchObject({ id, irating: 14900 });
    expect((await s.P("GET", `/api/coach/${id}`)).body).toMatchObject({ irating: 14900 });
    // aggiornarlo cambia la data; salvare altro no
    await db.query("update profilo_coach set irating_aggiornato_il = now() - interval '30 days' where utente_id = $1", [id]);
    await C("PUT", "/api/coach-area/profilo", { bio: "ciao" });
    const p1 = (await C("GET", "/api/coach-area/profilo")).json();
    expect(new Date(p1.irating_aggiornato_il).getTime()).toBeLessThan(Date.now() - 86400e3);
    expect((await C("PUT", "/api/coach-area/profilo", { irating: 16000 })).statusCode).toBe(400);
    await C("PUT", "/api/coach-area/profilo", { irating: 3200 });
    const p2 = (await C("GET", "/api/coach-area/profilo")).json();
    expect(p2.irating).toBe(3200);
    expect(new Date(p2.irating_aggiornato_il).getTime()).toBeGreaterThan(Date.now() - 60e3);
  });
});

describe("vetrina pubblica dei coach", () => {
  it("senza accesso: solo coach approvati e solo dati pubblici", async () => {
    const a = await crea(true);
    const reg = (nome: string, irating: number) => a.inject({ method: "POST", url: "/api/auth/registrazione",
      payload: { email: `vetrina-${Math.random().toString(36).slice(2, 8)}@corda.test`, password: "password-lunga-3", nome,
        ruolo: "coach", accetto_termini: true, nazionalita: "IT", lingue: ["it"], irating } });
    const ok = await reg("Coach Vetrina", 14950);
    const nascosto = await reg("Coach In Revisione", 14990);
    await rendiPronto(ok.json().utente.id);
    // approvato ma con il profilo vuoto: non compare
    const vuoto = await reg("Coach Vuoto", 14970);
    await db.query("update profilo_coach set candidatura = 'approvata' where utente_id = $1", [vuoto.json().utente.id]);
    const r = await a.inject({ method: "GET", url: "/api/vetrina" });
    expect(r.statusCode).toBe(200);
    const ids = r.json().map((c: any) => c.id);
    expect(ids).toContain(ok.json().utente.id);
    expect(ids).not.toContain(nascosto.json().utente.id);
    expect(ids).not.toContain(vuoto.json().utente.id);
    const c = r.json().find((x: any) => x.id === ok.json().utente.id);
    expect(c).toMatchObject({ nome: "Coach Vetrina", irating: 14950, nazionalita: "IT" });
    const testo = JSON.stringify(r.json());
    expect(testo).not.toMatch(/email|codice_fiscale|partita_iva|indirizzo|stripe|link_sessione/);
    // il catalogo completo resta riservato a chi ha fatto l'accesso
    expect((await a.inject({ method: "GET", url: "/api/coach" })).statusCode).toBe(401);
  });
});

describe("lingue del sito", () => {
  it("spagnolo e francese accettati; le email arrivano in inglese", async () => {
    const a = await crea(true);
    const r = await a.inject({ method: "POST", url: "/api/auth/registrazione",
      payload: { email: `es-${Math.random().toString(36).slice(2, 8)}@corda.test`, password: "password-lunga-3", nome: "Piloto",
        ruolo: "pilota", accetto_termini: true, lingua: "es" } });
    expect(r.statusCode).toBe(201);
    expect((await db.query("select lingua from utente where id = $1", [r.json().utente.id])).rows[0].lingua).toBe("es");
    expect((await a.inject({ method: "POST", url: "/api/lista-attesa", payload: { email: "fr@esempio.it", lingua: "fr" } })).statusCode).toBe(200);
    expect((await a.inject({ method: "POST", url: "/api/lista-attesa", payload: { email: "de@esempio.it", lingua: "de" } })).statusCode).toBe(400);
    const posta: Email[] = [];
    await avvisoLancio(db, async (e: Email) => { posta.push(e); }, "https://corda.test", false);
    expect(posta.find((e) => e.a === "fr@esempio.it")!.oggetto).toContain("is open");
  });
});

describe("limite dei tentativi di accesso", () => {
  it("conta per indirizzo vero (CF-Connecting-IP), non per X-Forwarded-For", async () => {
    const a = await crea(true);
    const prova = (xff: string, cf = "198.51.100.9") => a.inject({ method: "POST", url: "/api/auth/accesso",
      headers: { "x-forwarded-for": xff, "cf-connecting-ip": cf }, payload: { email: "nessuno@corda.test", password: "sbagliata-123" } });
    const codici: number[] = [];
    for (let i = 0; i < 11; i++) codici.push((await prova(`203.0.113.${i}`)).statusCode);
    expect(codici.slice(0, 10).every((c) => c === 401)).toBe(true);
    expect(codici[10]).toBe(429);
    // un altro indirizzo vero non è bloccato
    expect((await prova("203.0.113.99", "198.51.100.10")).statusCode).toBe(401);
  });
});
