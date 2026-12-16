import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import Stripe from "stripe";
import type { Db } from "../src/db.js";
import { ambiente, chiave, databasePulito, orologio, scenario, SEGRETO_WH, StripeFinto } from "./aiuto.js";
import { emailAutomatiche } from "../src/jobs/automatiche.js";
import { componi, inviaNotifiche, type Email } from "../src/email/invio.js";

let db: Db;
let app: any;
let s: Awaited<ReturnType<typeof scenario>>;
const GIORNO = 86_400_000;
// 10:00 UTC = 11:00 a Roma: dentro la fascia 9–20
const ORA0 = new Date("2026-12-07T10:00:00Z");
const piu = (giorni: number, da = ORA0) => new Date(da.getTime() + giorni * GIORNO);
const op = { accessoAnticipato: false, recessoGiorni: 14, prezzoTeleCents: 690 };
const tipi = async (id: string) => (await db.query("select tipo from notifica where utente_id = $1 and tipo ~ '^(inv|srv)_' order by id", [id])).rows.map((r) => r.tipo);

beforeAll(async () => { db = await databasePulito(); });
afterAll(async () => { await app?.close(); await db.end(); });
beforeEach(async () => {
  app = await ambiente(db, new StripeFinto(), orologio(ORA0.toISOString()).adesso).app;
  s = await scenario(app, db);
  // iscritti 3 giorni prima del primo giro
  await db.query("update utente set creato_il = $1 where id = any($2)", [piu(-3), [s.pilota.utente.id, s.coach.utente.id]]);
});

async function compra() {
  const o = s.offerte[0];
  const r = await s.P("POST", "/api/pilota/acquisti", { offerta_id: o.id, usa_credito: true }, chiave());
  const a = (await db.query("select prezzo_cents - credito_cents + servizio_cents as dovuto from acquisto where id = $1", [r.body.acquisto])).rows[0];
  const evento = { id: `evt_${r.body.acquisto}`, object: "event", type: "checkout.session.completed", api_version: "2026-11-18", created: 1,
    data: { object: { id: `cs_test_${r.body.acquisto}`, object: "checkout.session", payment_status: "paid", amount_total: a.dovuto,
      currency: "eur", payment_intent: `pi_${r.body.acquisto.slice(0, 8)}`, metadata: { acquisto_id: r.body.acquisto } } } };
  const payload = JSON.stringify(evento);
  const w = await app.inject({ method: "POST", url: "/api/webhooks/stripe", payload,
    headers: { "content-type": "application/json", "stripe-signature": Stripe.webhooks.generateTestHeaderString({ payload, secret: SEGRETO_WH }) } });
  expect(w.statusCode).toBe(200);
  return r.body.acquisto as string;
}

describe("email automatiche", () => {
  it("un invito rimasto in coda più di un giorno non parte più", async () => {
    await emailAutomatiche(db, op, ORA0);
    await db.query("update notifica set creata_il = now() - interval '2 days' where inviata_il is null and tipo = 'inv_profilo'");
    const posta: Email[] = [];
    await inviaNotifiche(db, async (e) => { posta.push(e); }, "https://corda.test");
    expect(posta.some((e) => e.oggetto === "Completa la tua Scheda Pilota")).toBe(false);
    expect((await db.query("select esito from notifica where utente_id = $1 and tipo = 'inv_profilo'", [s.pilota.utente.id])).rows[0].esito).toBe("scaduta");
  });

  it("PROFILO: serie a 2, 7 e 14 giorni, un passo alla volta, si ferma quando la scheda è fatta", async () => {
    const p = s.pilota.utente.id;
    await emailAutomatiche(db, { ...op, accessoAnticipato: true }, ORA0);
    expect(await tipi(p)).toEqual(["inv_profilo"]);
    await emailAutomatiche(db, { ...op, accessoAnticipato: true }, piu(1));
    expect(await tipi(p)).toEqual(["inv_profilo"]); // il passo 2 è a 7 giorni dall'iscrizione
    await emailAutomatiche(db, { ...op, accessoAnticipato: true }, piu(5)); // 8 giorni dall'iscrizione, 5 dall'ultima
    expect(await tipi(p)).toEqual(["inv_profilo", "inv_profilo"]);
    // il pilota apre la Scheda Pilota: niente terzo promemoria
    await db.query(`update utente set guida = '{"visite":{"p_scheda":1}}' where id = $1`, [p]);
    await emailAutomatiche(db, { ...op, accessoAnticipato: true }, piu(20));
    expect(await tipi(p)).toEqual(["inv_profilo", "inv_profilo"]);
  });

  it("al massimo 40 inviti al giorno: il resto il giorno dopo", async () => {
    await db.query(`insert into notifica (utente_id, tipo, chiave, creata_il, inviata_il)
                    select $1, 'inv_profilo', 'riempi:' || g, $2, $2 from generate_series(1, 40) g`, [s.coach.utente.id, piu(-0.5)]);
    await emailAutomatiche(db, op, ORA0);
    expect(await tipi(s.pilota.utente.id)).toEqual([]);
    await emailAutomatiche(db, op, piu(1));
    expect(await tipi(s.pilota.utente.id)).toEqual(["inv_profilo"]);
    await db.query("delete from notifica where chiave like 'riempi:%'"); // il database è condiviso tra i test
  });

  it("fuori dalle 9–20 nell'ora della persona non parte niente", async () => {
    await emailAutomatiche(db, op, new Date("2026-12-07T03:00:00Z")); // le 4 a Roma
    expect(await tipi(s.pilota.utente.id)).toEqual([]);
  });

  it("in accesso anticipato partono solo PROFILO e PROFILO COACH", async () => {
    await db.query("update profilo_coach set lingue = '{}' where utente_id = $1", [s.coach.utente.id]);
    await emailAutomatiche(db, { ...op, accessoAnticipato: true }, ORA0);
    expect(await tipi(s.pilota.utente.id)).toEqual(["inv_profilo"]);
    expect(await tipi(s.coach.utente.id)).toEqual(["inv_profilo_coach"]);
    const n = (await db.query("select dati from notifica where tipo = 'inv_profilo_coach'")).rows[0];
    expect(n.dati.manca).toEqual(["lingue"]);
  });

  it("un invito ogni 2 giorni a persona: PRIMO COACH aspetta il suo turno", async () => {
    const p = s.pilota.utente.id;
    await emailAutomatiche(db, op, ORA0);
    expect(await tipi(p)).toEqual(["inv_profilo"]); // spettavano entrambi: parte il primo
    await emailAutomatiche(db, op, piu(1));
    expect(await tipi(p)).toEqual(["inv_profilo"]);
    await emailAutomatiche(db, op, piu(2));
    expect(await tipi(p)).toEqual(["inv_profilo", "inv_primo_coach"]);
  });

  it("dal link nell'email gli inviti si spengono; le email di servizio arrivano comunque", async () => {
    const p = s.pilota.utente.id;
    const token = (await db.query("select token_promemoria from utente where id = $1", [p])).rows[0].token_promemoria;
    expect((await app.inject({ method: "POST", url: "/api/promemoria", payload: { token: "0".repeat(40), attivi: false } })).statusCode).toBe(404);
    const r = await app.inject({ method: "POST", url: "/api/promemoria", payload: { token, attivi: false } });
    expect(r.json()).toEqual({ attivi: false });
    await compra();
    await emailAutomatiche(db, op, ORA0);
    expect(await tipi(p)).toEqual([]);
    expect(await tipi(s.coach.utente.id)).toContain("srv_nuovo_allievo");
    // riattivati
    await app.inject({ method: "POST", url: "/api/promemoria", payload: { token, attivi: true } });
    await emailAutomatiche(db, op, piu(1));
    expect(await tipi(p)).toEqual(["inv_profilo"]);
  });

  it("NUOVO ALLIEVO e RECESSO: una volta sola, con i dati giusti", async () => {
    const acq = await compra();
    await db.query("update acquisto set pagato_il = $2 where id = $1", [acq, piu(-11)]);
    // NUOVO ALLIEVO guarda solo gli acquisti degli ultimi 3 giorni: qui è vecchio
    await emailAutomatiche(db, op, ORA0);
    expect(await tipi(s.coach.utente.id)).toEqual([]);
    const rec = (await db.query("select dati from notifica where tipo = 'srv_recesso'")).rows;
    expect(rec).toHaveLength(1);
    expect(rec[0].dati).toMatchObject({ coach: "Marco Coach", ore_comprate: 4, ore: 4, giorni: 14 });
    await emailAutomatiche(db, op, piu(1));
    expect((await db.query("select count(*)::int n from notifica where tipo = 'srv_recesso'")).rows[0].n).toBe(1);
    // l'email: modello grafico, firma CORDA, niente link per disattivare (è di servizio)
    const posta: Email[] = [];
    await inviaNotifiche(db, async (e) => { posta.push(e); }, "https://corda.test");
    const m = posta.find((e) => e.oggetto.includes("recesso"))!;
    expect(m.html).toContain("https://corda.test/logo-corda.png");
    expect(m.html).toContain("Il team di CORDA Racing Academy");
    expect(m.testo).toContain("4 ore");
    expect(m.html).not.toContain("promemoria=");
  });

  it("gli inviti hanno il link per disattivarli e il nome è protetto", async () => {
    await db.query("update utente set nome = '<b>Luca</b>' where id = $1", [s.pilota.utente.id]);
    await emailAutomatiche(db, op, ORA0);
    // il giro di prova è "nel passato": la coda butta gli inviti più vecchi di un giorno
    await db.query("update notifica set creata_il = now() where inviata_il is null");
    const posta: Email[] = [];
    await inviaNotifiche(db, async (e) => { posta.push(e); }, "https://corda.test");
    const m = posta.find((e) => e.oggetto === "Completa la tua Scheda Pilota")!;
    expect(m.html).toMatch(/https:\/\/corda\.test\/\?promemoria=[0-9a-f]{64}/);
    expect(m.html).toContain("&lt;b&gt;Luca&lt;/b&gt;");
    expect(m.html).not.toContain("<b>Luca</b>");
  });

  it("tutti i testi si compongono in italiano e in inglese", () => {
    const dati = { ore: 3, coach: "Marco", ore_comprate: 4, giorni: 14, fine: ORA0.toISOString(), fine_periodo: ORA0.toISOString(),
      prezzo_cents: 690, manca: ["bio", "offerta"], fiscali: false, stripe: false, allievi: 2, pilota: "Luca", primo: true, importo_cents: 12345 };
    for (const tipo of ["inv_profilo", "inv_primo_coach", "inv_ore_ferme", "inv_ricarica", "inv_ci_manchi", "srv_recesso", "srv_benvenuto_tele",
      "inv_collega_app", "srv_carta", "srv_rinnovo", "inv_profilo_coach", "srv_pagamenti", "inv_agenda_vuota", "srv_nuovo_allievo", "srv_compenso"]) {
      for (const lingua of ["it", "en"]) {
        const m = componi({ tipo, dati, nome: "Luca", lingua, fuso: "Europe/Rome", stop_token: "a".repeat(64) }, "https://corda.test")!;
        expect(m, tipo).toBeTruthy();
        expect(m.testo).not.toMatch(/undefined|NaN|\[object/);
        expect(m.html).toContain(lingua === "it" ? "A presto in pista" : "See you on track");
        expect(m.html.includes("promemoria=")).toBe(tipo.startsWith("inv_"));
      }
    }
  });
});
