/* Server di sviluppo SENZA Stripe: per provare il front-end collegato in
   locale. Il pagamento passa da una pagina finta che invia al server un
   webhook firmato, esattamente come farebbe Stripe: le ore arrivano solo da lì.
   Mai in produzione: non parte con NODE_ENV=production.

   DATABASE_URL=postgres://corda:corda@localhost:5432/corda_dev \
   APP_URL=http://localhost:5173 CORS_ORIGINS=http://localhost:5173 \
   npx tsx scripts/dev-finto.ts [--semina]                                  */
import { createHmac, randomUUID } from "node:crypto";
import { leggiConfig, regoleDa } from "../src/config.js";
import { creaDb } from "../src/db.js";
import { migra } from "../src/migrate.js";
import { creaApp } from "../src/http/app.js";
import type { Gateway } from "../src/stripe/gateway.js";
import { concediAdmin } from "../src/auth/auth.js";
import { ArchivioFinto } from "../src/archivio/archivio.js";
import { testoAutomatico, type Scrittore } from "../src/coach/ai.js";
import type { StatoAbbonamento } from "../src/stripe/gateway.js";

if (process.env.NODE_ENV === "production") throw new Error("dev-finto non va mai usato in produzione");
const SEGRETO = "whsec_solo_sviluppo_locale";
const cfg = leggiConfig({ ...process.env, STRIPE_SECRET_KEY: "", STRIPE_WEBHOOK_SECRET: SEGRETO });
await migra(cfg.DATABASE_URL);
const db = creaDb(cfg.DATABASE_URL);
const base = `http://localhost:${cfg.PORT}`;
const checkout = new Map<string, { importo: number; valuta: string; ok: string; no: string }>();

const gw: Gateway = {
  async creaCheckout(p) {
    checkout.set(p.acquistoId, { importo: p.importoCents + (p.servizioCents ?? 0), valuta: p.valuta, ok: p.successUrl, no: p.cancelUrl });
    return { id: `cs_finto_${p.acquistoId}`, url: `${base}/__checkout/${p.acquistoId}` };
  },
  async creaRimborso() { return { id: `re_finto_${randomUUID().slice(0, 8)}` }; },
  async creaTrasferimento() { return { id: `tr_finto_${randomUUID().slice(0, 8)}` }; },
  async saldoDisponibile() { return 100_000_000; },
  async creaAccountCoach(p) { return { id: `acct_finto_${p.coachId.slice(0, 8)}` }; },
  async linkOnboarding(p) { return { url: `${base}/__onboarding?ritorno=${encodeURIComponent(p.returnUrl)}` }; },
  async statoAccount() { return { verifica: "completa" as const, trasferimentiAttivi: true, requisitiInSospeso: 0 }; },
  async sessioneOnboarding(id) { return { clientSecret: `accs_secret_finto_${id}` }; },
  // abbonamento alla telemetria finto: si attiva con /__abbonamento/:utente/paga
  async creaCheckoutAbbonamento(p) {
    abbCheckout.set(p.utenteId, { ok: p.successUrl, no: p.cancelUrl, prezzo: p.prezzoCents });
    return { id: `cs_abb_${p.utenteId.slice(0, 8)}`, url: `${base}/__abbonamento/${p.utenteId}` };
  },
  async leggiAbbonamento(id) { return { ...abb.get(id)! }; },
  async cambiaAbbonamento(id, azione) {
    const x = abb.get(id)!;
    if (azione === "chiudi") x.stato = "canceled"; else x.disdetto = azione === "disdici";
    return { ...x };
  },
  async pagamentiAbbonamento(id) { const x = abb.get(id); return x ? [{ invoiceId: `in_${id}`, importoCents: x.prezzo, pagatoIl: x.iniziato!, paymentIntent: `pi_${id}` }] : []; },
} as Gateway;
const abbCheckout = new Map<string, { ok: string; no: string; prezzo: number }>();
const abb = new Map<string, StatoAbbonamento & { prezzo: number }>();

// email: in sviluppo non si spediscono, si scrivono nel log (link compresi)
const posta: Array<{ a: string; oggetto: string; testo: string }> = [];
const invia = async (e: { a: string; oggetto: string; testo: string }) => { posta.push(e); console.log(`\n📧 a ${e.a}: ${e.oggetto}\n${e.testo}\n`); };
// archivio file in memoria: il browser fa PUT e GET su /__archivio come farebbe con R2
const archivio = new ArchivioFinto(base);
// Coach AI finto (DEV_AI_FINTO=1): frasi fisse, nessuna chiamata ad Anthropic
const scrittore: Scrittore | undefined = process.env.DEV_AI_FINTO === "1" ? {
  modello: "claude-opus-5-5",
  async debrief(m, l) { return { dati: testoAutomatico(m, l), uso: { modello: "claude-opus-5-5", input: 0, output: 0, cache_scritti: 0, cache_letti: 0 } }; },
  async risposta(m) {
    const c = m.curve.find((x) => x.et === m.principali[0]);
    return { testo: c ? `La curva dove perdi di più è la C${c.et}${c.nome ? ` (${c.nome})` : ""}: ${String(c.perdita).replace(".", ",")} s. Lavora lì per prima.` : "Sei vicino al riferimento in tutte le curve.",
      uso: { modello: "claude-opus-5-5", input: 0, output: 0, cache_scritti: 0, cache_letti: 0 } };
  },
} : undefined;
const app = await creaApp({ db, gw, cfg, regole: regoleDa(cfg), invia, archivio, scrittore });
app.get("/__posta", async () => posta);
await app.register(async (sub) => {
  sub.addContentTypeParser("*", { parseAs: "buffer", bodyLimit: 600 * 1024 * 1024 }, (_r, body, done) => done(null, body));
  sub.put("/__archivio/:chiave", async (req, rep) => {
    archivio.oggetti.set((req.params as any).chiave, { tipo: String(req.headers["content-type"] ?? ""), dati: req.body as Buffer });
    return rep.status(200).send();
  });
  sub.get("/__archivio/:chiave", async (req, rep) => {
    const o = archivio.oggetti.get((req.params as any).chiave);
    if (!o) return rep.status(404).send();
    return rep.type(o.tipo || "application/octet-stream").send(o.dati);
  });
});

const firma = (corpo: string) => {
  const t = Math.floor(Date.now() / 1000);
  return `t=${t},v1=${createHmac("sha256", SEGRETO).update(`${t}.${corpo}`).digest("hex")}`;
};
const evento = async (tipo: string, acquistoId: string) => {
  const c = checkout.get(acquistoId)!;
  const corpo = JSON.stringify({ id: `evt_${randomUUID()}`, object: "event", type: tipo, api_version: "2026-11-18", created: Math.floor(Date.now() / 1000),
    data: { object: { id: `cs_finto_${acquistoId}`, object: "checkout.session", metadata: { acquisto_id: acquistoId }, payment_status: "paid",
      payment_intent: `pi_finto_${acquistoId.slice(0, 8)}`, amount_total: c.importo, currency: c.valuta.toLowerCase() } } });
  return app.inject({ method: "POST", url: "/api/webhooks/stripe", payload: corpo, headers: { "content-type": "application/json", "stripe-signature": firma(corpo) } });
};

app.get("/__checkout/:id", async (req, rep) => {
  const id = (req.params as any).id; const c = checkout.get(id);
  if (!c) return rep.status(404).send("checkout sconosciuto");
  rep.type("text/html").send(`<!doctype html><meta charset=utf-8><title>Checkout finto</title>
<body style="font:16px system-ui;max-width:420px;margin:60px auto"><h1>Checkout finto (sviluppo)</h1>
<p>Totale: <b>${(c.importo / 100).toFixed(2)} ${c.valuta}</b></p>
<p><a id=paga href="/__checkout/${id}/paga">Paga</a> · <a id=annulla href="/__checkout/${id}/annulla">Annulla</a></p>`);
});
app.get("/__checkout/:id/paga", async (req, rep) => {
  const id = (req.params as any).id; const c = checkout.get(id);
  if (!c) return rep.status(404).send("checkout sconosciuto");
  const r = await evento("checkout.session.completed", id);
  if (r.statusCode !== 200) return rep.status(500).send(r.body);
  return rep.redirect(c.ok);
});
app.get("/__checkout/:id/annulla", async (req, rep) => {
  const id = (req.params as any).id; const c = checkout.get(id);
  if (!c) return rep.status(404).send("checkout sconosciuto");
  await evento("checkout.session.expired", id);
  return rep.redirect(c.no);
});
app.get("/__abbonamento/:utente", async (req, rep) => {
  const u = (req.params as any).utente, c = abbCheckout.get(u);
  if (!c) return rep.status(404).send("checkout sconosciuto");
  rep.type("text/html").send(`<!doctype html><meta charset=utf-8><title>Checkout finto</title>
<body style="font:16px system-ui;max-width:420px;margin:60px auto"><h1>Abbonamento finto (sviluppo)</h1>
<p>Ogni mese: <b>${(c.prezzo / 100).toFixed(2)} EUR</b></p>
<p><a id=paga href="/__abbonamento/${u}/paga">Paga</a> · <a id=annulla href="${c.no}">Annulla</a></p>`);
});
app.get("/__abbonamento/:utente/paga", async (req, rep) => {
  const u = (req.params as any).utente, c = abbCheckout.get(u);
  if (!c) return rep.status(404).send("checkout sconosciuto");
  const id = `sub_finto_${u.slice(0, 8)}`, ora = new Date();
  abb.set(id, { id, customer: `cus_finto_${u.slice(0, 8)}`, utenteId: u, stato: "active", disdetto: false,
    finePeriodo: new Date(ora.getTime() + 30 * 86_400_000), iniziato: ora, prezzo: c.prezzo });
  const corpo = JSON.stringify({ id: `evt_${randomUUID()}`, object: "event", type: "checkout.session.completed", api_version: "2026-11-18", created: Math.floor(Date.now() / 1000),
    data: { object: { id: `cs_abb_${u.slice(0, 8)}`, object: "checkout.session", mode: "subscription", metadata: { tipo: "abbonamento_tele", utente_id: u },
      payment_status: "paid", subscription: id, customer: `cus_finto_${u.slice(0, 8)}`, amount_total: c.prezzo, currency: "eur" } } });
  const r = await app.inject({ method: "POST", url: "/api/webhooks/stripe", payload: corpo, headers: { "content-type": "application/json", "stripe-signature": firma(corpo) } });
  if (r.statusCode !== 200) return rep.status(500).send(r.body);
  return rep.redirect(c.ok);
});
app.get("/__onboarding", async (req, rep) => rep.redirect(String((req.query as any).ritorno || "/")));

if (process.argv.includes("--semina")) {
  const reg = async (body: any) => {
    const r = await app.inject({ method: "POST", url: "/api/auth/registrazione", payload: { accetto_termini: true, ...body } });
    if (r.statusCode !== 201) { if (r.statusCode === 409) return null; throw new Error(r.body); }
    return r.json() as { token: string; utente: { id: string } };
  };
  const coach = await reg({ email: "coach@corda.local", password: "password-coach-1", nome: "Marco Bertolini", ruolo: "coach", nazionalita: "IT", lingue: ["it", "en"], irating: 3150,
    fiscale: { nome_fiscale: "Marco Bertolini", codice_fiscale: "BRTMRC80A01H501Z", indirizzo: { via: "Via Roma 1", citta: "Roma", cap: "00100" }, paese: "IT" } });
  if (coach) {
    await db.query("update profilo_coach set candidatura = 'approvata', bio = $2, vetture = $3, lingue = $4, fascia_dichiarata = 'b3' where utente_id = $1",
      [coach.utente.id, "Ex pilota GT, lavoro su staccate e gestione gomme.", ["Porsche 911 GT3 R", "BMW M4 GT3"], ["it", "en"]]);
    const C = (method: string, url: string, payload?: any) => app.inject({ method: method as any, url, payload, headers: { authorization: `Bearer ${coach.token}` } });
    for (const [nome, ore, prezzo] of [["Pacchetto prova", 4, 17000], ["Pacchetto stagione", 8, 32000], ["Percorso completo", 12, 45600]] as const)
      await C("POST", "/api/coach-area/offerte", { nome, ore, prezzo_cents: prezzo });
    await C("PUT", "/api/coach-area/disponibilita/regole", { regole: [1, 2, 3, 4, 5, 6, 7].map((g) => ({ giorno: g, dalle: 18, alle: 23 })) });
  }
  await reg({ email: "pilota@corda.local", password: "password-pilota-1", nome: "Luca Rossi", ruolo: "pilota" });
  await reg({ email: "admin@corda.local", password: "password-admin-1", nome: "Admin CORDA", ruolo: "pilota" });
  await concediAdmin(db, "admin@corda.local");
  console.log("semina: coach@corda.local / password-coach-1 · pilota@corda.local / password-pilota-1 · admin@corda.local / password-admin-1");
}

await app.listen({ port: cfg.PORT, host: "127.0.0.1" });
console.log(`CORDA (sviluppo, Stripe finto) su ${base}`);
