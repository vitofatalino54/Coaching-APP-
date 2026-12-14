import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Stripe from "stripe";
import type { Db } from "../src/db.js";
import { ambiente, chiave, databasePulito, orologio, scenario, SEGRETO_WH, StripeFinto } from "./aiuto.js";

let db: Db;
let app: any;
let s: Awaited<ReturnType<typeof scenario>>;
beforeAll(async () => {
  db = await databasePulito();
  app = await ambiente(db, new StripeFinto(), orologio("2026-12-10T10:00:00Z").adesso).app;
  s = await scenario(app, db);
});
afterAll(async () => { await app.close(); await db.end(); });

async function paga(acquistoId: string) {
  const a = (await db.query("select prezzo_cents - credito_cents + servizio_cents as dovuto from acquisto where id = $1", [acquistoId])).rows[0];
  const payload = JSON.stringify({ id: `evt_${acquistoId}`, object: "event", type: "checkout.session.completed", api_version: "2026-11-18", created: 1,
    data: { object: { id: `cs_test_${acquistoId}`, object: "checkout.session", payment_status: "paid", amount_total: a.dovuto, currency: "eur",
      payment_intent: `pi_${acquistoId.slice(0, 8)}`, metadata: { acquisto_id: acquistoId } } } });
  const r = await app.inject({ method: "POST", url: "/api/webhooks/stripe", payload,
    headers: { "content-type": "application/json", "stripe-signature": Stripe.webhooks.generateTestHeaderString({ payload, secret: SEGRETO_WH }) } });
  expect(r.statusCode).toBe(200);
}
const accedi = (email: string, password: string) => app.inject({ method: "POST", url: "/api/auth/accesso", payload: { email, password } });

describe("cancellazione dell'account", () => {
  it("si blocca finché ci sono ore o allievi in sospeso, poi cancella i dati personali", async () => {
    const emailPilota = (await db.query("select email from utente where id = $1", [s.pilota.utente.id])).rows[0].email;
    await db.query("insert into lista_attesa (email) values ($1)", [emailPilota]);
    const r = await s.P("POST", "/api/pilota/acquisti", { offerta_id: s.offerte[0].id, usa_credito: true }, chiave());
    await paga(r.body.acquisto);

    // password sbagliata: niente
    expect((await s.P("POST", "/api/io/elimina", { password: "sbagliata-123" })).body.errore.codice).toBe("password_errata");
    // ore non usate: prima il rimborso
    expect((await s.P("GET", "/api/io/eliminazione")).body).toMatchObject({ ore: 4, sessioni: 0 });
    expect((await s.P("POST", "/api/io/elimina", { password: "password-lunga-1" })).body.errore.codice).toBe("eliminazione_ore_non_usate");
    // il coach non lascia allievi con ore pagate
    expect((await s.C("POST", "/api/io/elimina", { password: "password-lunga-2" })).body.errore.codice).toBe("eliminazione_allievi_con_ore");

    // rimborso in credito: ora resta solo il credito, che si perde solo se lo si conferma
    expect((await s.P("POST", "/api/pilota/rimborsi", { coach_id: s.coach.utente.id, modo: "credito" }, chiave())).status).toBe(201);
    expect((await s.P("POST", "/api/io/elimina", { password: "password-lunga-1" })).body.errore.codice).toBe("eliminazione_credito_residuo");
    const ok = await s.P("POST", "/api/io/elimina", { password: "password-lunga-1", rinuncia_credito: true });
    expect(ok.status).toBe(200);

    // non si entra più, il token non vale, i dati personali non ci sono più
    expect((await s.P("GET", "/api/io")).status).toBe(401);
    expect((await accedi(emailPilota, "password-lunga-1")).statusCode).toBe(401);
    const u = (await db.query("select email, nome, eliminato_il from utente where id = $1", [s.pilota.utente.id])).rows[0];
    expect(u.email).not.toBe(emailPilota);
    expect(u).toMatchObject({ nome: "Account eliminato" });
    expect(u.eliminato_il).not.toBeNull();
    expect((await db.query("select 1 from lista_attesa where email = $1", [emailPilota])).rowCount).toBe(0);
    // il registro contabile resta intatto
    expect((await db.query("select count(*)::int n from movimento where pilota_id = $1", [s.pilota.utente.id])).rows[0].n).toBeGreaterThan(0);

    // ora il coach può andarsene: sparisce dalla vetrina e non si riapre
    expect((await s.C("POST", "/api/io/elimina", { password: "password-lunga-2" })).status).toBe(200);
    const v = await app.inject({ method: "GET", url: "/api/vetrina" });
    expect(v.json().map((c: any) => c.id)).not.toContain(s.coach.utente.id);
    const c = (await db.query("select candidatura, bio, codice_fiscale from profilo_coach where utente_id = $1", [s.coach.utente.id])).rows[0];
    expect(c).toMatchObject({ candidatura: "chiusa", bio: "", codice_fiscale: null });
    expect((await db.query("select count(*)::int n from offerta where coach_id = $1 and attiva", [s.coach.utente.id])).rows[0].n).toBe(0);
  });

  it("l'amministratore cancella un account dall'email, ma non un altro amministratore", async () => {
    const reg = async (email: string) => (await app.inject({ method: "POST", url: "/api/auth/registrazione",
      payload: { email, password: "password-lunga-9", nome: "Utente Prova", ruolo: "pilota", accetto_termini: true } })).json();
    const admin = await reg("admin-elimina@corda.test");
    await reg("da-togliere@corda.test");
    await reg("altro-admin@corda.test");
    await db.query("update utente set ruoli = array['pilota','admin'] where email in ('admin-elimina@corda.test','altro-admin@corda.test')");
    const A = (payload: any) => app.inject({ method: "POST", url: "/api/admin/utenti/elimina", payload, headers: { authorization: `Bearer ${admin.token}` } });
    expect((await A({ email: "altro-admin@corda.test" })).json().errore.codice).toBe("eliminazione_admin");
    expect((await A({ email: "nessuno@corda.test" })).statusCode).toBe(404);
    expect((await A({ email: "da-togliere@corda.test" })).statusCode).toBe(200);
    expect((await accedi("da-togliere@corda.test", "password-lunga-9")).statusCode).toBe(401);
    // un utente normale non può usare la rotta
    const normale = await reg("normale@corda.test");
    expect((await app.inject({ method: "POST", url: "/api/admin/utenti/elimina", payload: { email: "altro-admin@corda.test" },
      headers: { authorization: `Bearer ${normale.token}` } })).statusCode).toBe(403);
  });
});
