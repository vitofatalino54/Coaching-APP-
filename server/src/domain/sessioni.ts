/* Regole delle sessioni: allocazione, spostamento, cancellazione,
   contestazione / no-show, conferma e maturazione del compenso. Ogni
   funzione riceve l'ora corrente (testabile) e le regole correnti, e scrive
   nel registro la fotografia delle condizioni applicate. */
import type { Q, Tx } from "../db.js";
import { bpCommissione, type Regole } from "../config.js";
import { err } from "../errori.js";
import { ORA_MS, verificaSlot } from "./disponibilita.js";
import { lottiDisponibili, oreConCoach, quotaBp, scriviMovimento, valoreOra } from "./registro.js";

const ATTIVE = ["allocata", "svolta", "in_contestazione"];

export type Sessione = {
  id: string; pilota_id: string; coach_id: string; inizio: Date; fine: Date; rif_finestra: Date;
  acquisto_id: string; stato: string; confermata_il: Date | null;
};

async function leggiSessione(q: Q, id: string, perAggiornare = true): Promise<Sessione> {
  const r = await q.query(`select * from sessione where id = $1 ${perAggiornare ? "for update" : ""}`, [id]);
  if (!r.rowCount) throw err.nonTrovato("La sessione");
  return r.rows[0];
}

async function coachApprovato(q: Q, coachId: string) {
  const r = await q.query("select candidatura from profilo_coach where utente_id = $1", [coachId]);
  if (!r.rowCount) throw err.nonTrovato("Il coach");
  if (r.rows[0].candidatura !== "approvata")
    throw err.regola("coach_non_attivo", "Questo coach non è ancora attivo su CORDA.", "Scegli un altro coach.");
}

/* ── Allocazione ─────────────────────────────────────────────────────── */
export async function alloca(tx: Tx, p: { pilotaId: string; coachId: string; inizi: Date[]; ora: Date; regole: Regole }) {
  await coachApprovato(tx, p.coachId);
  if (p.inizi.length === 0 || p.inizi.length > 20)
    throw err.regola("numero_slot_non_valido", "Puoi allocare da 1 a 20 slot per volta.", "Seleziona meno slot.");
  const unici = new Set(p.inizi.map((d) => d.getTime()));
  if (unici.size !== p.inizi.length)
    throw err.regola("slot_duplicati", "Hai selezionato lo stesso slot due volte.", "Togli i doppioni e riprova.");
  // il portafoglio della coppia è il vincolo: lo si blocca per la durata
  await tx.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`portafoglio:${p.pilotaId}:${p.coachId}`]);
  const saldo = await oreConCoach(tx, p.pilotaId, p.coachId);
  if (p.inizi.length > saldo)
    throw err.regola("ore_insufficienti", `Con questo coach hai ${saldo} ore disponibili e ne stai allocando ${p.inizi.length}.`,
      "Togli qualche slot oppure acquista un pacchetto di ore con questo coach.", { disponibili: saldo, richieste: p.inizi.length });

  const ordinati = [...p.inizi].sort((a, b) => a.getTime() - b.getTime());
  for (const inizio of ordinati) await verificaSlot(tx, p.coachId, p.pilotaId, inizio, p.ora);

  const lotti = await lottiDisponibili(tx, p.pilotaId, p.coachId);
  const create: string[] = [];
  for (const inizio of ordinati) {
    const lotto = lotti.find((l) => l.disponibili > 0)!; // c'è: saldo verificato sopra
    lotto.disponibili -= 1;
    const s = await tx.query(
      `insert into sessione (pilota_id, coach_id, inizio, fine, rif_finestra, acquisto_id)
       values ($1,$2,$3,$4,$3,$5) returning id`,
      [p.pilotaId, p.coachId, inizio, new Date(inizio.getTime() + ORA_MS), lotto.id]);
    const id: string = s.rows[0].id;
    await scriviMovimento(tx, {
      tipo: "allocazione", chiave: `allocazione:${id}`, pilotaId: p.pilotaId, coachId: p.coachId,
      sessioneId: id, acquistoId: lotto.id, ore: -1,
      condizioni: { inizio: inizio.toISOString(), lotto: lotto.id, valore_ora_cents: valoreOra(lotto.prezzo_cents, lotto.ore_comprate) },
    });
    create.push(id);
  }
  return { sessioni: create, ore_residue: saldo - create.length };
}

/* ── Spostamento ─────────────────────────────────────────────────────── */
/* Non tocca il saldo. Chiude l'aggiramento delle 24 ore: se mancano meno
   di 24 ore (rispetto alla finestra di riferimento), la sessione spostata
   si porta dietro il riferimento originale, e cancellarla dopo resta una
   cancellazione tardiva. */
export async function sposta(tx: Tx, p: { utenteId: string; sessioneId: string; nuovoInizio: Date; ora: Date; regole: Regole }) {
  const s = await leggiSessione(tx, p.sessioneId);
  if (s.pilota_id !== p.utenteId) throw err.vietato("Solo il pilota della sessione può spostarla.");
  if (s.stato !== "allocata" || s.inizio.getTime() <= p.ora.getTime())
    throw err.regola("non_spostabile", "La sessione è già iniziata, passata o chiusa: non si può spostare.", "Se c'è un problema con la sessione, apri una contestazione.");
  await verificaSlot(tx, s.coach_id, s.pilota_id, p.nuovoInizio, p.ora, s.id);

  const finestraMs = p.regole.finestraCancellazioneOre * ORA_MS;
  const dentroFinestra = p.ora.getTime() >= s.rif_finestra.getTime() - finestraMs;
  // fuori finestra e mai spostata tardi: il riferimento diventa il nuovo orario
  const nuovoRif = dentroFinestra ? s.rif_finestra : p.nuovoInizio;
  await tx.query("update sessione set inizio = $2, fine = $3, rif_finestra = $4 where id = $1",
    [s.id, p.nuovoInizio, new Date(p.nuovoInizio.getTime() + ORA_MS), nuovoRif]);
  await scriviMovimento(tx, {
    tipo: "spostamento", chiave: `spostamento:${s.id}:${p.ora.toISOString()}:${p.nuovoInizio.toISOString()}`,
    pilotaId: s.pilota_id, coachId: s.coach_id, sessioneId: s.id, acquistoId: s.acquisto_id, ore: 0,
    condizioni: {
      da: s.inizio.toISOString(), a: p.nuovoInizio.toISOString(), finestra_ore: p.regole.finestraCancellazioneOre,
      spostata_dentro_finestra: dentroFinestra, rif_finestra: nuovoRif.toISOString(),
    },
  });
  return { sessione: s.id, inizio: p.nuovoInizio.toISOString(), rif_finestra: nuovoRif.toISOString() };
}

/* ── Maturazione del compenso ───────────────────────────────────────── */
async function maturaCompenso(q: Q, s: Sessione, regole: Regole, motivo: string) {
  const l = await q.query("select prezzo_cents, ore, valuta from acquisto where id = $1", [s.acquisto_id]);
  const { prezzo_cents, ore, valuta } = l.rows[0];
  const valore = valoreOra(prezzo_cents, ore);
  // commissione a scaglioni: conta le ore già maturate con questo pilota
  // (stesso lucchetto del portafoglio della coppia: due conferme insieme
  // non leggono lo stesso conteggio)
  await q.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`portafoglio:${s.pilota_id}:${s.coach_id}`]);
  const prec = Number((await q.query(
    "select count(*) as n from movimento where tipo = 'maturazione_compenso' and pilota_id = $1 and coach_id = $2",
    [s.pilota_id, s.coach_id])).rows[0].n);
  const bp = bpCommissione(regole, prec);
  const commissione = quotaBp(valore, bp);
  await scriviMovimento(q, {
    tipo: "maturazione_compenso", chiave: `maturazione:${s.id}`, pilotaId: s.pilota_id, coachId: s.coach_id,
    sessioneId: s.id, conto: "compenso_coach", importoCents: valore - commissione, valuta,
    condizioni: {
      motivo, lotto: s.acquisto_id, prezzo_pacchetto_cents: prezzo_cents, ore_pacchetto: ore,
      valore_ora_cents: valore, resto_divisione_cents: prezzo_cents - valore * ore,
      commissione_bp: bp, commissione_cents: commissione, ore_precedenti_con_pilota: prec,
      scaglioni: regole.commissioneScaglioni,
    },
  });
}

/* ── Cancellazione ───────────────────────────────────────────────────── */
export async function cancella(tx: Tx, p: { utenteId: string; sessioneId: string; ora: Date; regole: Regole }) {
  const s = await leggiSessione(tx, p.sessioneId);
  const daCoach = s.coach_id === p.utenteId;
  if (s.pilota_id !== p.utenteId && !daCoach) throw err.vietato("Non fai parte di questa sessione.");
  if (s.stato !== "allocata" || s.inizio.getTime() <= p.ora.getTime())
    throw err.regola("non_cancellabile", "La sessione è già iniziata, passata o chiusa: non si può cancellare.", "Se il coach non si è presentato, segnalalo dalla sessione.");

  const finestraMs = p.regole.finestraCancellazioneOre * ORA_MS;
  const tardiva = !daCoach && p.ora.getTime() >= s.rif_finestra.getTime() - finestraMs;
  await tx.query("update sessione set stato = 'cancellata' where id = $1", [s.id]);
  const condizioni = {
    cancellata_da: daCoach ? "coach" : "pilota", inizio: s.inizio.toISOString(), rif_finestra: s.rif_finestra.toISOString(),
    finestra_ore: p.regole.finestraCancellazioneOre, ore_di_preavviso: Math.floor((s.rif_finestra.getTime() - p.ora.getTime()) / ORA_MS),
  };
  if (tardiva) {
    // entro la finestra: l'ora resta scalata e il coach è pagato
    await scriviMovimento(tx, { tipo: "cancellazione_entro_24h", chiave: `cancellazione:${s.id}`, pilotaId: s.pilota_id,
      coachId: s.coach_id, sessioneId: s.id, acquistoId: s.acquisto_id, ore: 0, condizioni });
    await maturaCompenso(tx, s, p.regole, "cancellazione_entro_24h");
  } else {
    // con preavviso (o cancellata dal coach): l'ora torna, il coach non è pagato
    await scriviMovimento(tx, { tipo: "cancellazione_oltre_24h", chiave: `cancellazione:${s.id}`, pilotaId: s.pilota_id,
      coachId: s.coach_id, sessioneId: s.id, acquistoId: s.acquisto_id, ore: 1, condizioni });
  }
  return { sessione: s.id, ora_restituita: !tardiva, coach_pagato: tardiva };
}

/* ── Contestazione / no-show ────────────────────────────────────────── */
export async function contesta(tx: Tx, p: { utenteId: string; sessioneId: string; motivo: string; noShow: boolean; ora: Date; regole: Regole }) {
  const s = await leggiSessione(tx, p.sessioneId);
  if (s.pilota_id !== p.utenteId) throw err.vietato("Solo il pilota della sessione può aprire una contestazione.");
  if (s.inizio.getTime() > p.ora.getTime())
    throw err.regola("sessione_non_iniziata", "La sessione non è ancora cominciata.", "Puoi segnalare un problema dall'orario d'inizio in poi.");
  if (s.stato === "confermata")
    throw err.regola("sessione_definitiva", "La sessione è confermata ed è definitiva: non si può più contestare.", "Scrivi al supporto se c'è un problema grave.");
  if (s.stato !== "allocata" && s.stato !== "svolta")
    throw err.regola("non_contestabile", "Questa sessione non si può contestare nello stato in cui si trova.", "Controlla lo stato della sessione.");
  const scadenza = s.fine.getTime() + p.regole.confermaAutomaticaOre * ORA_MS;
  if (p.ora.getTime() >= scadenza)
    throw err.regola("sessione_definitiva", "Il tempo per contestare questa sessione è scaduto.", "Scrivi al supporto se c'è un problema grave.");

  await tx.query("insert into contestazione (sessione_id, aperta_da, motivo) values ($1,$2,$3)",
    [s.id, p.utenteId, p.noShow ? `no-show del coach. ${p.motivo}`.trim() : p.motivo]);
  await tx.query("update sessione set stato = 'in_contestazione' where id = $1", [s.id]);
  await scriviMovimento(tx, { tipo: "apertura_contestazione", chiave: `contestazione:${s.id}`, pilotaId: s.pilota_id,
    coachId: s.coach_id, sessioneId: s.id, acquistoId: s.acquisto_id, ore: 0,
    condizioni: { no_show: p.noShow, motivo: p.motivo, ora_congelata: true } });
  return { sessione: s.id, stato: "in_contestazione" };
}

/* Risoluzione (admin). A favore del pilota: l'ora torna, il coach non è
   pagato (no-show). A favore del coach: la sessione si conferma. */
export async function risolvi(tx: Tx, p: { adminId: string; sessioneId: string; esito: "favore_pilota" | "favore_coach"; ora: Date; regole: Regole }) {
  const s = await leggiSessione(tx, p.sessioneId);
  if (s.stato !== "in_contestazione") throw err.regola("nessuna_contestazione", "Questa sessione non ha una contestazione aperta.", "Ricarica l'elenco delle contestazioni.");
  const c = await tx.query("update contestazione set esito = $2, risolta_da = $3, risolta_il = $4 where sessione_id = $1 and esito is null returning motivo",
    [s.id, p.esito, p.adminId, p.ora]);
  const noShow = String(c.rows[0]?.motivo ?? "").startsWith("no-show");
  const favorePilota = p.esito === "favore_pilota";
  await scriviMovimento(tx, { tipo: "risoluzione_contestazione", chiave: `risoluzione:${s.id}`, pilotaId: s.pilota_id,
    coachId: s.coach_id, sessioneId: s.id, acquistoId: s.acquisto_id, ore: 0,
    condizioni: { esito: p.esito, risolta_da: p.adminId } });
  if (favorePilota) {
    await tx.query("update sessione set stato = 'no_show' where id = $1", [s.id]);
    await scriviMovimento(tx, { tipo: "no_show_coach", chiave: `restituzione:${s.id}`, pilotaId: s.pilota_id,
      coachId: s.coach_id, sessioneId: s.id, acquistoId: s.acquisto_id, ore: 1,
      condizioni: { motivo: noShow ? "no_show_coach" : "contestazione_accolta", coach_pagato: false } });
  } else {
    await confermaInterna(tx, s, p.ora, p.regole, "contestazione_respinta");
  }
  return { sessione: s.id, esito: p.esito };
}

/* ── Conferma ───────────────────────────────────────────────────────── */
async function confermaInterna(q: Q, s: Sessione, ora: Date, regole: Regole, modo: string) {
  await q.query("update sessione set stato = 'confermata', confermata_il = $2 where id = $1", [s.id, ora]);
  await scriviMovimento(q, { tipo: "conferma", chiave: `conferma:${s.id}`, pilotaId: s.pilota_id, coachId: s.coach_id,
    sessioneId: s.id, acquistoId: s.acquisto_id, ore: 0, condizioni: { modo, fine_sessione: s.fine.toISOString() } });
  await maturaCompenso(q, s, regole, modo);
}

export async function conferma(tx: Tx, p: { utenteId: string; sessioneId: string; ora: Date; regole: Regole }) {
  const s = await leggiSessione(tx, p.sessioneId);
  if (s.pilota_id !== p.utenteId) throw err.vietato("Solo il pilota della sessione può confermarla.");
  if (s.stato === "confermata") return { sessione: s.id, stato: "confermata" };
  if (s.stato !== "allocata" && s.stato !== "svolta")
    throw err.regola("non_confermabile", "Questa sessione non si può confermare nello stato in cui si trova.", "Controlla lo stato della sessione.");
  if (s.fine.getTime() > p.ora.getTime())
    throw err.regola("sessione_non_finita", "La sessione non è ancora finita.", "Potrai confermarla al termine.");
  await confermaInterna(tx, s, p.ora, p.regole, "pilota");
  return { sessione: s.id, stato: "confermata" };
}

/* Conferma automatica: fine + 72 ore, salvo contestazione aperta. */
export async function confermaScadute(tx: Tx, ora: Date, regole: Regole) {
  const r = await tx.query(
    `select * from sessione where stato in ('allocata','svolta')
        and fine + make_interval(hours => $2) <= $1 for update skip locked`,
    [ora, regole.confermaAutomaticaOre]);
  for (const s of r.rows) await confermaInterna(tx, s, ora, regole, "automatica");
  return r.rows.map((s) => s.id as string);
}

export const statiAttivi = ATTIVE;
