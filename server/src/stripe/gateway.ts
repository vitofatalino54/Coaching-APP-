/* L'unico punto del codice che parla con Stripe. Il resto dell'applicazione
   usa questa interfaccia: nei test si sostituisce con una finta. */
import Stripe from "stripe";

export type Gateway = {
  creaCheckout(p: {
    acquistoId: string; importoCents: number; valuta: string; descrizione: string;
    email: string; successUrl: string; cancelUrl: string;
  }): Promise<{ id: string; url: string }>;
  creaRimborso(p: { paymentIntent: string; importoCents: number; chiave: string; motivo: string }): Promise<{ id: string }>;
  creaTrasferimento(p: { accountId: string; importoCents: number; valuta: string; chiave: string; gruppo: string; descrizione: string }): Promise<{ id: string }>;
  saldoDisponibile(valuta: string): Promise<number>;
  creaAccountCoach(p: { email: string; nome: string; paese: string; coachId: string }): Promise<{ id: string }>;
  linkOnboarding(p: { accountId: string; refreshUrl: string; returnUrl: string }): Promise<{ url: string }>;
  statoAccount(accountId: string): Promise<StatoAccount>;
  /* commissione che Stripe ha trattenuto su un pagamento; null se non è
     ancora disponibile. Facoltativa: i gateway finti possono non averla. */
  costoPagamento?(paymentIntent: string): Promise<number | null>;
};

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
        line_items: [{
          quantity: 1,
          price_data: { currency: p.valuta.toLowerCase(), unit_amount: p.importoCents, product_data: { name: p.descrizione } },
        }],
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
