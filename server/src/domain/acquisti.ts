/* Acquisto di un pacchetto. Il client manda solo l'identificativo
   dell'offerta: prezzo e ore li legge il server. Le ore si accreditano solo
   quando arriva il webhook di pagamento riuscito.
   Costo di servizio: COSTO_SERVIZIO_BP sulla parte pagata con la carta
   (quella pagata col credito l'aveva già pagato al primo acquisto). Va al
   pilota sopra il prezzo del coach, non tocca il compenso del coach. */
import type { Db, Tx } from "../db.js";
import { inTx } from "../db.js";
import type { Regole } from "../config.js";
import { err } from "../errori.js";
import type { Gateway } from "../stripe/gateway.js";
import { unaVolta } from "./idempotenza.js";
import { creditoPilota, oreTotaliPilota, quotaBp, scriviMovimento } from "./registro.js";

/* costo di servizio su un importo pagato con la carta */
export const costoServizio = (cents: number, r: Regole) => cents > 0 ? quotaBp(cents, r.costoServizioBp) : 0;

export type EsitoAvvio =
  | { acquisto: string; stato: "pagato"; checkout_url: null }
  | { acquisto: string; stato: "in_attesa"; checkout_url: string };

export async function avviaAcquisto(db: Db, gw: Gateway, p: {
  pilotaId: string; email: string; offertaId: string; usaCredito: boolean; chiave: string;
  ora: Date; regole: Regole; appUrl: string;
}): Promise<EsitoAvvio> {
  // 1) in transazione: verifiche, listino, riserva del credito, riga acquisto
  const preparato = await inTx(db, (tx) => unaVolta(tx, p.pilotaId, p.chiave, "acquisto", async () => {
    const o = await tx.query(
      `select o.*, c.candidatura, u.nome as coach_nome from offerta o
         join profilo_coach c on c.utente_id = o.coach_id join utente u on u.id = o.coach_id
        where o.id = $1`, [p.offertaId]);
    const off = o.rows[0];
    if (!off || !off.attiva) throw err.regola("offerta_non_disponibile", "Questa offerta non è più disponibile.", "Ricarica la pagina del coach e scegli un'offerta attiva.");
    if (off.candidatura !== "approvata") throw err.regola("coach_non_attivo", "Questo coach non è ancora attivo su CORDA.", "Scegli un altro coach.");
    if (off.coach_id === p.pilotaId) throw err.regola("acquisto_da_se_stesso", "Non puoi acquistare ore da te stesso.", "Scegli un altro coach.");

    // tetto per persona, sommato su tutti i coach. È un saldo massimo, non
    // un limite mensile (scelta definitiva ancora da prendere).
    await tx.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`pilota:${p.pilotaId}`]);
    const saldo = await oreTotaliPilota(tx, p.pilotaId);
    const inAttesa = await tx.query(
      `select coalesce(sum(ore),0)::int as ore from acquisto
        where pilota_id = $1 and stato = 'in_attesa' and creato_il > $2::timestamptz - interval '30 minutes'`, [p.pilotaId, p.ora]);
    const dopo = saldo + inAttesa.rows[0].ore + off.ore;
    if (dopo > p.regole.tettoOre)
      throw err.regola("tetto_superato", `Con questo pacchetto avresti ${dopo} ore, oltre il tetto di ${p.regole.tettoOre}.`,
        "Usa prima qualche ora o scegli un pacchetto più piccolo.", { saldo, in_attesa: inAttesa.rows[0].ore, tetto: p.regole.tettoOre });

    // listino del coach in questo momento: serve per i rimborsi futuri
    const l = await tx.query("select ore, prezzo_cents from offerta where coach_id = $1 and attiva order by ore", [off.coach_id]);
    const credito = p.usaCredito ? Math.min(await creditoPilota(tx, p.pilotaId), off.prezzo_cents) : 0;
    const servizio = costoServizio(off.prezzo_cents - credito, p.regole);

    const a = await tx.query(
      `insert into acquisto (pilota_id, coach_id, offerta_id, ore, prezzo_cents, credito_cents, servizio_cents, valuta, listino, chiave_idem)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [p.pilotaId, off.coach_id, off.id, off.ore, off.prezzo_cents, credito, servizio, off.valuta, JSON.stringify(l.rows), `${p.pilotaId}:${p.chiave}`]);
    const id: string = a.rows[0].id;

    if (credito > 0)
      await scriviMovimento(tx, { tipo: "uso_credito", chiave: `uso_credito:${id}`, pilotaId: p.pilotaId, coachId: off.coach_id,
        acquistoId: null, conto: "credito_pilota", importoCents: -credito, valuta: off.valuta,
        condizioni: { acquisto: id, prezzo_cents: off.prezzo_cents } });

    // tutto coperto dal credito: niente Stripe, ore subito
    if (credito === off.prezzo_cents) {
      await segnaPagato(tx, id, null, 0, p.ora);
      return { acquisto: id, stato: "pagato" as const, checkout_url: null, da_pagare: 0, descrizione: "" };
    }
    return { acquisto: id, stato: "in_attesa" as const, checkout_url: null, da_pagare: off.prezzo_cents - credito, servizio,
      descrizione: `${off.nome} · ${off.ore} ore con ${off.coach_nome}`, valuta: off.valuta };
  }));

  if (preparato.stato === "pagato") return { acquisto: preparato.acquisto, stato: "pagato", checkout_url: null };

  // 2) fuori dalla transazione: Stripe Checkout (idempotente per acquisto)
  const gia = await db.query("select stripe_checkout_url, stato from acquisto where id = $1", [preparato.acquisto]);
  if (gia.rows[0].stato === "pagato") return { acquisto: preparato.acquisto, stato: "pagato", checkout_url: null };
  if (gia.rows[0].stato !== "in_attesa")
    throw err.regola("acquisto_chiuso", "Questo tentativo di acquisto è stato annullato o non è andato a buon fine.", "Riprova l'acquisto: nessun addebito è stato fatto.");
  if (gia.rows[0].stripe_checkout_url) return { acquisto: preparato.acquisto, stato: "in_attesa", checkout_url: gia.rows[0].stripe_checkout_url };
  let cs;
  try {
    cs = await gw.creaCheckout({
      acquistoId: preparato.acquisto, importoCents: preparato.da_pagare, servizioCents: (preparato as any).servizio ?? 0, valuta: (preparato as any).valuta,
      descrizione: preparato.descrizione, email: p.email,
      successUrl: `${p.appUrl}/?acquisto=${preparato.acquisto}&esito=ok`,
      cancelUrl: `${p.appUrl}/?acquisto=${preparato.acquisto}&esito=annullato`,
    });
  } catch {
    await annullaAcquisto(db, preparato.acquisto, "fallito", "checkout_non_creato");
    throw err.servizio("Non siamo riusciti ad aprire la pagina di pagamento. Nessun addebito è stato fatto.");
  }
  await db.query("update acquisto set stripe_checkout_id = $2, stripe_checkout_url = $3 where id = $1", [preparato.acquisto, cs.id, cs.url]);
  return { acquisto: preparato.acquisto, stato: "in_attesa", checkout_url: cs.url };
}

async function segnaPagato(tx: Tx, acquistoId: string, paymentIntent: string | null, incassatoCents: number, ora: Date) {
  const a = (await tx.query("update acquisto set stato = 'pagato', pagato_il = $2, stripe_payment_intent = $3 where id = $1 returning *",
    [acquistoId, ora, paymentIntent])).rows[0];
  await scriviMovimento(tx, { tipo: "acquisto", chiave: `acquisto:${acquistoId}`, pilotaId: a.pilota_id, coachId: a.coach_id,
    acquistoId, ore: a.ore, conto: incassatoCents > 0 ? "incasso" : null, importoCents: incassatoCents, valuta: a.valuta,
    condizioni: { offerta: a.offerta_id, ore: a.ore, prezzo_cents: a.prezzo_cents, credito_cents: a.credito_cents,
      servizio_cents: Number(a.servizio_cents), incassato_cents: incassatoCents, listino: a.listino } });
}

/* Webhook: pagamento riuscito. Controlla che l'importo incassato sia
   quello dovuto; idempotente (un secondo webhook non fa niente). */
export async function pagamentoRiuscito(tx: Tx, p: { acquistoId: string; checkoutId: string; paymentIntent: string; importoCents: number; valuta: string; ora: Date; regole: Regole }) {
  const r = await tx.query("select * from acquisto where id = $1 for update", [p.acquistoId]);
  const a = r.rows[0];
  if (!a) throw new Error(`acquisto ${p.acquistoId} sconosciuto`);
  if (a.stato === "pagato") return "gia_pagato";
  if (a.stripe_checkout_id && a.stripe_checkout_id !== p.checkoutId) throw new Error(`checkout ${p.checkoutId} non corrisponde all'acquisto ${a.id}`);
  const dovuto = Number(a.prezzo_cents) - Number(a.credito_cents) + Number(a.servizio_cents);
  if (p.importoCents !== dovuto || p.valuta.toUpperCase() !== a.valuta)
    throw new Error(`importo incassato ${p.importoCents} ${p.valuta} diverso dal dovuto ${dovuto} ${a.valuta} per l'acquisto ${a.id}`);
  if (a.stato !== "in_attesa") {
    // pagato dopo essere stato dato per fallito/scaduto: il credito riservato
    // era già stato restituito, quindi lo si riprende prima di accreditare
    if (a.credito_cents > 0)
      await scriviMovimento(tx, { tipo: "uso_credito", chiave: `uso_credito_ripreso:${a.id}`, pilotaId: a.pilota_id, coachId: a.coach_id,
        conto: "credito_pilota", importoCents: -a.credito_cents, valuta: a.valuta, condizioni: { acquisto: a.id, motivo: "pagamento_arrivato_dopo_annullamento" } });
  }
  await segnaPagato(tx, a.id, p.paymentIntent, p.importoCents, p.ora);
  const tot = await oreTotaliPilota(tx, a.pilota_id);
  return tot > p.regole.tettoOre ? "pagato_oltre_tetto" : "pagato";
}

/* Pagamento fallito, annullato o sessione di Checkout scaduta: nessuna ora,
   e il credito eventualmente riservato torna al pilota. */
export async function annullaAcquistoTx(tx: Tx, acquistoId: string, stato: "fallito" | "annullato", motivo: string) {
  const r = await tx.query("update acquisto set stato = $2 where id = $1 and stato = 'in_attesa' returning *", [acquistoId, stato]);
  const a = r.rows[0];
  if (!a) return false;
  if (a.credito_cents > 0)
    await scriviMovimento(tx, { tipo: "rimborso_credito", chiave: `credito_restituito:${a.id}`, pilotaId: a.pilota_id, coachId: a.coach_id,
      conto: "credito_pilota", importoCents: a.credito_cents, valuta: a.valuta,
      condizioni: { acquisto: a.id, motivo: `acquisto_${stato}`, dettaglio: motivo } });
  return true;
}

export const annullaAcquisto = (db: Db, acquistoId: string, stato: "fallito" | "annullato", motivo: string) =>
  inTx(db, (tx) => annullaAcquistoTx(tx, acquistoId, stato, motivo));
