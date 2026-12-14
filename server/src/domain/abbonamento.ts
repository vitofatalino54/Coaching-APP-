/* Abbonamento del pilota alla telemetria. Il prezzo lo decide il server
   (TELEMETRIA_PREZZO_CENTS): il client chiede solo di abbonarsi.
   Stripe è la fonte di verità: lo stato si ricopia da webhook e, per
   sicurezza, da un lavoro giornaliero che riallinea tutto da solo.
   - Disdetta: resta attivo fino a fine periodo, poi si chiude da solo.
   - Recesso (primi RECESSO_GIORNI dal primo abbonamento): chiusura subito
     e rimborso pieno di quanto pagato, in automatico. */
import type { Db, Q } from "../db.js";
import { inTx } from "../db.js";
import { err } from "../errori.js";
import type { Gateway, PagamentoAbbonamento, StatoAbbonamento } from "../stripe/gateway.js";

/* stati di Stripe che danno accesso; past_due = pagamento in ritardo, Stripe
   sta riprovando: si lascia entrare finché non chiude lui l'abbonamento */
export const STATI_ATTIVI = ["active", "trialing", "past_due"];

export type Abbonamento = {
  stato: string; disdetto: boolean; fine_periodo: Date | null; iniziato_il: Date | null;
  stripe_subscription: string | null; stripe_customer: string | null;
};

export async function leggiAbbonamentoDb(q: Q, utenteId: string): Promise<(Abbonamento & { stripe_checkout_url: string | null; checkout_il: Date | null }) | null> {
  const r = await q.query("select * from tele_abbonamento where utente_id = $1", [utenteId]);
  return r.rows[0] ?? null;
}

export const attivo = (a: Pick<Abbonamento, "stato"> | null) => !!a && STATI_ATTIVI.includes(a.stato);

/* il recesso si può chiedere nei primi N giorni dal primo abbonamento */
export function recessoPossibile(a: Abbonamento | null, ora: Date, giorni: number) {
  return !!a && attivo(a) && !!a.iniziato_il && ora.getTime() - new Date(a.iniziato_il).getTime() < giorni * 86_400_000;
}

/* Ricopia lo stato di Stripe. Una riga per utente: se Stripe parla di un
   abbonamento diverso da quello salvato e quello salvato è ancora attivo,
   non si sovrascrive (si avvisa nei log). */
export async function salvaStato(q: Q, utenteId: string, s: StatoAbbonamento, ora: Date) {
  const r = await q.query("select stripe_subscription, stato from tele_abbonamento where utente_id = $1", [utenteId]);
  const prima = r.rows[0];
  if (prima?.stripe_subscription && prima.stripe_subscription !== s.id && STATI_ATTIVI.includes(prima.stato) && s.stato !== "canceled") {
    if (STATI_ATTIVI.includes(s.stato)) console.warn(`abbonamento doppio per l'utente ${utenteId}: ${prima.stripe_subscription} e ${s.id}`);
    return "ignorato";
  }
  if (prima?.stripe_subscription && prima.stripe_subscription !== s.id && s.stato === "canceled") return "ignorato";
  await q.query(
    `insert into tele_abbonamento (utente_id, stripe_customer, stripe_subscription, stato, disdetto, fine_periodo, iniziato_il, aggiornato_il)
     values ($1,$2,$3,$4,$5,$6,$7,$8)
     on conflict (utente_id) do update set stripe_customer = coalesce(excluded.stripe_customer, tele_abbonamento.stripe_customer),
       stripe_subscription = excluded.stripe_subscription, stato = excluded.stato, disdetto = excluded.disdetto,
       fine_periodo = coalesce(excluded.fine_periodo, tele_abbonamento.fine_periodo),
       -- l'inizio del primo abbonamento resta quello: il recesso vale una volta sola
       iniziato_il = coalesce(tele_abbonamento.iniziato_il, excluded.iniziato_il),
       aggiornato_il = excluded.aggiornato_il`,
    [utenteId, s.customer, s.id, s.stato, s.disdetto, s.finePeriodo, s.iniziato ?? ora, ora]);
  return "salvato";
}

export async function salvaPagamenti(q: Q, utenteId: string, p: PagamentoAbbonamento[]) {
  for (const x of p)
    await q.query(
      `insert into tele_pagamento (invoice_id, utente_id, importo_cents, pagato_il) values ($1,$2,$3,$4) on conflict (invoice_id) do nothing`,
      [x.invoiceId, utenteId, x.importoCents, x.pagatoIl]);
}

/* Avvio: pagina di pagamento di Stripe. Una pagina aperta da meno di 30
   minuti si riusa, così due clic non creano due abbonamenti. */
export async function avviaAbbonamento(db: Db, gw: Gateway, p: { utenteId: string; email: string; prezzoCents: number; appUrl: string; ora: Date }) {
  const a = await leggiAbbonamentoDb(db, p.utenteId);
  if (attivo(a)) throw err.regola("abbonamento_attivo", "Il tuo abbonamento alla telemetria è già attivo.", "Lo trovi nella pagina Telemetria.");
  if (a?.stripe_checkout_url && a.checkout_il && p.ora.getTime() - new Date(a.checkout_il).getTime() < 25 * 60_000)
    return { checkout_url: a.stripe_checkout_url };
  let cs;
  try {
    cs = await gw.creaCheckoutAbbonamento({ utenteId: p.utenteId, email: p.email, prezzoCents: p.prezzoCents, customerId: a?.stripe_customer ?? null,
      successUrl: `${p.appUrl}/?abbonamento=ok`, cancelUrl: `${p.appUrl}/?abbonamento=annullato` });
  } catch {
    throw err.servizio("Non siamo riusciti ad aprire la pagina di pagamento. Nessun addebito è stato fatto: riprova tra qualche minuto.");
  }
  await db.query(
    `insert into tele_abbonamento (utente_id, stripe_checkout_id, stripe_checkout_url, checkout_il) values ($1,$2,$3,$4)
     on conflict (utente_id) do update set stripe_checkout_id = $2, stripe_checkout_url = $3, checkout_il = $4`,
    [p.utenteId, cs.id, cs.url, p.ora]);
  return { checkout_url: cs.url };
}

/* Allinea un utente con Stripe: stato e pagamenti. */
export async function allinea(db: Db, gw: Gateway, utenteId: string, ora: Date) {
  const a = await leggiAbbonamentoDb(db, utenteId);
  if (!a?.stripe_subscription) return null;
  const [s, pag] = await Promise.all([gw.leggiAbbonamento(a.stripe_subscription), gw.pagamentiAbbonamento(a.stripe_subscription)]);
  await inTx(db, async (tx) => { await salvaStato(tx, utenteId, s, ora); await salvaPagamenti(tx, utenteId, pag); });
  return leggiAbbonamentoDb(db, utenteId);
}

export async function cambia(db: Db, gw: Gateway, p: { utenteId: string; azione: "disdici" | "riattiva"; ora: Date }) {
  const a = await leggiAbbonamentoDb(db, p.utenteId);
  if (!a?.stripe_subscription || !attivo(a))
    throw err.regola("nessun_abbonamento", "Non hai un abbonamento attivo alla telemetria.", "Puoi abbonarti dalla pagina Telemetria.");
  const s = await gw.cambiaAbbonamento(a.stripe_subscription, p.azione);
  await salvaStato(db, p.utenteId, s, p.ora);
  return leggiAbbonamentoDb(db, p.utenteId);
}

/* Recesso: chiude subito e rimborsa tutto quello che è stato pagato. */
export async function recedi(db: Db, gw: Gateway, p: { utenteId: string; ora: Date; giorni: number }) {
  const a = await leggiAbbonamentoDb(db, p.utenteId);
  if (!a?.stripe_subscription || !recessoPossibile(a, p.ora, p.giorni))
    throw err.regola("recesso_scaduto", `Il recesso si può chiedere solo nei primi ${p.giorni} giorni dal primo abbonamento.`,
      "Puoi comunque disdire: l'abbonamento resta attivo fino alla fine del mese già pagato e non si rinnova.");
  const sub = a.stripe_subscription;
  const pagati = await gw.pagamentiAbbonamento(sub);
  const s = await gw.cambiaAbbonamento(sub, "chiudi");
  let rimborsato = 0;
  for (const x of pagati) {
    if (!x.paymentIntent || x.importoCents <= 0) continue;
    const gia = await db.query("select rimborsato_cents from tele_pagamento where invoice_id = $1", [x.invoiceId]);
    const resto = x.importoCents - Number(gia.rows[0]?.rimborsato_cents ?? 0);
    if (resto <= 0) continue;
    // chiave fissa per fattura: ripetere non rimborsa due volte
    await gw.creaRimborso({ paymentIntent: x.paymentIntent, importoCents: resto, chiave: `recesso_tele:${x.invoiceId}`, motivo: "Recesso abbonamento telemetria" });
    await db.query(
      `insert into tele_pagamento (invoice_id, utente_id, importo_cents, pagato_il, rimborsato_cents) values ($1,$2,$3,$4,$3)
       on conflict (invoice_id) do update set rimborsato_cents = tele_pagamento.importo_cents`,
      [x.invoiceId, p.utenteId, x.importoCents, x.pagatoIl]);
    rimborsato += resto;
  }
  await salvaStato(db, p.utenteId, s, p.ora);
  console.info(`recesso abbonamento telemetria ${sub}: rimborsati ${rimborsato} cent`);
  return { rimborsato_cents: rimborsato };
}

/* Lavoro pianificato: una volta al giorno riallinea con Stripe gli
   abbonamenti non chiusi, anche se un webhook si è perso. */
export async function allineaTutti(db: Db, gw: Gateway, ora: Date) {
  const r = await db.query(
    `select utente_id from tele_abbonamento where stripe_subscription is not null and stato <> 'canceled'
        and aggiornato_il < $1::timestamptz - interval '20 hours' order by aggiornato_il limit 200`, [ora]);
  let ok = 0, errori = 0;
  for (const x of r.rows) {
    try { await allinea(db, gw, x.utente_id, ora); ok++; } catch (e) { errori++; console.error(`allineamento abbonamento ${x.utente_id}:`, (e as Error).message); }
  }
  return { allineati: ok, errori };
}

/* Account eliminato: l'abbonamento si chiude subito, senza rimborso del mese
   in corso (salvo il recesso, che la persona può chiedere prima). Se Stripe
   non risponde l'eliminazione si ferma: meglio che continuare ad addebitare. */
export async function chiudiPerEliminazione(db: Db, gw: Gateway, utenteId: string, ora: Date) {
  const a = await leggiAbbonamentoDb(db, utenteId);
  if (!a?.stripe_subscription || a.stato === "canceled") return;
  try {
    const s = await gw.cambiaAbbonamento(a.stripe_subscription, "chiudi");
    await salvaStato(db, utenteId, s, ora);
  } catch {
    throw err.servizio("Non siamo riusciti a chiudere l'abbonamento alla telemetria, quindi l'account non è stato eliminato. Riprova tra qualche minuto.");
  }
}
