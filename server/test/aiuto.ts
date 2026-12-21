import type { Scrittore } from "../src/coach/ai.js";
/* Ambiente di prova: database corda_test ricreato da zero, Stripe finto,
   orologio controllabile. */
import pg from "pg";
import { randomUUID } from "node:crypto";
import { leggiConfig, regoleDa, type Regole } from "../src/config.js";
import { creaDb, type Db } from "../src/db.js";
import { migra } from "../src/migrate.js";
import { creaApp } from "../src/http/app.js";
import type { Gateway, PagamentoAbbonamento, StatoAbbonamento } from "../src/stripe/gateway.js";
import type { Archivio } from "../src/archivio/archivio.js";

export const URL_TEST = process.env.TEST_DATABASE_URL ?? "postgres://corda:corda@localhost:5432/corda_test";
export const SEGRETO_WH = "whsec_test_segreto_finto";

export async function databasePulito(): Promise<Db> {
  const c = new pg.Client({ connectionString: URL_TEST });
  await c.connect();
  await c.query("drop schema public cascade; create schema public;");
  await c.end();
  await migra(URL_TEST, () => {});
  return creaDb(URL_TEST);
}

export class StripeFinto implements Gateway {
  checkout: any[] = []; rimborsi: any[] = []; trasferimenti: any[] = []; saldo = 10_000_000;
  chiaviTrasferimento = new Map<string, string>();
  async creaCheckout(p: any) { this.checkout.push(p); return { id: `cs_test_${p.acquistoId}`, url: `https://checkout.stripe.test/${p.acquistoId}` }; }
  async creaRimborso(p: any) { this.rimborsi.push(p); return { id: `re_${randomUUID().slice(0, 12)}` }; }
  async creaTrasferimento(p: any) {
    // come Stripe: stessa chiave di idempotenza, stesso trasferimento
    const gia = this.chiaviTrasferimento.get(p.chiave);
    if (gia) return { id: gia };
    this.trasferimenti.push(p); const id = `tr_${randomUUID().slice(0, 12)}`; this.chiaviTrasferimento.set(p.chiave, id); return { id };
  }
  async saldoDisponibile() { return this.saldo; }
  async creaAccountCoach(p: any) { return { id: `acct_test_${p.coachId.slice(0, 8)}` }; }
  async linkOnboarding() { return { url: "https://connect.stripe.test/onboarding" }; }
  async sessioneOnboarding(id: string) { return { clientSecret: `accs_secret_${id}` }; }
  costoPagamento?: (pi: string) => Promise<number | null>;
  async statoAccount() { return { verifica: "completa" as const, trasferimentiAttivi: true, requisitiInSospeso: 0 }; }

  // abbonamenti: stato in memoria, come lo terrebbe Stripe
  checkoutAbbonamento: any[] = [];
  abbonamenti = new Map<string, StatoAbbonamento>();
  pagamenti = new Map<string, PagamentoAbbonamento[]>();
  async creaCheckoutAbbonamento(p: any) {
    this.checkoutAbbonamento.push(p);
    return { id: `cs_abb_${this.checkoutAbbonamento.length}`, url: `https://checkout.stripe.test/abb/${this.checkoutAbbonamento.length}` };
  }
  /* simula un abbonamento pagato su Stripe */
  attivaFinto(id: string, utenteId: string, inizio: Date, prezzo = 690) {
    const fine = new Date(inizio.getTime() + 30 * 86_400_000);
    this.abbonamenti.set(id, { id, customer: `cus_${utenteId.slice(0, 6)}`, utenteId, stato: "active", disdetto: false, finePeriodo: fine, iniziato: inizio });
    this.pagamenti.set(id, [{ invoiceId: `in_${id}_1`, importoCents: prezzo, pagatoIl: inizio, paymentIntent: `pi_${id}_1` }]);
  }
  async leggiAbbonamento(id: string) { const s = this.abbonamenti.get(id); if (!s) throw new Error("abbonamento sconosciuto"); return { ...s }; }
  async cambiaAbbonamento(id: string, azione: "disdici" | "riattiva" | "chiudi") {
    const s = this.abbonamenti.get(id)!;
    if (azione === "chiudi") { s.stato = "canceled"; s.disdetto = false; } else s.disdetto = azione === "disdici";
    return { ...s };
  }
  async pagamentiAbbonamento(id: string) { return this.pagamenti.get(id) ?? []; }
}

export function orologio(iso: string) {
  let t = new Date(iso).getTime();
  return { adesso: () => new Date(t), vai: (iso2: string) => { t = new Date(iso2).getTime(); }, avanti: (ore: number) => { t += ore * 3_600_000; } };
}

export function ambiente(db: Db, gw: Gateway, adesso: () => Date, archivio: Archivio | null = null, extra: Record<string, string> = {}, scrittore?: Scrittore | null) {
  const cfg = leggiConfig({ DATABASE_URL: URL_TEST, STRIPE_WEBHOOK_SECRET: SEGRETO_WH, APP_URL: "https://corda.test", ...extra } as any);
  const regole: Regole = regoleDa(cfg);
  return { cfg, regole, app: creaApp({ db, gw, cfg, regole, adesso, archivio, scrittore }) };
}

export const chiave = () => `k-${randomUUID()}`;

/* Crea pilota, coach approvato con offerte e disponibilità. */
export async function scenario(app: Awaited<ReturnType<typeof creaApp>>, db: Db) {
  const reg = async (body: any) => {
    const r = await app.inject({ method: "POST", url: "/api/auth/registrazione", payload: { accetto_termini: true, ...body } });
    if (r.statusCode !== 201) throw new Error(r.body);
    return r.json() as { token: string; utente: { id: string } };
  };
  const n = randomUUID().slice(0, 8);
  const pilota = await reg({ email: `pilota-${n}@corda.test`, password: "password-lunga-1", nome: "Luca Pilota", ruolo: "pilota" });
  const coach = await reg({ email: `coach-${n}@corda.test`, password: "password-lunga-2", nome: "Marco Coach", ruolo: "coach", nazionalita: "IT", lingue: ["it", "en"], irating: 3150,
    fiscale: { nome_fiscale: "Marco Coach", codice_fiscale: "CCHMRC80A01H501Z", indirizzo: { via: "Via Roma 1", citta: "Roma", cap: "00100" }, paese: "IT" } });
  await db.query("update profilo_coach set candidatura = 'approvata', bio = 'Coach di GT3 e prototipi, lavoro su frenata e costanza.' where utente_id = $1", [coach.utente.id]);
  const call = (token: string) => async (method: string, url: string, payload?: any, k?: string) => {
    const r = await app.inject({ method: method as any, url, payload, headers: { authorization: `Bearer ${token}`, ...(k ? { "idempotency-key": k } : {}) } });
    return { status: r.statusCode, body: r.body ? (() => { try { return r.json(); } catch { return r.body; } })() : null };
  };
  const P = call(pilota.token), C = call(coach.token);
  // listino: 4h = 265€, 8h = 500€, 12h = 720€
  const offerte: any[] = [];
  for (const [nome, ore, prezzo] of [["Prova", 4, 26500], ["Stagione", 8, 50000], ["Completo", 12, 72000]] as const) {
    const r = await C("POST", "/api/coach-area/offerte", { nome, ore, prezzo_cents: prezzo });
    offerte.push(r.body);
  }
  // disponibile ogni giorno 8–23 (Europe/Rome)
  await C("PUT", "/api/coach-area/disponibilita/regole", { regole: [1, 2, 3, 4, 5, 6, 7].map((g) => ({ giorno: g, dalle: 8, alle: 23 })) });
  return { pilota, coach, P, C, offerte };
}
