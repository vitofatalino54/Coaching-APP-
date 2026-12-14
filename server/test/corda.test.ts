import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import Stripe from "stripe";
import type { Db } from "../src/db.js";
import { inTx } from "../src/db.js";
import { ambiente, chiave, databasePulito, orologio, scenario, SEGRETO_WH, StripeFinto } from "./aiuto.js";
import { confermaAutomatica, liquidazione, promemoria } from "../src/jobs/lavori.js";
import { prezzoOreConsumate } from "../src/domain/rimborsi.js";
import * as auth from "../src/auth/auth.js";
import { bpCommissione, leggiConfig, regoleDa } from "../src/config.js";

let db: Db;
let gw: StripeFinto;
let clock: ReturnType<typeof orologio>;
let env: ReturnType<typeof ambiente>;
let app: Awaited<ReturnType<typeof ambiente>["app"]>;
let s: Awaited<ReturnType<typeof scenario>>;

const firmato = (evento: object) => {
  const payload = JSON.stringify(evento);
  return { payload, firma: Stripe.webhooks.generateTestHeaderString({ payload, secret: SEGRETO_WH }) };
};
async function webhook(evento: object, firma?: string) {
  const f = firmato(evento);
  return app.inject({ method: "POST", url: "/api/webhooks/stripe", payload: f.payload,
    headers: { "content-type": "application/json", "stripe-signature": firma ?? f.firma } });
}
let nEvento = 0;
const eventoPagato = (acquistoId: string, importo: number, extra: object = {}) => ({
  id: `evt_${++nEvento}`, object: "event", type: "checkout.session.completed", api_version: "2026-11-18", created: 1,
  data: { object: { id: `cs_test_${acquistoId}`, object: "checkout.session", payment_status: "paid", amount_total: importo,
    currency: "eur", payment_intent: `pi_${acquistoId.slice(0, 8)}`, metadata: { acquisto_id: acquistoId }, ...extra } },
});

/* acquista un'offerta e simula il webhook di pagamento */
async function compra(indiceOfferta: number) {
  const o = s.offerte[indiceOfferta];
  const r = await s.P("POST", "/api/pilota/acquisti", { offerta_id: o.id, usa_credito: true }, chiave());
  if (r.body.stato === "in_attesa") {
    const a = (await db.query("select prezzo_cents - credito_cents + servizio_cents as dovuto from acquisto where id = $1", [r.body.acquisto])).rows[0];
    const w = await webhook(eventoPagato(r.body.acquisto, a.dovuto));
    expect(w.statusCode).toBe(200);
  }
  return r.body.acquisto as string;
}
const saldo = async () => (await s.P("GET", "/api/pilota/portafoglio")).body;
const sessioniDb = async () => (await db.query("select * from sessione where pilota_id = $1 order by inizio", [s.pilota.utente.id])).rows;

beforeAll(async () => { db = await databasePulito(); });
afterAll(async () => { await app?.close(); await db.end(); });
beforeEach(async () => {
  gw = new StripeFinto();
  clock = orologio("2026-12-07T10:00:00Z"); // lunedì
  env = ambiente(db, gw, clock.adesso);
  app = await env.app;
  s = await scenario(app, db);
});

describe("autenticazione e ruoli", () => {
  it("registra, accede, rifiuta password sbagliata, esce", async () => {
    const r = await app.inject({ method: "POST", url: "/api/auth/accesso", payload: { email: "nessuno@corda.test", password: "x".repeat(12) } });
    expect(r.statusCode).toBe(401);
    expect(r.json().errore.azione).toBeTruthy();
    const io = await s.P("GET", "/api/io");
    expect(io.body.ruoli).toEqual(["pilota"]);
    await s.P("POST", "/api/auth/uscita");
    expect((await s.P("GET", "/api/io")).status).toBe(401);
  });

  it("il coach deve dare i dati fiscali alla registrazione", async () => {
    const r = await app.inject({ method: "POST", url: "/api/auth/registrazione",
      payload: { email: "c2@corda.test", password: "password-lunga-3", nome: "Coach Senza Dati", ruolo: "coach", nazionalita: "IT", lingue: ["it"], irating: 2400, accetto_termini: true } });
    expect(r.statusCode).toBe(400);
    expect(JSON.stringify(r.json())).toContain("fiscale");
  });

  it("senza accettare i Termini non ci si registra; accettandoli si salva versione e data", async () => {
    const no = await app.inject({ method: "POST", url: "/api/auth/registrazione",
      payload: { email: "t1@corda.test", password: "password-lunga-3", nome: "Pilota Senza Ok", ruolo: "pilota" } });
    expect(no.statusCode).toBe(400);
    expect(JSON.stringify(no.json())).toContain("accetto_termini");
    const u = (await db.query("select termini_versione, termini_accettati_il from utente where id = $1", [s.pilota.utente.id])).rows[0];
    expect(u.termini_versione).toBe(auth.TERMINI_VERSIONE);
    expect(u.termini_accettati_il).toBeInstanceOf(Date);
  });

  it("nel database ci sono solo hash di password e token", async () => {
    const u = (await db.query("select password_hash from utente where id = $1", [s.pilota.utente.id])).rows[0];
    expect(u.password_hash.startsWith("$argon2id$")).toBe(true);
    const t = await db.query("select 1 from sessione_auth where token_hash = $1", [s.pilota.token]);
    expect(t.rowCount).toBe(0);
  });

  it("recupero password: link monouso, chiude le sessioni aperte", async () => {
    const email = (await db.query("select email from utente where id = $1", [s.pilota.utente.id])).rows[0].email;
    const token = (await auth.chiediRecupero(db, email))!;
    await auth.reimpostaPassword(db, token, "nuova-password-123");
    expect((await s.P("GET", "/api/io")).status).toBe(401);
    await expect(auth.reimpostaPassword(db, token, "altra-password-123")).rejects.toThrow(/scaduto|usato/);
    await auth.accedi(db, email, "nuova-password-123");
  });

  it("un pilota non agisce sulle sessioni di un altro; un coach non vede chi non è suo allievo", async () => {
    await compra(0);
    const al = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-10T17:00:00Z"] }, chiave());
    const sid = al.body.sessioni[0];
    const altro = await scenario(app, db); // un secondo pilota e un secondo coach
    expect((await altro.P("POST", `/api/sessioni/${sid}/cancella`, {}, chiave())).status).toBe(403);
    expect((await altro.C("GET", `/api/coach-area/allievi/${s.pilota.utente.id}`)).status).toBe(403);
    expect((await s.C("GET", `/api/coach-area/allievi/${s.pilota.utente.id}`)).status).toBe(200);
    expect((await s.P("GET", "/api/coach-area/allievi")).status).toBe(403); // ruolo sbagliato
  });
});

describe("acquisto e webhook", () => {
  it("doppio acquisto con la stessa chiave: un solo acquisto, un solo checkout", async () => {
    const k = chiave();
    const o = s.offerte[0];
    const [a, b] = await Promise.all([
      s.P("POST", "/api/pilota/acquisti", { offerta_id: o.id }, k),
      s.P("POST", "/api/pilota/acquisti", { offerta_id: o.id }, k),
    ]);
    expect(a.body.acquisto).toBe(b.body.acquisto);
    expect((await db.query("select count(*)::int as n from acquisto where pilota_id = $1", [s.pilota.utente.id])).rows[0].n).toBe(1);
    expect(gw.checkout.length).toBeLessThanOrEqual(2); // Stripe deduplica con la sua chiave checkout:<acquisto>
    expect(new Set(gw.checkout.map((c) => c.acquistoId)).size).toBe(1);
  });

  it("il client non decide il prezzo: l'importo viene dall'offerta", async () => {
    await s.P("POST", "/api/pilota/acquisti", { offerta_id: s.offerte[0].id, prezzo_cents: 1 }, chiave());
    expect(gw.checkout[0].importoCents).toBe(26500);
    expect(gw.checkout[0].servizioCents).toBe(795); // 3% sopra il prezzo del coach, riga a parte
  });

  it("costo di servizio: lo paga il pilota, va nel totale dell'offerta e il webhook lo pretende", async () => {
    const c = await s.P("GET", `/api/coach/${s.coach.utente.id}`);
    expect(c.body.offerte[0].servizio_cents).toBe(795);
    expect(c.body.offerte[0].totale_cents).toBe(27295);
    const r = await s.P("POST", "/api/pilota/acquisti", { offerta_id: s.offerte[0].id }, chiave());
    // importo senza costo di servizio: rifiutato, nessuna ora
    expect((await webhook(eventoPagato(r.body.acquisto, 26500))).statusCode).toBe(500);
    expect((await saldo()).ore_totali).toBe(0);
    expect((await webhook({ ...eventoPagato(r.body.acquisto, 27295), id: "evt_giusto" })).json().esito).toBe("pagato");
    const m = (await db.query("select condizioni from movimento where tipo = 'acquisto' and acquisto_id = $1", [r.body.acquisto])).rows[0];
    expect(m.condizioni.servizio_cents).toBe(795);
  });

  it("le ore arrivano solo col webhook; webhook ripetuto due volte accredita una volta", async () => {
    const r = await s.P("POST", "/api/pilota/acquisti", { offerta_id: s.offerte[1].id }, chiave());
    expect((await saldo()).ore_totali).toBe(0);
    const ev = eventoPagato(r.body.acquisto, 51500);
    expect((await webhook(ev)).json().esito).toBe("pagato");
    expect((await webhook(ev)).json().esito).toBe("duplicato");
    // stesso pagamento con un evento diverso (Stripe può reinviare)
    expect((await webhook({ ...ev, id: "evt_altro" })).json().esito).toBe("gia_pagato");
    expect((await saldo()).ore_totali).toBe(8);
  });

  it("firma assente o sbagliata: evento rifiutato", async () => {
    const r = await s.P("POST", "/api/pilota/acquisti", { offerta_id: s.offerte[0].id }, chiave());
    const ev = eventoPagato(r.body.acquisto, 27295);
    expect((await webhook(ev, "t=1,v1=firmafalsa")).statusCode).toBe(400);
    const senza = await app.inject({ method: "POST", url: "/api/webhooks/stripe", payload: JSON.stringify(ev), headers: { "content-type": "application/json" } });
    expect(senza.statusCode).toBe(400);
    expect((await saldo()).ore_totali).toBe(0);
  });

  it("importo incassato diverso dal dovuto: nessuna ora", async () => {
    const r = await s.P("POST", "/api/pilota/acquisti", { offerta_id: s.offerte[0].id }, chiave());
    expect((await webhook(eventoPagato(r.body.acquisto, 100))).statusCode).toBe(500);
    expect((await saldo()).ore_totali).toBe(0);
  });

  it("checkout scaduto: nessun movimento di ore", async () => {
    const r = await s.P("POST", "/api/pilota/acquisti", { offerta_id: s.offerte[0].id }, chiave());
    const ev = { ...eventoPagato(r.body.acquisto, 27295), type: "checkout.session.expired" };
    expect((await webhook(ev)).json().esito).toBe("acquisto_chiuso");
    expect((await db.query("select stato from acquisto where id = $1", [r.body.acquisto])).rows[0].stato).toBe("annullato");
    expect((await saldo()).ore_totali).toBe(0);
  });

  it("tetto di 100 ore sommate su tutti i coach", async () => {
    await db.query("update offerta set attiva = false where coach_id = $1", [s.coach.utente.id]);
    const grande = await s.C("POST", "/api/coach-area/offerte", { nome: "Maxi", ore: 60, prezzo_cents: 300000 });
    s.offerte[3] = grande.body;
    await compra(3);
    const r = await s.P("POST", "/api/pilota/acquisti", { offerta_id: grande.body.id }, chiave());
    expect(r.status).toBe(422);
    expect(r.body.errore.codice).toBe("tetto_superato");
  });
});

describe("sessioni e finestra delle 24 ore", () => {
  it("allocazione oltre il saldo: rifiutata", async () => {
    await compra(0); // 4 ore
    const inizi = ["10", "11", "12", "13", "14"].map((d) => `2026-12-${d}T17:00:00Z`);
    const r = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi }, chiave());
    expect(r.status).toBe(422);
    expect(r.body.errore.codice).toBe("ore_insufficienti");
    expect((await sessioniDb()).length).toBe(0);
  });

  it("due allocazioni parallele non spendono la stessa ora", async () => {
    await compra(0);
    await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-09T17:00:00Z", "2026-12-09T18:00:00Z", "2026-12-09T19:00:00Z"] }, chiave());
    const [a, b] = await Promise.all(["2026-12-10T17:00:00Z", "2026-12-11T17:00:00Z"].map((i) =>
      s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: [i] }, chiave())));
    expect([a!.status, b!.status].sort()).toEqual([201, 422]);
    expect((await saldo()).ore_totali).toBe(0);
  });

  it("allocazione su slot non disponibile, nel passato o già occupato: rifiutata", async () => {
    await compra(0);
    const al = (inizio: string) => s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: [inizio] }, chiave());
    expect((await al("2026-12-10T03:00:00Z")).body.errore.codice).toBe("slot_non_disponibile"); // 04:00 a Roma
    expect((await al("2026-12-01T17:00:00Z")).body.errore.codice).toBe("slot_nel_passato");
    expect((await al("2026-12-10T17:30:00Z")).body.errore.codice).toBe("slot_non_valido");
    await s.C("POST", "/api/coach-area/sospensioni", { dal: "2026-12-20T00:00:00Z", al: "2026-12-21T00:00:00Z" });
    expect((await al("2026-12-20T17:00:00Z")).body.errore.codice).toBe("slot_non_disponibile");
    expect((await al("2026-12-10T17:00:00Z")).status).toBe(201);
    expect((await al("2026-12-10T17:00:00Z")).body.errore.codice).toBe("slot_occupato");
    expect((await saldo()).ore_totali).toBe(3);
  });

  it("cancellazione a cavallo delle 24 ore", async () => {
    await compra(0);
    const r = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id,
      inizi: ["2026-12-09T17:00:00Z", "2026-12-10T17:00:00Z"] }, chiave());
    const [prima, seconda] = r.body.sessioni;
    // prima: alle 17:00:01 del giorno prima mancano meno di 24 ore → tardiva
    clock.vai("2026-12-08T17:00:01Z");
    const c1 = await s.P("POST", `/api/sessioni/${prima}/cancella`, {}, chiave());
    expect(c1.body).toMatchObject({ ora_restituita: false, coach_pagato: true });
    // seconda: 24 ore e un secondo prima → l'ora torna
    clock.vai("2026-12-09T16:59:59Z");
    const c2 = await s.P("POST", `/api/sessioni/${seconda}/cancella`, {}, chiave());
    expect(c2.body).toMatchObject({ ora_restituita: true, coach_pagato: false });
    expect((await saldo()).ore_totali).toBe(3);
    const comp = await s.C("GET", "/api/coach-area/compensi");
    // 265€/4 = 66,25€ l'ora, meno 12% (7,95€) = 58,30€
    expect(comp.body.maturato_cents).toBe(5830);
  });

  it("spostare a meno di 24 ore e poi cancellare non aggira la finestra", async () => {
    await compra(0);
    const r = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-09T17:00:00Z"] }, chiave());
    const id = r.body.sessioni[0];
    clock.vai("2026-12-09T08:00:00Z"); // mancano 9 ore
    const sp = await s.P("POST", `/api/sessioni/${id}/sposta`, { inizio: "2026-12-15T17:00:00Z" }, chiave());
    expect(sp.status).toBe(200);
    expect(sp.body.rif_finestra).toBe("2026-12-09T17:00:00.000Z");
    expect((await saldo()).ore_totali).toBe(3); // lo spostamento non tocca il saldo
    // ora la sessione è fra 6 giorni, ma la finestra è quella originale
    const c = await s.P("POST", `/api/sessioni/${id}/cancella`, {}, chiave());
    expect(c.body).toMatchObject({ ora_restituita: false, coach_pagato: true });
    expect((await saldo()).ore_totali).toBe(3);
  });

  it("spostare con largo anticipo sposta anche la finestra", async () => {
    await compra(0);
    const r = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-09T17:00:00Z"] }, chiave());
    const id = r.body.sessioni[0];
    await s.P("POST", `/api/sessioni/${id}/sposta`, { inizio: "2026-12-15T17:00:00Z" }, chiave());
    clock.vai("2026-12-13T17:00:00Z");
    const c = await s.P("POST", `/api/sessioni/${id}/cancella`, {}, chiave());
    expect(c.body.ora_restituita).toBe(true);
  });

  it("lo spostamento è validato contro disponibilità e slot occupati", async () => {
    await compra(0);
    const r = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-09T17:00:00Z", "2026-12-09T18:00:00Z"] }, chiave());
    const [a] = r.body.sessioni;
    expect((await s.P("POST", `/api/sessioni/${a}/sposta`, { inizio: "2026-12-09T18:00:00Z" }, chiave())).body.errore.codice).toBe("slot_occupato");
    expect((await s.P("POST", `/api/sessioni/${a}/sposta`, { inizio: "2026-12-09T02:00:00Z" }, chiave())).body.errore.codice).toBe("slot_non_disponibile");
  });

  it("no-show del coach: l'ora si congela, poi torna al pilota se la contestazione è accolta", async () => {
    await compra(0);
    const r = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-09T17:00:00Z"] }, chiave());
    const id = r.body.sessioni[0];
    clock.vai("2026-12-09T17:20:00Z");
    expect((await s.P("POST", `/api/sessioni/${id}/contesta`, { no_show: true }, chiave())).body.stato).toBe("in_contestazione");
    // la conferma automatica non tocca una sessione contestata
    clock.vai("2026-12-20T00:00:00Z");
    await confermaAutomatica(db, clock.adesso(), env.regole);
    expect((await db.query("select stato from sessione where id = $1", [id])).rows[0].stato).toBe("in_contestazione");
    const admin = await auth.registra(db, { email: "admin@corda.test", password: "password-admin-1", nome: "Admin", ruolo: "pilota", lingua: "it", fuso: "Europe/Rome", accetto_termini: true });
    await db.query("update utente set ruoli = '{admin}' where id = $1", [admin.utenteId]);
    const ris = await app.inject({ method: "POST", url: `/api/admin/contestazioni/${id}`, payload: { esito: "favore_pilota" },
      headers: { authorization: `Bearer ${admin.token}`, "idempotency-key": chiave() } });
    expect(ris.statusCode).toBe(200);
    expect((await saldo()).ore_totali).toBe(4);
    expect((await s.C("GET", "/api/coach-area/compensi")).body.maturato_cents).toBe(0);
  });

  it("conferma automatica a 72 ore, con avviso prima; dopo la conferma non si contesta più", async () => {
    await compra(0);
    const r = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-09T17:00:00Z"] }, chiave());
    const id = r.body.sessioni[0];
    // fine 18:00 del 9 → scadenza 18:00 del 12; avviso dalle 18:00 dell'11
    clock.vai("2026-12-11T17:59:00Z");
    expect((await confermaAutomatica(db, clock.adesso(), env.regole) as any)).toMatchObject({ avvisi: 0, confermate: 0 });
    clock.vai("2026-12-11T18:00:00Z");
    expect((await confermaAutomatica(db, clock.adesso(), env.regole) as any)).toMatchObject({ avvisi: 1, confermate: 0 });
    expect((await confermaAutomatica(db, clock.adesso(), env.regole) as any)).toMatchObject({ avvisi: 0 }); // idempotente
    clock.vai("2026-12-12T18:00:00Z");
    expect((await confermaAutomatica(db, clock.adesso(), env.regole) as any).confermate).toBe(1);
    expect((await confermaAutomatica(db, clock.adesso(), env.regole) as any).confermate).toBe(0);
    expect((await db.query("select stato from sessione where id = $1", [id])).rows[0].stato).toBe("confermata");
    const c = await s.P("POST", `/api/sessioni/${id}/contesta`, { motivo: "troppo tardi per lamentarsi" }, chiave());
    expect(c.body.errore.codice).toBe("sessione_definitiva");
    expect((await s.C("GET", "/api/coach-area/compensi")).body.maturato_cents).toBe(5830);
  });

  it("promemoria 24 ore e 1 ora prima, una volta sola", async () => {
    await compra(0);
    await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-09T17:00:00Z"] }, chiave());
    clock.vai("2026-12-08T17:00:00Z");
    expect((await promemoria(db, clock.adesso()) as any).creati).toBe(1);
    expect((await promemoria(db, clock.adesso()) as any).creati).toBe(0);
    clock.vai("2026-12-09T16:00:00Z");
    expect((await promemoria(db, clock.adesso()) as any).creati).toBe(1);
  });
});

describe("rimborsi", () => {
  it("ricalcolo dello sconto: ore consumate al prezzo del pacchetto corrispondente", () => {
    const listino = [{ ore: 4, prezzo_cents: 26500 }, { ore: 8, prezzo_cents: 50000 }, { ore: 12, prezzo_cents: 72000 }];
    const lotto = { ore: 12, prezzo_cents: 72000 };
    expect(prezzoOreConsumate(listino, 3, lotto).cents).toBe(19875);   // sotto il più piccolo: 66,25€/h
    expect(prezzoOreConsumate(listino, 5, lotto).cents).toBe(33125);   // pacchetto da 4: 66,25€/h
    expect(prezzoOreConsumate(listino, 9, lotto).cents).toBe(56250);   // pacchetto da 8: 62,50€/h
    expect(prezzoOreConsumate(listino, 0, lotto).cents).toBe(0);
  });

  it("dopo il recesso: credito senza trattenuta, contanti meno 3%, costo di servizio trattenuto, sempre col ricalcolo", async () => {
    await compra(2); // 12 ore, 720€ (60€/h)
    const r = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id,
      inizi: ["2026-12-09T17:00:00Z", "2026-12-10T17:00:00Z", "2026-12-11T17:00:00Z"] }, chiave());
    expect(r.status).toBe(201);
    clock.vai("2026-12-30T10:00:00Z"); // oltre i 14 giorni
    const ant = await s.P("GET", `/api/pilota/rimborsi/anteprima?coach_id=${s.coach.utente.id}`);
    // 3 ore consumate rivalutate a 66,25€ = 198,75€; rimborso = 720 − 198,75 = 521,25€
    expect(ant.body.ore).toBe(9);
    expect(ant.body.credito.credito_cents).toBe(52125);
    expect(ant.body.contanti.trattenuta_cents).toBe(1564);      // 3% di 521,25 = 15,6375 → 15,64
    expect(ant.body.contanti.contanti_cents).toBe(52125 - 1564);
    expect(ant.body.contanti.righe[0].servizio_cents).toBe(2160);          // 3% di 720 € pagato all'acquisto
    expect(ant.body.contanti.righe[0].servizio_rimborsato_cents).toBe(0);  // dopo il recesso non torna
    expect(JSON.stringify(ant.body)).not.toContain("pi_");     // niente dati di pagamento verso il client
    const k = chiave();
    const rim = await s.P("POST", "/api/pilota/rimborsi", { coach_id: s.coach.utente.id, modo: "contanti" }, k);
    const rim2 = await s.P("POST", "/api/pilota/rimborsi", { coach_id: s.coach.utente.id, modo: "contanti" }, k);
    expect(rim2.body.rimborso).toBe(rim.body.rimborso);
    expect(gw.rimborsi.length).toBe(1);
    expect(gw.rimborsi[0].importoCents).toBe(50561);
    expect((await saldo()).ore_totali).toBe(0);
  });

  it("nei primi 14 giorni: recesso pieno della parte non fruita, senza trattenuta", async () => {
    await compra(2);
    await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-09T17:00:00Z", "2026-12-10T17:00:00Z", "2026-12-11T17:00:00Z"] }, chiave());
    const ant = await s.P("GET", `/api/pilota/rimborsi/anteprima?coach_id=${s.coach.utente.id}`);
    expect(ant.body.contanti.contanti_cents).toBe(54000 + 1620); // 9 × 60€ + 9/12 del costo di servizio (21,60 €)
    expect(ant.body.contanti.trattenuta_cents).toBe(0);
    expect(ant.body.contanti.righe[0].servizio_rimborsato_cents).toBe(1620);
    await s.P("POST", "/api/pilota/rimborsi", { coach_id: s.coach.utente.id, modo: "contanti" }, chiave());
    expect(gw.rimborsi.at(-1).importoCents).toBe(55620);
    // nei guadagni il costo di servizio restituito si conta una volta sola
    const q = await db.query(`select coalesce(sum((condizioni->>'servizio_rimborsato_cents')::bigint) filter (where tipo = 'rimborso_contanti' or (tipo = 'rimborso_credito' and ore < 0)),0)::int as x
      from movimento where pilota_id = $1`, [s.pilota.utente.id]);
    expect(q.rows[0].x).toBe(1620);
  });

  it("il credito si spende con qualunque coach", async () => {
    await compra(0);
    clock.vai("2026-12-30T10:00:00Z");
    await s.P("POST", "/api/pilota/rimborsi", { coach_id: s.coach.utente.id, modo: "credito" }, chiave());
    expect((await saldo()).credito_cents).toBe(26500);
    // stesso pilota, coach diverso
    const altro = await scenario(app, db);
    await db.query("update utente set ruoli = '{pilota}' where id = $1", [altro.pilota.utente.id]);
    const r = await s.P("POST", "/api/pilota/acquisti", { offerta_id: altro.offerte[0].id, usa_credito: true }, chiave());
    expect(r.body.stato).toBe("pagato"); // 265€ coperti dal credito: niente Stripe
    // pagato col credito: il costo di servizio non si paga una seconda volta
    expect((await db.query("select servizio_cents from acquisto where id = $1", [r.body.acquisto])).rows[0].servizio_cents).toBe(0);
    const w = await saldo();
    expect(w.credito_cents).toBe(0);
    expect(w.ore_totali).toBe(4);
  });
});

describe("link della sessione (Discord, Zoom, Meet)", () => {
  it("il coach salva solo link delle tre piattaforme; il pilota lo vede sulle sue sessioni", async () => {
    for (const cattivo of ["http://discord.gg/abc", "https://discord.gg.evil.com/x", "https://example.com/meet.google.com", "javascript:alert(1)", "https://user:pw@zoom.us/j/1"]) {
      const r = await s.C("PUT", "/api/coach-area/profilo", { link_sessione: cattivo });
      expect(r.status, cattivo).toBe(422);
      expect(r.body.errore.codice).toBe("link_non_valido");
    }
    for (const buono of ["https://discord.gg/abc123", "https://us05web.zoom.us/j/123?pwd=x", "https://meet.google.com/abc-defg-hij"])
      expect((await s.C("PUT", "/api/coach-area/profilo", { link_sessione: buono })).status, buono).toBe(200);
    // salvare il resto del profilo non tocca il link
    await s.C("PUT", "/api/coach-area/profilo", { bio: "Ciao" });
    expect((await s.C("GET", "/api/coach-area/profilo")).body.link_sessione).toBe("https://meet.google.com/abc-defg-hij");

    await compra(0);
    await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-09T17:00:00Z"] }, chiave());
    const sess = (await s.P("GET", "/api/pilota/sessioni")).body;
    expect(sess[0].coach_link).toBe("https://meet.google.com/abc-defg-hij");
    // il link non è nel catalogo pubblico dei coach
    expect(JSON.stringify((await s.P("GET", "/api/coach")).body)).not.toContain("meet.google.com");
    // stringa vuota = nessun link
    await s.C("PUT", "/api/coach-area/profilo", { link_sessione: "" });
    expect((await s.P("GET", "/api/pilota/sessioni")).body[0].coach_link).toBeNull();
  });
});

describe("targa del coach", () => {
  it("il coach sceglie numero e banda; i piloti li vedono nell'elenco; null torna ai predefiniti", async () => {
    expect((await s.C("PUT", "/api/coach-area/profilo", { numero: "123" })).status).toBe(400);
    expect((await s.C("PUT", "/api/coach-area/profilo", { banda: "rosso" })).status).toBe(400);
    expect((await s.C("PUT", "/api/coach-area/profilo", { numero: "7", banda: "#EF5A52" })).status).toBe(200);
    // salvare il resto del profilo non tocca la targa
    await s.C("PUT", "/api/coach-area/profilo", { bio: "Ciao" });
    const p = (await s.C("GET", "/api/coach-area/profilo")).body;
    expect([p.numero, p.banda]).toEqual(["7", "#EF5A52"]);
    const c = (await s.P("GET", `/api/coach/${s.coach.utente.id}`)).body;
    expect([c.numero, c.banda]).toEqual(["7", "#EF5A52"]);
    await s.C("PUT", "/api/coach-area/profilo", { numero: null, banda: null });
    const q = (await s.C("GET", "/api/coach-area/profilo")).body;
    expect([q.numero, q.banda]).toEqual([null, null]);
  });
});

describe("commissione a scaglioni", () => {
  it("si legge dalla configurazione: 15% fino a 10 ore, 12% fino a 40, poi 8%", () => {
    const r = regoleDa(leggiConfig({ DATABASE_URL: "postgres://x", COMMISSIONE_SCAGLIONI: "0:1500,10:1200,40:800" } as any));
    expect([0, 9, 10, 39, 40, 200].map((n) => bpCommissione(r, n))).toEqual([1500, 1500, 1200, 1200, 800, 800]);
    expect(r.commissioneBp).toBe(1500);
    expect(() => leggiConfig({ DATABASE_URL: "postgres://x", COMMISSIONE_SCAGLIONI: "5:1500" } as any)).toThrow();
    expect(() => leggiConfig({ DATABASE_URL: "postgres://x", COMMISSIONE_SCAGLIONI: "0:1500,10:x" } as any)).toThrow();
    // senza scaglioni: commissione fissa
    expect(bpCommissione(regoleDa(leggiConfig({ DATABASE_URL: "postgres://x", COMMISSIONE_BP: "1500" } as any)), 99)).toBe(1500);
  });

  it("ogni ora maturata con lo stesso pilota usa lo scaglione giusto", async () => {
    // scaglioni stretti per provarli con poche ore: 15% la 1ª, 12% la 2ª, 8% dalla 3ª
    env.regole.commissioneScaglioni = [{ daOre: 0, bp: 1500 }, { daOre: 1, bp: 1200 }, { daOre: 2, bp: 800 }];
    env.regole.commissioneBp = 1500;
    const email = (await db.query("select email from utente where id = $1", [s.pilota.utente.id])).rows[0].email;
    await auth.concediAdmin(db, email);
    const g0 = (await s.P("GET", "/api/admin/guadagni")).body;
    await compra(0); // 4 ore a 265 € = 66,25 € l'ora
    const r = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id,
      inizi: ["2026-12-09T17:00:00Z", "2026-12-09T18:00:00Z", "2026-12-09T19:00:00Z"] }, chiave());
    clock.vai("2026-12-09T21:00:00Z");
    for (const id of r.body.sessioni) await s.P("POST", `/api/sessioni/${id}/conferma`, {}, chiave());
    const mat = (await db.query(`select importo_cents, condizioni from movimento where tipo = 'maturazione_compenso'
      and pilota_id = $1 order by id`, [s.pilota.utente.id])).rows;
    expect(mat.map((x) => x.condizioni.commissione_bp)).toEqual([1500, 1200, 800]);
    expect(mat.map((x) => x.condizioni.commissione_cents)).toEqual([994, 795, 530]);
    expect(mat.map((x) => Number(x.importo_cents))).toEqual([6625 - 994, 6625 - 795, 6625 - 530]);
    // il coach vede la commissione attuale con quell'allievo
    const al = (await s.C("GET", "/api/coach-area/allievi")).body.find((x: any) => x.id === s.pilota.utente.id);
    expect(al.ore_svolte).toBe(3);
    expect(al.commissione_bp).toBe(800);
    // l'ora rimasta, quando verrà svolta, sarà all'8%
    const g = (await s.P("GET", "/api/admin/guadagni")).body;
    expect(g.in_attesa.commissione_prevista - g0.in_attesa.commissione_prevista).toBe(530);
    expect(g.totale.commissioni - g0.totale.commissioni).toBe(994 + 795 + 530);
    expect((await s.P("GET", "/api/regole")).body.commissione_scaglioni).toEqual([{ da_ore: 0, bp: 1500 }, { da_ore: 1, bp: 1200 }, { da_ore: 2, bp: 800 }]);
  });
});

describe("guadagni di CORDA (admin)", () => {
  it("commissioni sulle sessioni svolte, costi Stripe, ore ancora da svolgere", async () => {
    expect((await s.P("GET", "/api/admin/guadagni")).status).toBe(403);
    const email = (await db.query("select email from utente where id = $1", [s.pilota.utente.id])).rows[0].email;
    await auth.concediAdmin(db, email);
    // il database di prova è condiviso con gli altri test: si confrontano le differenze
    const g0 = (await s.P("GET", "/api/admin/guadagni")).body;

    const acquisto = await compra(0); // 4 ore a 265 €
    const r = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-09T17:00:00Z"] }, chiave());
    clock.vai("2026-12-09T19:00:00Z");
    await s.P("POST", `/api/sessioni/${r.body.sessioni[0]}/conferma`, {}, chiave());

    // senza costo reale da Stripe: stima 1,5% + 0,25 € su 272,95 € = 434 cent
    let g = (await s.P("GET", "/api/admin/guadagni")).body;
    const d = (k: string, x = g) => x.totale[k] - g0.totale[k];
    expect(d("incassato")).toBe(27295);
    expect(d("commissioni")).toBe(795);          // 12% di 66,25 €
    expect(d("servizio")).toBe(795);             // 3% di 265 €, pagato dal pilota
    expect(d("costi_stripe")).toBe(434);
    expect(d("netto")).toBe(795 + 795 - 434);
    expect(g.costi_stimati - g0.costi_stimati).toBe(1);
    expect(g.in_attesa.valore - g0.in_attesa.valore).toBe(19875);   // 3 ore su 4
    expect(g.in_attesa.ore - g0.in_attesa.ore).toBe(3);

    // con il costo reale letto da Stripe, salvato una volta sola
    const pi = `pi_${acquisto.slice(0, 8)}`;
    let letture = 0;
    gw.costoPagamento = async (x) => { if (x !== pi) return null; letture++; return 400; };
    g = (await s.P("GET", "/api/admin/guadagni")).body;
    expect(d("costi_stripe", g)).toBe(400);
    expect(d("netto", g)).toBe(795 + 795 - 400);
    expect(g.costi_stimati - g0.costi_stimati).toBe(0);
    await s.P("GET", "/api/admin/guadagni");
    expect(letture).toBe(1);
  });
});

describe("liquidazione e registro", () => {
  it("trasferimento al coach solo a verifica completa, una volta sola", async () => {
    await compra(0);
    const r = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-09T17:00:00Z"] }, chiave());
    clock.vai("2026-12-09T19:00:00Z");
    await s.P("POST", `/api/sessioni/${r.body.sessioni[0]}/conferma`, {}, chiave());
    let rep: any = await liquidazione(db, gw, clock.adesso(), env.regole);
    expect(rep.bloccati[0].motivo).toContain("verifica");
    await s.C("POST", "/api/coach-area/stripe/onboarding");
    await s.C("POST", "/api/coach-area/stripe/aggiorna");
    rep = await liquidazione(db, gw, clock.adesso(), env.regole);
    expect(rep.trasferiti.length).toBe(1);
    rep = await liquidazione(db, gw, clock.adesso(), env.regole);
    expect(rep.trasferiti.length).toBe(0);
    expect(gw.trasferimenti.length).toBe(1);
    expect(gw.trasferimenti[0].importoCents).toBe(5830);
    const e = (await s.C("GET", "/api/coach-area/compensi")).body;
    expect(e).toMatchObject({ maturato_cents: 5830, trasferito_cents: 5830, da_trasferire_cents: 0 });
  });

  it("errore di rete durante il trasferimento: si ripete con la stessa chiave, mai due volte", async () => {
    await compra(0);
    const r = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-09T17:00:00Z"] }, chiave());
    clock.vai("2026-12-09T19:00:00Z");
    await s.P("POST", `/api/sessioni/${r.body.sessioni[0]}/conferma`, {}, chiave());
    await s.C("POST", "/api/coach-area/stripe/onboarding");
    await s.C("POST", "/api/coach-area/stripe/aggiorna");
    // Stripe esegue il trasferimento ma la risposta si perde per strada
    const vero = gw.creaTrasferimento.bind(gw);
    gw.creaTrasferimento = async (p: any) => { await vero(p); throw new Error("ECONNRESET"); };
    let rep: any = await liquidazione(db, gw, clock.adesso(), env.regole);
    expect(rep.falliti.length).toBe(1);
    gw.creaTrasferimento = vero;
    rep = await liquidazione(db, gw, clock.adesso(), env.regole);
    expect(gw.trasferimenti.length).toBe(1);
    expect((await s.C("GET", "/api/coach-area/compensi")).body.da_trasferire_cents).toBe(0);
  });

  it("il registro è in sola aggiunta e ogni riga ha la fotografia delle condizioni", async () => {
    await compra(0);
    await expect(db.query("update movimento set ore = 99")).rejects.toThrow(/sola aggiunta/);
    await expect(db.query("delete from movimento")).rejects.toThrow(/sola aggiunta/);
    const m = (await db.query("select condizioni from movimento where tipo = 'acquisto' and pilota_id = $1", [s.pilota.utente.id])).rows[0];
    expect(m.condizioni.listino.length).toBe(3);
    await expect(db.query("update offerta set prezzo_cents = 1")).rejects.toThrow(/storicizzata/);
  });

  it("la maturazione salva l'aliquota applicata", async () => {
    await compra(0);
    const r = await s.P("POST", "/api/pilota/sessioni", { coach_id: s.coach.utente.id, inizi: ["2026-12-09T17:00:00Z"] }, chiave());
    clock.vai("2026-12-09T19:00:00Z");
    await inTx(db, async () => {});
    await s.P("POST", `/api/sessioni/${r.body.sessioni[0]}/conferma`, {}, chiave());
    const m = (await db.query("select condizioni from movimento where tipo = 'maturazione_compenso' and coach_id = $1", [s.coach.utente.id])).rows[0];
    expect(m.condizioni).toMatchObject({ commissione_bp: 1200, valore_ora_cents: 6625, commissione_cents: 795 });
  });
});
