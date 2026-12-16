import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../src/db.js";
import { ambiente, chiave, databasePulito, orologio, scenario, StripeFinto } from "./aiuto.js";
import { inviaNotifiche, type Email } from "../src/email/invio.js";
import { promemoria } from "../src/jobs/lavori.js";
import * as auth from "../src/auth/auth.js";

let db: Db;
let app: any;
let s: Awaited<ReturnType<typeof scenario>>;
let clock: ReturnType<typeof orologio>;

beforeAll(async () => { db = await databasePulito(); });
afterAll(async () => { await app?.close(); await db.end(); });
beforeEach(async () => {
  clock = orologio("2026-12-07T10:00:00Z");
  app = await ambiente(db, new StripeFinto(), clock.adesso).app;
  s = await scenario(app, db);
});

const emailPilota = async () => (await db.query("select email from utente where id = $1", [s.pilota.utente.id])).rows[0].email;

describe("email", () => {
  it("recupero password: l'email contiene il link, poi il token sparisce dal database", async () => {
    const posta: Email[] = [];
    const email = await emailPilota();
    await app.inject({ method: "POST", url: "/api/auth/recupero", payload: { email } });
    const r = await inviaNotifiche(db, async (e) => { posta.push(e); }, "https://corda.test");
    expect(r.inviate).toBeGreaterThanOrEqual(1);
    const m = posta.find((e) => e.a === email)!;
    expect(m.oggetto).toMatch(/password/i);
    const token = decodeURIComponent(m.testo.match(/reimposta=([^\s]+)/)![1]!);
    const n = (await db.query("select dati, esito from notifica where tipo = 'recupero_password' and utente_id = $1", [s.pilota.utente.id])).rows[0];
    expect(n.esito).toBe("inviata");
    expect(n.dati.token).toBeUndefined();
    const ok = await app.inject({ method: "POST", url: "/api/auth/reimposta", payload: { token, password: "nuova-password-123" } });
    expect(ok.statusCode).toBe(200);
    const acc = await app.inject({ method: "POST", url: "/api/auth/accesso", payload: { email, password: "nuova-password-123" } });
    expect(acc.statusCode).toBe(200);
  });

  it("una seconda spedizione non manda di nuovo la stessa email", async () => {
    const posta: Email[] = [];
    await app.inject({ method: "POST", url: "/api/auth/recupero", payload: { email: await emailPilota() } });
    await inviaNotifiche(db, async (e) => { posta.push(e); }, "https://corda.test");
    const prima = posta.length;
    await inviaNotifiche(db, async (e) => { posta.push(e); }, "https://corda.test");
    expect(posta.length).toBe(prima);
  });

  it("senza servizio email le notifiche restano in coda; se l'invio fallisce si riprova", async () => {
    await app.inject({ method: "POST", url: "/api/auth/recupero", payload: { email: await emailPilota() } });
    const r = await inviaNotifiche(db, null, "https://corda.test");
    expect(r.servizio).toBe("assente");
    const f = await inviaNotifiche(db, async () => { throw new Error("rete"); }, "https://corda.test");
    expect(f.fallite).toBeGreaterThanOrEqual(1);
    const posta: Email[] = [];
    await inviaNotifiche(db, async (e) => { posta.push(e); }, "https://corda.test");
    expect(posta.some((e) => /password/i.test(e.oggetto))).toBe(true);
  });

  it("promemoria con nome del coach e ora nel fuso del pilota", async () => {
    // acquisto pagato direttamente + sessione domani alle 19 (Roma)
    await db.query("update notifica set inviata_il = now() where inviata_il is null");
    const o = s.offerte[0];
    const a = await s.P("POST", "/api/pilota/acquisti", { offerta_id: o.id }, chiave());
    await db.query("update acquisto set stato='pagato', pagato_il=now() where id=$1", [a.body.acquisto]);
    const { scriviMovimento } = await import("../src/domain/registro.js");
    await scriviMovimento(db as any, { tipo: "acquisto", chiave: `t-${a.body.acquisto}`, pilotaId: s.pilota.utente.id, coachId: s.coach.utente.id,
      acquistoId: a.body.acquisto, ore: 4, conto: null, importoCents: 0, valuta: "EUR", condizioni: { test: true } } as any);
    const al = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-08T18:00:00Z"] }, chiave());
    expect(al.status).toBe(201);
    clock.vai("2026-12-07T19:00:00Z");
    await promemoria(db, clock.adesso());
    const posta: Email[] = [];
    await inviaNotifiche(db, async (e) => { posta.push(e); }, "https://corda.test");
    const m = posta.find((e) => /Marco Coach/.test(e.oggetto))!;
    expect(m.testo).toMatch(/19:00/);
  });
});

describe("chat", () => {
  it("il pilota scrive a un coach prima di comprare; il coach la vede e risponde", async () => {
    const url = `/api/chat/${s.coach.utente.id}/${s.pilota.utente.id}`;
    expect((await s.C("POST", url, { testo: "Ciao!" })).status).toBe(403); // il coach non può iniziare
    expect((await s.P("POST", url, { testo: "Fai anche ruote scoperte?" })).status).toBe(201);
    const conv = await s.C("GET", "/api/coach-area/conversazioni");
    expect(conv.body[0]).toMatchObject({ pilota_id: s.pilota.utente.id, ultimo: "Fai anche ruote scoperte?", dal_pilota: true });
    expect((await s.C("POST", url, { testo: "Sì, certo." })).status).toBe(201);
    const msg = await s.P("GET", url);
    expect(msg.body.map((m: any) => m.testo)).toEqual(["Fai anche ruote scoperte?", "Sì, certo."]);
    const dopo = await s.P("GET", `${url}?dopo=${msg.body[0].id}`);
    expect(dopo.body).toHaveLength(1);
  });
});

describe("amministrazione", () => {
  it("solo gli indirizzi in ADMIN_EMAILS diventano admin", async () => {
    expect((await s.P("GET", "/api/admin/riepilogo")).status).toBe(403);
    await auth.concediAdmin(db, "altro@corda.test");
    expect((await s.P("GET", "/api/admin/riepilogo")).status).toBe(403);
    await auth.concediAdmin(db, ` ${(await emailPilota()).toUpperCase()} , altro@corda.test`);
    const r = await s.P("GET", "/api/admin/riepilogo");
    expect(r.status).toBe(200);
    expect(r.body.utenti.coach).toBeGreaterThanOrEqual(1);
    // lista d'attesa: totale, ancora da avvisare, nuovi della settimana
    await db.query("insert into lista_attesa (email, lingua) values ('a@x.test','it'), ('b@x.test','en')");
    await db.query("update lista_attesa set avvisato_il = now() where email = 'b@x.test'");
    expect((await s.P("GET", "/api/admin/riepilogo")).body.lista_attesa).toEqual({ totale: 2, da_avvisare: 1, settimana: 2 });
    expect((await s.P("GET", "/api/admin/candidature")).status).toBe(200);
    expect((await s.P("GET", "/api/admin/contestazioni")).status).toBe(200);
  });
});
