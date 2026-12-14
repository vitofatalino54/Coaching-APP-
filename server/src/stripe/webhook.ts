/* Un solo ingresso per Stripe. Firma sempre verificata: prima come evento
   "snapshot" (v1: checkout, charge, transfer), poi come notifica "thin"
   (v2: account connessi). Un evento non firmato o con firma sbagliata si
   rifiuta. Ogni evento si tratta una volta sola (tabella evento_stripe,
   nella stessa transazione degli effetti). */
import Stripe from "stripe";
import type { Db, Tx } from "../db.js";
import { inTx } from "../db.js";
import type { Regole } from "../config.js";
import type { Gateway } from "./gateway.js";
import { statoDaSubscription } from "./gateway.js";
import { salvaPagamenti, salvaStato } from "../domain/abbonamento.js";
import { annullaAcquistoTx, pagamentoRiuscito } from "../domain/acquisti.js";
import { scriviMovimento } from "../domain/registro.js";

export class FirmaNonValida extends Error {}

export type EventoVerificato =
  | { tipo: "snapshot"; evento: Stripe.Event }
  | { tipo: "thin"; id: string; type: string; accountId: string | null };

export function verificaFirma(payload: Buffer, firma: string | undefined, segreti: { v1: string; v2: string }): EventoVerificato {
  if (!firma) throw new FirmaNonValida("intestazione Stripe-Signature mancante");
  const s = new Stripe("sk_test_verifica_firma_soltanto");
  if (segreti.v1) {
    try { return { tipo: "snapshot", evento: s.webhooks.constructEvent(payload, firma, segreti.v1) }; } catch { /* prova v2 */ }
  }
  if (segreti.v2) {
    try {
      const n: any = s.parseEventNotification(payload, firma, segreti.v2);
      return { tipo: "thin", id: n.id, type: n.type, accountId: n.related_object?.id ?? null };
    } catch { /* firma non valida */ }
  }
  throw new FirmaNonValida("firma del webhook non valida");
}

async function giaVisto(tx: Tx, id: string, tipo: string) {
  const r = await tx.query("insert into evento_stripe (id, tipo) values ($1,$2) on conflict do nothing", [id, tipo]);
  return r.rowCount === 0;
}

export async function trattaEvento(db: Db, gw: Gateway, ev: EventoVerificato, ora: Date, regole: Regole): Promise<string> {
  if (ev.tipo === "thin") {
    // i dati dell'account si leggono sempre freschi da Stripe
    if (!ev.accountId || !ev.type.startsWith("v2.core.account")) return "ignorato";
    const stato = await gw.statoAccount(ev.accountId);
    return inTx(db, async (tx) => {
      if (await giaVisto(tx, ev.id, ev.type)) return "duplicato";
      await tx.query(
        `update profilo_coach set stripe_verifica = $2, stripe_trasferimenti_attivi = $3, stripe_aggiornato_il = $4 where stripe_account_id = $1`,
        [ev.accountId, stato.verifica, stato.trasferimentiAttivi, ora]);
      return "account_aggiornato";
    });
  }

  const e = ev.evento;
  return inTx(db, async (tx) => {
    if (await giaVisto(tx, e.id, e.type)) return "duplicato";
    switch (e.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const cs = e.data.object as Stripe.Checkout.Session;
        if (cs.mode === "subscription") {
          // abbonamento alla telemetria: si segna subito, il resto arriva con
          // gli eventi dell'abbonamento (o con l'allineamento giornaliero)
          const utenteId = cs.metadata?.utente_id;
          if (cs.metadata?.tipo !== "abbonamento_tele" || !utenteId || !cs.subscription) return "ignorato";
          if (cs.payment_status !== "paid" && cs.payment_status !== "no_payment_required") return "in_attesa_pagamento";
          await salvaStato(tx, utenteId, { id: String(typeof cs.subscription === "string" ? cs.subscription : cs.subscription.id),
            customer: typeof cs.customer === "string" ? cs.customer : cs.customer?.id ?? null, utenteId,
            stato: "active", disdetto: false, finePeriodo: null, iniziato: ora }, ora);
          return "abbonamento_attivato";
        }
        const acquistoId = cs.metadata?.acquisto_id;
        if (!acquistoId) return "ignorato";
        // completed con pagamento differito (es. bonifico): si aspetta l'esito
        if (cs.payment_status !== "paid") return "in_attesa_pagamento";
        return pagamentoRiuscito(tx, {
          acquistoId, checkoutId: cs.id, paymentIntent: String(cs.payment_intent),
          importoCents: cs.amount_total ?? -1, valuta: cs.currency ?? "", ora, regole,
        });
      }
      case "checkout.session.async_payment_failed":
      case "checkout.session.expired": {
        const cs = e.data.object as Stripe.Checkout.Session;
        const acquistoId = cs.metadata?.acquisto_id;
        if (!acquistoId) return "ignorato";
        await annullaAcquistoTx(tx, acquistoId, e.type.endsWith("failed") ? "fallito" : "annullato", e.type);
        return "acquisto_chiuso";
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const st = statoDaSubscription(e.data.object);
        if (!st.utenteId || (e.data.object as any).metadata?.tipo !== "abbonamento_tele") return "ignorato";
        return `abbonamento_${await salvaStato(tx, st.utenteId, st, ora)}`;
      }
      case "invoice.paid": {
        const i = e.data.object as any;
        const det = i.parent?.subscription_details;
        const utenteId = det?.metadata?.utente_id;
        if (!utenteId || det?.metadata?.tipo !== "abbonamento_tele") return "ignorato";
        await salvaPagamenti(tx, utenteId, [{ invoiceId: i.id, importoCents: i.amount_paid ?? 0,
          pagatoIl: new Date(((i.status_transitions?.paid_at ?? i.created) as number) * 1000), paymentIntent: null }]);
        return "pagamento_abbonamento_registrato";
      }
      case "charge.dispute.created": {
        // contestazione bancaria: fuori perimetro, ma resta traccia
        const d = e.data.object as Stripe.Dispute;
        console.warn(`contestazione bancaria ${d.id} su ${String(d.payment_intent)}: gestire a mano`);
        return "contestazione_bancaria_registrata";
      }
      case "transfer.reversed": {
        const t = e.data.object as Stripe.Transfer;
        const r = await tx.query("update trasferimento set stato = 'stornato' where stripe_transfer_id = $1 and stato = 'eseguito' returning *", [t.id]);
        const tr = r.rows[0];
        if (!tr) return "ignorato";
        // il compenso torna "da trasferire": riga di segno opposto, e le
        // maturazioni tornano disponibili per il prossimo trasferimento
        await scriviMovimento(tx, { tipo: "trasferimento_coach", chiave: `storno:${tr.id}`, coachId: tr.coach_id,
          conto: "compenso_coach", importoCents: tr.importo_cents, valuta: tr.valuta,
          condizioni: { storno_di: tr.id, stripe_transfer: t.id } });
        return "trasferimento_stornato";
      }
      default:
        return "ignorato";
    }
  });
}
