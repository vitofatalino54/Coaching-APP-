/* Abbonamento alla telemetria: chi la usa gratis, avvio, stato da Stripe,
   disdetta, recesso con rimborso, blocco dell'app, eliminazione account. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import Stripe from "stripe";
import type { Db } from "../src/db.js";
import { ambiente, chiave, databasePulito, orologio, scenario, SEGRETO_WH, StripeFinto } from "./aiuto.js";
import { ArchivioFinto } from "../src/archivio/archivio.js";
import { allineaTutti } from "../src/domain/abbonamento.js";
import * as auth from "../src/auth/auth.js";

let db: Db, app: any, gw: StripeFinto, s: Awaited<ReturnType<typeof scenario>>;
const ora = orologio("2026-12-11T10:00:00Z");

beforeAll(async () => { db = await databasePulito(); });
afterAll(async () => { await app?.close(); await db.end(); });
beforeEach(async () => {
  ora.vai("2026-12-11T10:00:00Z");
  await db.query("delete from tele_pagamento; delete from tele_abbonamento");
  gw = new StripeFinto();
  // nessuno nell'elenco di prova: per il pilota serve l'abbonamento
  app = await ambiente(db, gw, ora.adesso, new ArchivioFinto(), { TELEMETRIA_EMAILS: "" }).app;
  s = await scenario(app, db);
});

async function webhook(evento: any) {
  const payload = JSON.stringify({ object: "event", api_version: "2026-11-18", created: 1, ...evento });
  const firma = Stripe.webhooks.generateTestHeaderString({ payload, secret: SEGRETO_WH });
  const r = await app.inject({ method: "POST", url: "/api/webhooks/stripe", payload, headers: { "content-type": "application/json", "stripe-signature": firma } });
  return r.json();
}
const accesso = async (q = "") => (await s.P("GET", `/api/tele/accesso${q}`)).body;

/* il pilota paga su Stripe: pagina di pagamento, poi webhook */
async function abbonati(id = `sub_${s.pilota.utente.id.slice(0, 8)}`) {
  const r = await s.P("POST", "/api/tele/abbonamento", { prezzo_cents: 1 });
  expect(r.status).toBe(200);
  gw.attivaFinto(id, s.pilota.utente.id, ora.adesso());
  const w = await webhook({ id: `evt_cs_${id}`, type: "checkout.session.completed", data: { object: {
    id: "cs_abb_1", object: "checkout.session", mode: "subscription", payment_status: "paid", subscription: id,
    customer: `cus_x`, metadata: { tipo: "abbonamento_tele", utente_id: s.pilota.utente.id } } } });
  expect(w.esito).toBe("abbonamento_attivato");
  return id;
}

describe("abbonamento alla telemetria", () => {
  it("coach e amministratori la usano gratis; il pilota senza abbonamento no", async () => {
    expect(await accesso()).toMatchObject({ attiva: false, motivo: null, prezzo_cents: 690 });
    expect((await s.P("POST", "/api/tele/codice")).status).toBe(403);
    expect((await s.C("GET", "/api/tele/accesso")).body).toMatchObject({ attiva: true, motivo: "coach" });
    // chi la ha gratis non si abbona
    expect((await s.C("POST", "/api/tele/abbonamento")).body.errore.codice).toBe("telemetria_gratis");
  });

  it("il prezzo lo decide il server; due clic riusano la stessa pagina di pagamento", async () => {
    const a = await s.P("POST", "/api/tele/abbonamento", { prezzo_cents: 1 });
    const b = await s.P("POST", "/api/tele/abbonamento");
    expect(gw.checkoutAbbonamento.length).toBe(1);
    expect(gw.checkoutAbbonamento[0].prezzoCents).toBe(690);
    expect(b.body.checkout_url).toBe(a.body.checkout_url);
    ora.avanti(1); // pagina scaduta: se ne apre una nuova
    await s.P("POST", "/api/tele/abbonamento");
    expect(gw.checkoutAbbonamento.length).toBe(2);
  });

  it("pagato: telemetria attiva, stato e pagamenti da Stripe, poi guadagni", async () => {
    await auth.concediAdmin(db, (await db.query("select email from utente where id = $1", [s.coach.utente.id])).rows[0].email);
    const g0 = (await s.C("GET", "/api/admin/guadagni")).body;
    const id = await abbonati();
    let a = await accesso("?allinea=1");
    expect(a).toMatchObject({ attiva: true, motivo: "abbonamento" });
    expect(a.abbonamento).toMatchObject({ attivo: true, disdetto: false, recesso_possibile: true });
    expect(new Date(a.abbonamento.fine_periodo).getTime()).toBeGreaterThan(ora.adesso().getTime());
    expect((await s.P("POST", "/api/tele/codice")).status).toBe(200);
    // già attivo: non si apre un secondo abbonamento
    expect((await s.P("POST", "/api/tele/abbonamento")).body.errore.codice).toBe("abbonamento_attivo");
    // fattura pagata (webhook): una riga sola anche se arriva due volte
    const fattura = { type: "invoice.paid", data: { object: { id: `in_${id}_1`, object: "invoice", amount_paid: 690, created: 1765447200,
      status_transitions: { paid_at: 1765447200 }, parent: { subscription_details: { subscription: id, metadata: { tipo: "abbonamento_tele", utente_id: s.pilota.utente.id } } } } } };
    expect((await webhook({ id: "evt_in_1", ...fattura })).esito).toBe("pagamento_abbonamento_registrato");
    await webhook({ id: "evt_in_2", ...fattura });
    const g = (await s.C("GET", "/api/admin/guadagni")).body;
    expect(g.totale.abbonamenti - g0.totale.abbonamenti).toBe(690);
    expect(g.totale.costi_stripe - g0.totale.costi_stripe).toBe(35); // stima 1,5% + 0,25 €
  });

  it("disdetta: resta attivo fino a fine mese; si può riattivare; a fine periodo Stripe lo chiude", async () => {
    const id = await abbonati();
    expect((await s.P("POST", "/api/tele/abbonamento/disdici")).status).toBe(200);
    let a = await accesso();
    expect(a).toMatchObject({ attiva: true, abbonamento: { disdetto: true } });
    await s.P("POST", "/api/tele/abbonamento/riattiva");
    expect((await accesso()).abbonamento.disdetto).toBe(false);
    // fine periodo dopo una disdetta: arriva l'evento di chiusura
    const sub = { ...(await gw.leggiAbbonamento(id)), stato: "canceled" };
    await webhook({ id: "evt_del", type: "customer.subscription.deleted", data: { object: {
      id, object: "subscription", status: "canceled", customer: sub.customer, start_date: 1765447200,
      metadata: { tipo: "abbonamento_tele", utente_id: s.pilota.utente.id }, items: { data: [{ current_period_end: 1768125600 }] } } } });
    a = await accesso();
    expect(a).toMatchObject({ attiva: false, abbonamento: { stato: "canceled", attivo: false } });
  });

  it("recesso nei primi 14 giorni: chiuso subito e rimborsato tutto, una volta sola", async () => {
    const id = await abbonati();
    ora.avanti(24 * 5);
    const r = await s.P("POST", "/api/tele/abbonamento/recesso");
    expect(r.body).toEqual({ rimborsato_cents: 690 });
    expect(gw.rimborsi).toEqual([expect.objectContaining({ paymentIntent: `pi_${id}_1`, importoCents: 690, chiave: `recesso_tele:in_${id}_1` })]);
    expect((await accesso()).attiva).toBe(false);
    expect((await s.P("POST", "/api/tele/abbonamento/recesso")).body.errore.codice).toBe("recesso_scaduto");
    expect(gw.rimborsi.length).toBe(1);
    const p = await db.query("select importo_cents, rimborsato_cents from tele_pagamento where utente_id = $1", [s.pilota.utente.id]);
    expect(p.rows).toEqual([{ importo_cents: 690, rimborsato_cents: 690 }]);
  });

  it("dopo 14 giorni niente recesso: si disdice e basta", async () => {
    await abbonati();
    ora.avanti(24 * 15);
    expect((await accesso()).abbonamento.recesso_possibile).toBe(false);
    expect((await s.P("POST", "/api/tele/abbonamento/recesso")).body.errore.codice).toBe("recesso_scaduto");
    expect(gw.rimborsi.length).toBe(0);
  });

  it("abbonamento chiuso: l'app non può più inviare sessioni né la diretta", async () => {
    const id = await abbonati();
    const c = await s.P("POST", "/api/tele/codice");
    const t = (await app.inject({ method: "POST", url: "/api/tele/app/collega", payload: { codice: c.body.codice, nome: "PC" } })).json().token;
    gw.abbonamenti.get(id)!.stato = "canceled";
    ora.avanti(21);
    expect(await allineaTutti(db, gw, ora.adesso())).toEqual({ allineati: 1, errori: 0 });
    const r = await app.inject({ method: "POST", url: "/api/tele/app/sessioni", payload: {}, headers: { authorization: `Bearer ${t}` } });
    expect(r.statusCode).toBe(403);
    expect(r.json().errore.codice).toBe("telemetria_non_attiva");
    const l = await app.inject({ method: "POST", url: "/api/tele/app/live", payload: { c: [] }, headers: { authorization: `Bearer ${t}` } });
    expect(l.statusCode).toBe(403);
  });

  it("allineamento giornaliero: una volta al giorno, non a ogni giro dei lavori", async () => {
    await abbonati();
    await accesso("?allinea=1");
    expect(await allineaTutti(db, gw, ora.adesso())).toEqual({ allineati: 0, errori: 0 });
    ora.avanti(21);
    expect(await allineaTutti(db, gw, ora.adesso())).toEqual({ allineati: 1, errori: 0 });
  });

  it("eliminazione dell'account: l'abbonamento si chiude prima", async () => {
    const id = await abbonati();
    const r = await s.P("POST", "/api/io/elimina", { password: "password-lunga-1" }, chiave());
    expect(r.status).toBe(200);
    expect(gw.abbonamenti.get(id)!.stato).toBe("canceled");
  });
});
