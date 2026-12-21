/* L'unico punto del codice che parla con Stripe. Il resto dell'applicazione
   usa questa interfaccia: nei test si sostituisce con una finta. */
import Stripe from "stripe";

export type Gateway = {
  creaCheckout(p: {
    acquistoId: string; importoCents: number; valuta: string; descrizione: string;
    /* costo di servizio, riga a parte sulla pagina di pagamento */
    servizioCents?: number;
    email: string; successUrl: string; cancelUrl: string;
  }): Promise<{ id: string; url: string }>;
  creaRimborso(p: { paymentIntent: string; importoCents: number; chiave: string; motivo: string }): Promise<{ id: string }>;
  creaTrasferimento(p: { accountId: string; importoCents: number; valuta: string; chiave: string; gruppo: string; descrizione: string }): Promise<{ id: string }>;
  saldoDisponibile(valuta: string): Promise<number>;
  creaAccountCoach(p: { email: string; nome: string; paese: string; coachId: string }): Promise<{ id: string }>;
  linkOnboarding(p: { accountId: string; refreshUrl: string; returnUrl: string }): Promise<{ url: string }>;
  statoAccount(accountId: string): Promise<StatoAccount>;
  /* sessione per il modulo dei dati di pagamento dentro CORDA (componente
     incorporato di Stripe): il segreto vale poco tempo e solo per quel coach */
  sessioneOnboarding(accountId: string): Promise<{ clientSecret: string }>;
  /* commissione che Stripe ha trattenuto su un pagamento; null se non è
     ancora disponibile. Facoltativa: i gateway finti possono non averla. */
  costoPagamento?(paymentIntent: string): Promise<number | null>;

  /* Abbonamento alla telemetria (Stripe Billing) */
  creaCheckoutAbbonamento(p: { utenteId: string; email: string; prezzoCents: number; customerId: string | null; successUrl: string; cancelUrl: string }): Promise<{ id: string; url: string }>;
  leggiAbbonamento(subscriptionId: string): Promise<StatoAbbonamento>;
  /* disdici = si chiude a fine periodo; riattiva = annulla la disdetta; chiudi = subito */
  cambiaAbbonamento(subscriptionId: string, azione: "disdici" | "riattiva" | "chiudi"): Promise<StatoAbbonamento>;
  pagamentiAbbonamento(subscriptionId: string): Promise<PagamentoAbbonamento[]>;
};

export type StatoAbbonamento = {
  id: string; customer: string | null; utenteId: string | null;
  stato: string; disdetto: boolean; finePeriodo: Date | null; iniziato: Date | null;
};
export type PagamentoAbbonamento = { invoiceId: string; importoCents: number; pagatoIl: Date; paymentIntent: string | null };

/* da un oggetto Subscription di Stripe (risposta API o evento webhook) */
export function statoDaSubscription(s: any): StatoAbbonamento {
  const fine = s.items?.data?.[0]?.current_period_end ?? s.current_period_end ?? null;
  return {
    id: s.id, customer: typeof s.customer === "string" ? s.customer : s.customer?.id ?? null,
    utenteId: s.metadata?.utente_id ?? null, stato: String(s.status),
    disdetto: !!(s.cancel_at_period_end || s.cancel_at), finePeriodo: fine ? new Date(fine * 1000) : null,
    iniziato: s.start_date ? new Date(s.start_date * 1000) : null,
  };
}

export type StatoAccount = {
  verifica: "in_corso" | "completa" | "limitata";
  trasferimentiAttivi: boolean;
  requisitiInSospeso: number;
};

export function gatewayStripe(chiaveSegreta: string): Gateway {
  const stripe = new Stripe(chiaveSegreta, { maxNetworkRetries: 2 });

  return {
    async creaCheckout(p) {
      const s = await stripe.checkout.sessions.create({
        mode: "payment",
        client_reference_id: p.acquistoId,
        customer_email: p.email,
        line_items: [
          { quantity: 1, price_data: { currency: p.valuta.toLowerCase(), unit_amount: p.importoCents, product_data: { name: p.descrizione } } },
          ...(p.servizioCents ? [{ quantity: 1, price_data: { currency: p.valuta.toLowerCase(), unit_amount: p.servizioCents,
            product_data: { name: "Costo di servizio CORDA" } } }] : []),
        ],
        // addebiti e trasferimenti separati: i fondi restano a CORDA, il
        // trasferimento al coach avviene alla maturazione
        payment_intent_data: { transfer_group: `acquisto_${p.acquistoId}`, metadata: { acquisto_id: p.acquistoId } },
        metadata: { acquisto_id: p.acquistoId },
        success_url: p.successUrl,
        cancel_url: p.cancelUrl,
        expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
      }, { idempotencyKey: `checkout:${p.acquistoId}` });
      if (!s.url) throw new Error("Stripe non ha restituito l'indirizzo di Checkout");
      return { id: s.id, url: s.url };
    },

    async creaRimborso(p) {
      const r = await stripe.refunds.create(
        { payment_intent: p.paymentIntent, amount: p.importoCents, metadata: { motivo: p.motivo } },
        { idempotencyKey: p.chiave });
      return { id: r.id };
    },

    async creaTrasferimento(p) {
      const t = await stripe.transfers.create({
        amount: p.importoCents, currency: p.valuta.toLowerCase(), destination: p.accountId,
        transfer_group: p.gruppo, description: p.descrizione,
      }, { idempotencyKey: p.chiave });
      return { id: t.id };
    },

    async costoPagamento(paymentIntent) {
      const pi = await stripe.paymentIntents.retrieve(paymentIntent, { expand: ["latest_charge.balance_transaction"] });
      const ch = pi.latest_charge as Stripe.Charge | string | null;
      const bt = ch && typeof ch !== "string" ? (ch.balance_transaction as Stripe.BalanceTransaction | string | null) : null;
      return bt && typeof bt !== "string" ? bt.fee : null;
    },

    async creaCheckoutAbbonamento(p) {
      const s = await stripe.checkout.sessions.create({
        mode: "subscription",
        client_reference_id: p.utenteId,
        ...(p.customerId ? { customer: p.customerId } : { customer_email: p.email }),
        line_items: [{
          quantity: 1,
          price_data: { currency: "eur", unit_amount: p.prezzoCents, recurring: { interval: "month" },
            product_data: { name: "CORDA Telemetria — abbonamento mensile" } },
        }],
        subscription_data: { metadata: { tipo: "abbonamento_tele", utente_id: p.utenteId } },
        metadata: { tipo: "abbonamento_tele", utente_id: p.utenteId },
        success_url: p.successUrl,
        cancel_url: p.cancelUrl,
        expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
      });
      if (!s.url) throw new Error("Stripe non ha restituito l'indirizzo di Checkout");
      return { id: s.id, url: s.url };
    },

    async leggiAbbonamento(id) {
      return statoDaSubscription(await stripe.subscriptions.retrieve(id));
    },

    async cambiaAbbonamento(id, azione) {
      const s = azione === "chiudi" ? await stripe.subscriptions.cancel(id)
        : await stripe.subscriptions.update(id, { cancel_at_period_end: azione === "disdici" });
      return statoDaSubscription(s);
    },

    async pagamentiAbbonamento(id) {
      const f = await stripe.invoices.list({ subscription: id, status: "paid", limit: 100, expand: ["data.payments"] });
      return f.data.map((i: any) => {
        const pg = i.payments?.data?.find((x: any) => x.status === "paid") ?? i.payments?.data?.[0];
        const pi = pg?.payment?.payment_intent;
        return {
          invoiceId: i.id, importoCents: i.amount_paid,
          pagatoIl: new Date((i.status_transitions?.paid_at ?? i.created) * 1000),
          paymentIntent: typeof pi === "string" ? pi : pi?.id ?? null,
        };
      });
    },

    async saldoDisponibile(valuta) {
      const b = await stripe.balance.retrieve();
      return b.available.filter((x) => x.currency === valuta.toLowerCase()).reduce((s, x) => s + x.amount, 0);
    },

    /* Account v2 del coach: destinatario di trasferimenti, nessun pannello
       Stripe (scelta immutabile: lo vede solo dentro CORDA, con i
       componenti incorporati). Con "dashboard: none" e la sola
       configurazione recipient, Stripe richiede che CORDA sia responsabile
       di commissioni e saldi negativi. */
    async creaAccountCoach(p) {
      const a = await stripe.v2.core.accounts.create({
        contact_email: p.email,
        display_name: p.nome,
        dashboard: "none",
        identity: { country: p.paese.toLowerCase() as any, entity_type: "individual" },
        defaults: {
          currency: "eur",
          locales: ["it-IT"],
          responsibilities: { fees_collector: "application", losses_collector: "application" },
        },
        configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } },
        metadata: { coach_id: p.coachId },
        include: ["configuration.recipient", "requirements"],
      } as any, { idempotencyKey: `account:${p.coachId}` });
      return { id: a.id };
    },

    async linkOnboarding(p) {
      const l = await stripe.v2.core.accountLinks.create({
        account: p.accountId,
        use_case: {
          type: "account_onboarding",
          account_onboarding: {
            refresh_url: p.refreshUrl, return_url: p.returnUrl,
            collection_options: { fields: "eventually_due", future_requirements: "include" },
          },
        },
      } as any);
      return { url: l.url };
    },

    async sessioneOnboarding(accountId) {
      const s = await stripe.accountSessions.create({
        account: accountId,
        components: {
          account_onboarding: {
            enabled: true,
            // il coach non ha un account Stripe: niente accesso con password
            features: { disable_stripe_user_authentication: true, external_account_collection: true },
          },
        },
      } as any);
      return { clientSecret: s.client_secret };
    },

    async statoAccount(accountId) {
      const a: any = await stripe.v2.core.accounts.retrieve(accountId, { include: ["configuration.recipient", "requirements"] });
      const tr = a.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status;
      const voci: any[] = a.requirements?.entries ?? [];
      const inSospeso = voci.filter((e) => e.awaiting_action_from === "user").length;
      return {
        trasferimentiAttivi: tr === "active",
        requisitiInSospeso: inSospeso,
        verifica: tr === "active" ? "completa" : tr === "restricted" || tr === "rejected" ? "limitata" : "in_corso",
      };
    },
  };
}

/* Gateway che rifiuta tutto: usato quando la chiave Stripe non è configurata. */
export const gatewayAssente: Gateway = new Proxy({} as Gateway, {
  get: () => async () => { throw new Error("Stripe non è configurato (STRIPE_SECRET_KEY vuota)"); },
});
