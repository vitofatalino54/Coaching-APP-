/* Invio delle notifiche via email (servizio Resend, https://resend.com).
   Le notifiche nascono nel database (recupero password, promemoria, avviso
   di conferma automatica) e partono da qui. Senza RESEND_API_KEY restano in
   coda: nessuna email inventata, nessun errore.
   Il link di recupero contiene un token: dopo l'invio (o alla scadenza) il
   token viene tolto dalla notifica, così non resta in chiaro nel database. */
import type { Db } from "../db.js";

import { EMAIL_INFO, impagina, type Composta, type Messaggio } from "./modello.js";
import { TESTI } from "./testi-automatici.js";

export type Email = { a: string; oggetto: string; testo: string; html?: string };
export type Inviatore = (e: Email) => Promise<void>;

/* Le risposte dei clienti arrivano a info@ (inoltro Cloudflare), non al noreply. */
export function inviatoreResend(apiKey: string, mittente: string): Inviatore {
  return async (e) => {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: mittente, to: [e.a], reply_to: EMAIL_INFO, subject: e.oggetto, text: e.testo, ...(e.html ? { html: e.html } : {}) }),
    });
    if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
  };
}

const DURATA_LINK_MIN = 60;

function quando(iso: string, fuso: string, lingua: string) {
  return new Intl.DateTimeFormat(lingua === "it" ? "it-IT" : "en-GB", {
    timeZone: fuso, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit",
  }).format(new Date(iso));
}

/* Link per smettere di ricevere gli inviti: pagina del sito che chiede conferma. */
export const linkStop = (appUrl: string, token?: string | null) => token ? `${appUrl.replace(/\/$/, "")}/?promemoria=${encodeURIComponent(token)}` : undefined;

/* Testo di ogni tipo di notifica, in italiano o inglese secondo l'utente,
   impaginato con il modello grafico (email/modello.ts). */
export function componi(n: { tipo: string; dati: any; nome: string; lingua: string; fuso: string; coach?: string; stop_token?: string | null }, appUrl: string): Composta | null {
  const en = n.lingua !== "it"; // es e fr ricevono l'inglese
  const m = messaggio(n, appUrl, en);
  return m ? impagina(m, n.lingua, appUrl) : null;
}

function messaggio(n: { tipo: string; dati: any; nome: string; lingua: string; fuso: string; coach?: string; stop_token?: string | null }, appUrl: string, en: boolean): Messaggio | null {
  const saluto = en ? `Hi ${n.nome},` : `Ciao ${n.nome},`;
  const auto = TESTI[n.tipo];
  if (auto) {
    const stopUrl = auto.genere === "invito" ? linkStop(appUrl, n.stop_token) : undefined;
    return { ...auto.fn({ nome: n.nome, en, appUrl, dati: n.dati, fuso: n.fuso }), genere: auto.genere, stopUrl };
  }
  switch (n.tipo) {
    case "recupero_password": {
      const link = `${appUrl}/?reimposta=${encodeURIComponent(n.dati.token)}`;
      return en
        ? { genere: "servizio", oggetto: "Reset your CORDA Racing Academy password", etichetta: "Your account", titolo: "Choose a new password", saluto,
            paragrafi: [`open this link to choose a new password. It's valid for ${DURATA_LINK_MIN} minutes.`],
            pulsante: { testo: "Choose a new password", url: link },
            dopo: ["If you didn't ask for it, ignore this email: your password stays the same."] }
        : { genere: "servizio", oggetto: "Reimposta la password di CORDA Racing Academy", etichetta: "Il tuo account", titolo: "Scegli una nuova password", saluto,
            paragrafi: [`apri questo link per scegliere una nuova password. Vale ${DURATA_LINK_MIN} minuti.`],
            pulsante: { testo: "Scegli la nuova password", url: link },
            dopo: ["Se non l'hai chiesto tu, ignora questa email: la password resta quella di prima."] };
    }
    case "promemoria_sessione": {
      const q = quando(n.dati.inizio, n.fuso, n.lingua);
      const tra = n.dati.ore_prima === 1 ? (en ? "in one hour" : "tra un'ora") : (en ? "tomorrow" : "domani");
      return en
        ? { genere: "servizio", oggetto: `Your session with ${n.coach} is ${tra}`, etichetta: "Reminder", titolo: `Session ${tra}`, saluto,
            paragrafi: [`reminder: your coaching session with ${n.coach} is on ${q}.`],
            pulsante: { testo: "Open your journey", url: appUrl } }
        : { genere: "servizio", oggetto: `La tua sessione con ${n.coach} è ${tra}`, etichetta: "Promemoria", titolo: `Sessione ${tra}`, saluto,
            paragrafi: [`promemoria: la tua sessione di coaching con ${n.coach} è ${q}.`],
            pulsante: { testo: "Apri il tuo percorso", url: appUrl } };
    }
    case "avviso_conferma": {
      const q = quando(n.dati.scade_il, n.fuso, n.lingua);
      return en
        ? { genere: "servizio", oggetto: "Confirm your session", etichetta: "Your session", titolo: "How did the session go?", saluto,
            paragrafi: [`please confirm your last session with ${n.coach}, or report a problem. If you do nothing, it will be confirmed automatically on ${q} and the coach will be paid.`],
            pulsante: { testo: "Confirm the session", url: appUrl } }
        : { genere: "servizio", oggetto: "Conferma la tua sessione", etichetta: "La tua sessione", titolo: "Com'è andata la sessione?", saluto,
            paragrafi: [`conferma l'ultima sessione con ${n.coach}, oppure segnala un problema. Se non fai niente, si conferma da sola ${q} e il coach viene pagato.`],
            pulsante: { testo: "Conferma la sessione", url: appUrl } };
    }
    case "nuova_registrazione": {
      // solo per gli amministratori, sempre in italiano
      const d = n.dati;
      const come = d.ruolo === "coach" ? "coach" : "pilota";
      return { genere: "admin", oggetto: `CORDA: nuovo ${come} — ${d.nome}`, etichetta: "Nuova registrazione", titolo: `Nuovo ${come}: ${d.nome}`, saluto: "Ciao,",
        paragrafi: [`si è registrato ${d.nome} (${d.email}) come ${come}.`, "Ora su CORDA ci sono:"],
        elenco: [`piloti: ${d.piloti}`, `coach: ${d.coach}`, `persone in lista d'attesa: ${d.attesa}`],
        pulsante: { testo: "Apri CORDA", url: appUrl },
        dopo: ["Per non ricevere più questi avvisi: su Render metti AVVISO_REGISTRAZIONI su false."] };
    }
    case "lancio_coach":
      return en
        ? { genere: "servizio", oggetto: "CORDA Racing Academy is open: activate payments", etichetta: "We're open", titolo: "Activate your payments", saluto,
            paragrafi: ["bookings are open: drivers can now buy hours with you. To get paid, open the Earnings section, enter your tax details and complete the payment verification with Stripe (it takes a few minutes)."],
            pulsante: { testo: "Open Earnings", url: appUrl },
            dopo: ["Until it's done your earnings build up but are not transferred."] }
        : { genere: "servizio", oggetto: "CORDA Racing Academy è aperta: attiva i pagamenti", etichetta: "Siamo aperti", titolo: "Attiva i pagamenti", saluto,
            paragrafi: ["le prenotazioni sono aperte: i piloti possono comprare le ore con te. Per ricevere i compensi apri la sezione Compensi, inserisci i dati fiscali e completa la verifica dei pagamenti con Stripe (bastano pochi minuti)."],
            pulsante: { testo: "Apri Compensi", url: appUrl },
            dopo: ["Finché non è fatta, i compensi maturano ma non ti vengono trasferiti."] };
    default:
      return null;
  }
}

/* Spedisce le notifiche in coda. Più esecuzioni in parallelo non mandano due
   volte la stessa email (righe bloccate con "skip locked"). */
export async function inviaNotifiche(db: Db, invia: Inviatore | null, appUrl: string, limite = 50) {
  // link di recupero scaduti: via il token, non si mandano più
  await db.query(
    `update notifica set dati = dati - 'token', inviata_il = now(), esito = 'scaduta'
      where inviata_il is null and tipo = 'recupero_password' and creata_il < now() - make_interval(mins => $1)`, [DURATA_LINK_MIN]);
  if (!invia) {
    const r = await db.query("select count(*)::int as n from notifica where inviata_il is null");
    return { inviate: 0, in_coda: r.rows[0].n, servizio: "assente" };
  }
  // inviti rimasti in coda più di un giorno (per esempio Resend fermo): non
  // si mandano più, la situazione può essere cambiata. Il lavoro li rifà se serve.
  await db.query(
    `update notifica set inviata_il = now(), esito = 'scaduta'
      where inviata_il is null and tipo like 'inv\\_%' and creata_il < now() - interval '1 day'`);
  let inviate = 0, fallite = 0;
  const c = await db.connect();
  try {
    await c.query("begin");
    inviate += await registrazioniRaggruppate(c, invia, appUrl);
    // prima le email urgenti (password), poi le altre in ordine di arrivo
    const r = await c.query(
      `select n.id, n.tipo, n.dati, u.email, u.nome, u.lingua, u.fuso, u.token_promemoria as stop_token,
              (select cu.nome from sessione s join utente cu on cu.id = s.coach_id where s.id = (n.dati->>'sessione')::uuid) as coach
         from notifica n join utente u on u.id = n.utente_id
        where n.inviata_il is null and n.tipo <> 'nuova_registrazione'
        order by (n.tipo = 'recupero_password') desc, n.creata_il limit $1 for update of n skip locked`, [limite]);
    for (const n of r.rows) {
      const m = componi(n, appUrl);
      if (!m) { await c.query("update notifica set inviata_il = now(), esito = 'tipo_sconosciuto' where id = $1", [n.id]); continue; }
      try {
        await invia({ a: n.email, ...m });
        await c.query("update notifica set dati = dati - 'token', inviata_il = now(), esito = 'inviata' where id = $1", [n.id]);
        inviate++;
      } catch (e) {
        // resta in coda per il prossimo giro; nei log solo il tipo, mai l'indirizzo
        console.error(`email ${n.tipo} non inviata: ${(e as Error).message}`);
        fallite++;
      }
    }
    await c.query("commit");
  } catch (e) {
    await c.query("rollback"); throw e;
  } finally { c.release(); }
  return { inviate, fallite };
}

/* Avvisi di nuova registrazione agli amministratori: al massimo un'email
   all'ora per amministratore, con l'elenco di tutti gli iscritti nel
   frattempo. Così un'ondata di registrazioni non consuma il limite di invio
   giornaliero (che serve anche alle email di recupero password). */
const ORA_AVVISI_MIN = 60;
async function registrazioniRaggruppate(c: any, invia: Inviatore, appUrl: string) {
  const adm = await c.query(
    `select n.utente_id, u.email, array_agg(n.id order by n.creata_il) as ids, json_agg(n.dati order by n.creata_il) as dati
       from notifica n join utente u on u.id = n.utente_id
      where n.inviata_il is null and n.tipo = 'nuova_registrazione'
        and not exists (select 1 from notifica v where v.utente_id = n.utente_id and v.tipo = 'nuova_registrazione'
                          and v.esito = 'inviata' and v.inviata_il > now() - make_interval(mins => $1))
      group by n.utente_id, u.email`, [ORA_AVVISI_MIN]);
  let inviate = 0;
  for (const a of adm.rows) {
    const m = componiRegistrazioni(a.dati, appUrl);
    try {
      await invia({ a: a.email, ...m });
      await c.query("update notifica set inviata_il = now(), esito = 'inviata' where id = any($1)", [a.ids]);
      inviate++;
    } catch (e) {
      console.error(`email nuova_registrazione non inviata: ${(e as Error).message}`);
    }
  }
  return inviate;
}

export function componiRegistrazioni(dati: any[], appUrl: string) {
  if (dati.length === 1) return componi({ tipo: "nuova_registrazione", dati: dati[0], nome: "", lingua: "it", fuso: "Europe/Rome" }, appUrl)!;
  const ultimo = dati[dati.length - 1];
  const righe = dati.slice(0, 50).map((d) => `${d.nome} (${d.email}) come ${d.ruolo === "coach" ? "coach" : "pilota"}`);
  if (dati.length > 50) righe.push(`… e altri ${dati.length - 50}`);
  const coach = dati.filter((d) => d.ruolo === "coach").length;
  return impagina({ genere: "admin", oggetto: `CORDA: ${dati.length} nuove registrazioni (${coach} coach, ${dati.length - coach} piloti)`,
    etichetta: "Nuove registrazioni", titolo: `${dati.length} nuove registrazioni`, saluto: "Ciao,",
    paragrafi: ["nell'ultima ora si sono registrati:"], elenco: righe,
    pulsante: { testo: "Apri CORDA", url: appUrl },
    dopo: [`Ora su CORDA ci sono: piloti ${ultimo.piloti}, coach ${ultimo.coach}, persone in lista d'attesa ${ultimo.attesa}.`,
      "Quando arrivano tante registrazioni ti mandiamo un'email all'ora con l'elenco, non una per persona.",
      "Per non ricevere più questi avvisi: su Render metti AVVISO_REGISTRAZIONI su false."] }, "it", appUrl);
}
