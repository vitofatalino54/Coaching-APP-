/* Testi delle email automatiche (elenco approvato il 16/12/2026).
   La parola chiave di ogni email è nel commento: è quella usata con il
   titolare. Le condizioni di invio sono in jobs/automatiche.ts. */
import type { Messaggio } from "./modello.js";

export type Ctx = { nome: string; en: boolean; appUrl: string; stopUrl?: string; dati: any; fuso: string };

const euro = (cents: number, en: boolean) =>
  new Intl.NumberFormat(en ? "en-IE" : "it-IT", { style: "currency", currency: "EUR" }).format(cents / 100);
const giorno = (iso: string, fuso: string, en: boolean) =>
  new Intl.DateTimeFormat(en ? "en-GB" : "it-IT", { timeZone: fuso, day: "numeric", month: "long" }).format(new Date(iso));
const ore = (n: number, en: boolean) => en ? `${n} hour${n === 1 ? "" : "s"}` : `${n} or${n === 1 ? "a" : "e"}`;

type Fn = (c: Ctx) => Omit<Messaggio, "genere" | "stopUrl">;

export const TESTI: Record<string, { genere: "invito" | "servizio"; fn: Fn }> = {
  /* PROFILO */
  inv_profilo: { genere: "invito", fn: ({ nome, en, appUrl }) => en ? {
    oggetto: "Complete your Driver Card", etichetta: "Your profile", titolo: "Complete your Driver Card", saluto: `Hi ${nome},`,
    paragrafi: ["you're only missing your Driver Card: car, tracks, goals and current level. It takes 3 minutes.",
      "This way your coach knows you before the first session and you don't waste time starting from scratch."],
    pulsante: { testo: "Complete the card", url: appUrl },
  } : {
    oggetto: "Completa la tua Scheda Pilota", etichetta: "Il tuo profilo", titolo: "Completa la tua Scheda Pilota", saluto: `Ciao ${nome},`,
    paragrafi: ["ti manca solo la Scheda Pilota: auto, piste, obiettivi e livello attuale. Bastano 3 minuti.",
      "Così il coach ti conosce già prima della prima sessione e non perdete tempo a spiegare da zero."],
    pulsante: { testo: "Completa la scheda", url: appUrl },
  } },

  /* PRIMO COACH */
  inv_primo_coach: { genere: "invito", fn: ({ nome, en, appUrl }) => en ? {
    oggetto: "Find the coach for your next step", etichetta: "Your first coach", titolo: "Pick your coach", saluto: `Hi ${nome},`,
    paragrafi: ["on CORDA you choose a coach by language, car and level, buy a pack of hours and book on their calendar.",
      "Not sure? Write to a coach first: they reply in the chat before you buy."],
    pulsante: { testo: "See the coaches", url: appUrl },
  } : {
    oggetto: "Trova il coach per il tuo prossimo passo", etichetta: "Il primo coach", titolo: "Scegli il tuo coach", saluto: `Ciao ${nome},`,
    paragrafi: ["su CORDA scegli il coach per lingua, auto e livello, compri un pacchetto di ore e prenoti sul suo calendario.",
      "Hai dubbi? Scrivi prima al coach: ti risponde in chat prima che tu compri."],
    pulsante: { testo: "Guarda i coach", url: appUrl },
  } },

  /* ORE FERME */
  inv_ore_ferme: { genere: "invito", fn: ({ nome, en, appUrl, dati }) => en ? {
    oggetto: `You have ${ore(dati.ore, en)} with ${dati.coach} to use`, etichetta: "Your hours", titolo: "Book your next session", saluto: `Hi ${nome},`,
    paragrafi: [`you still have ${ore(dati.ore, en)} with ${dati.coach} and no session booked.`,
      "Progress comes from regular sessions: pick a slot on the calendar, it takes a minute."],
    pulsante: { testo: "Book a session", url: appUrl },
  } : {
    oggetto: `Hai ${ore(dati.ore, en)} da usare con ${dati.coach}`, etichetta: "Le tue ore", titolo: "Prenota la prossima sessione", saluto: `Ciao ${nome},`,
    paragrafi: [`hai ancora ${ore(dati.ore, en)} con ${dati.coach} e nessuna sessione prenotata.`,
      "Si migliora con la costanza: scegli un orario dal calendario, ci vuole un minuto."],
    pulsante: { testo: "Prenota una sessione", url: appUrl },
  } },

  /* RICARICA */
  inv_ricarica: { genere: "invito", fn: ({ nome, en, appUrl, dati }) => en ? {
    oggetto: `Last hour with ${dati.coach}`, etichetta: "Your hours", titolo: "You have 1 hour left", saluto: `Hi ${nome},`,
    paragrafi: [`your pack with ${dati.coach} is almost over: 1 hour left.`,
      "To keep going without a break, buy a new pack now: bigger packs cost less per hour."],
    pulsante: { testo: "Buy more hours", url: appUrl },
  } : {
    oggetto: `Ultima ora con ${dati.coach}`, etichetta: "Le tue ore", titolo: "Ti resta 1 ora", saluto: `Ciao ${nome},`,
    paragrafi: [`il tuo pacchetto con ${dati.coach} sta finendo: ti resta 1 ora.`,
      "Per continuare senza pause compra adesso un nuovo pacchetto: quelli più grandi costano meno all'ora."],
    pulsante: { testo: "Compra altre ore", url: appUrl },
  } },

  /* CI MANCHI */
  inv_ci_manchi: { genere: "invito", fn: ({ nome, en, appUrl }) => en ? {
    oggetto: "Back on track?", etichetta: "We miss you", titolo: "Back on track?", saluto: `Hi ${nome},`,
    paragrafi: ["it's been over a month since your last session. A new season is a good moment to restart.",
      "Your coach still has your notes and your Driver Card: you start from where you left off."],
    pulsante: { testo: "Book a session", url: appUrl },
  } : {
    oggetto: "Torniamo in pista?", etichetta: "Ci manchi", titolo: "Torniamo in pista?", saluto: `Ciao ${nome},`,
    paragrafi: ["è passato più di un mese dall'ultima sessione. Una nuova stagione è il momento giusto per ripartire.",
      "Il coach ha ancora le tue note e la tua Scheda Pilota: riparti da dove eri rimasto."],
    pulsante: { testo: "Prenota una sessione", url: appUrl },
  } },

  /* RECESSO */
  srv_recesso: { genere: "servizio", fn: ({ nome, en, appUrl, dati, fuso }) => en ? {
    oggetto: "3 days left to withdraw from your purchase", etichetta: "Your rights", titolo: "Withdrawal period ends soon", saluto: `Hi ${nome},`,
    paragrafi: [`you bought ${ore(dati.ore_comprate, en)} with ${dati.coach}: the ${dati.giorni}-day withdrawal period ends on ${giorno(dati.fine, fuso, en)}.`,
      `Until then you can get a full refund of the unused hours (${ore(dati.ore, en)} today), service fee included. After that, unused hours can still be refunded, under the rules in the Terms.`],
    pulsante: { testo: "Open your journey", url: appUrl },
  } : {
    oggetto: "Mancano 3 giorni per il recesso dal tuo acquisto", etichetta: "I tuoi diritti", titolo: "Il periodo di recesso sta per finire", saluto: `Ciao ${nome},`,
    paragrafi: [`hai comprato ${ore(dati.ore_comprate, en)} con ${dati.coach}: i ${dati.giorni} giorni di recesso finiscono il ${giorno(dati.fine, fuso, en)}.`,
      `Fino ad allora puoi avere il rimborso pieno delle ore non usate (oggi ${ore(dati.ore, en)}), costo di servizio compreso. Dopo, le ore non usate restano rimborsabili con le regole dei Termini.`],
    pulsante: { testo: "Apri il tuo percorso", url: appUrl },
  } },

  /* BENVENUTO TELE */
  srv_benvenuto_tele: { genere: "servizio", fn: ({ nome, en, appUrl }) => en ? {
    oggetto: "Your CORDA telemetry is active", etichetta: "Telemetry", titolo: "Welcome to CORDA telemetry", saluto: `Hi ${nome},`,
    paragrafi: ["your subscription is active. Three steps to see your first laps:"],
    elenco: ["download the CORDA app for Windows from the Telemetry page", "connect it with the code shown on the site", "drive on iRacing: laps arrive by themselves"],
    pulsante: { testo: "Open Telemetry", url: appUrl },
    dopo: ["You can cancel whenever you want from the same page."],
  } : {
    oggetto: "La tua telemetria CORDA è attiva", etichetta: "Telemetria", titolo: "Benvenuto nella telemetria CORDA", saluto: `Ciao ${nome},`,
    paragrafi: ["il tuo abbonamento è attivo. Tre passi per vedere i primi giri:"],
    elenco: ["scarica l'app CORDA per Windows dalla pagina Telemetria", "collegala con il codice che ti mostra il sito", "guida su iRacing: i giri arrivano da soli"],
    pulsante: { testo: "Apri la Telemetria", url: appUrl },
    dopo: ["Puoi disdire quando vuoi dalla stessa pagina."],
  } },

  /* COLLEGA APP */
  inv_collega_app: { genere: "invito", fn: ({ nome, en, appUrl }) => en ? {
    oggetto: "No laps yet: connect the CORDA app", etichetta: "Telemetry", titolo: "Connect the app in 2 minutes", saluto: `Hi ${nome},`,
    paragrafi: ["your telemetry is active but no session has arrived yet.",
      "Download the app from the Telemetry page, enter the code shown on the site and drive: laps arrive by themselves. If something doesn't work, reply to this email."],
    pulsante: { testo: "Open Telemetry", url: appUrl },
  } : {
    oggetto: "Ancora nessun giro: collega l'app CORDA", etichetta: "Telemetria", titolo: "Collega l'app in 2 minuti", saluto: `Ciao ${nome},`,
    paragrafi: ["la tua telemetria è attiva ma non è ancora arrivata nessuna sessione.",
      "Scarica l'app dalla pagina Telemetria, inserisci il codice che ti mostra il sito e guida: i giri arrivano da soli. Se qualcosa non va, rispondi a questa email."],
    pulsante: { testo: "Apri la Telemetria", url: appUrl },
  } },

  /* CARTA */
  srv_carta: { genere: "servizio", fn: ({ nome, en, appUrl }) => en ? {
    oggetto: "Telemetry payment failed", etichetta: "Payment", titolo: "Update your card", saluto: `Hi ${nome},`,
    paragrafi: ["we couldn't renew your telemetry subscription: the card was declined.",
      "Update it from the Telemetry page to keep your laps and analysis. We'll try again in the next days."],
    pulsante: { testo: "Update the card", url: appUrl },
  } : {
    oggetto: "Pagamento della telemetria non riuscito", etichetta: "Pagamento", titolo: "Aggiorna la tua carta", saluto: `Ciao ${nome},`,
    paragrafi: ["non siamo riusciti a rinnovare il tuo abbonamento alla telemetria: la carta è stata rifiutata.",
      "Aggiornala dalla pagina Telemetria per non perdere giri e analisi. Riproveremo nei prossimi giorni."],
    pulsante: { testo: "Aggiorna la carta", url: appUrl },
  } },

  /* RINNOVO */
  srv_rinnovo: { genere: "servizio", fn: ({ nome, en, appUrl, dati, fuso }) => en ? {
    oggetto: "Your telemetry renews in 3 days", etichetta: "Subscription", titolo: "Renewal reminder", saluto: `Hi ${nome},`,
    paragrafi: [`on ${giorno(dati.fine_periodo, fuso, en)} your telemetry subscription renews automatically: ${euro(dati.prezzo_cents, en)} on your card.`,
      "Nothing to do if you want to continue. To stop, cancel from the Telemetry page before that day."],
    pulsante: { testo: "Manage the subscription", url: appUrl },
  } : {
    oggetto: "La telemetria si rinnova tra 3 giorni", etichetta: "Abbonamento", titolo: "Promemoria di rinnovo", saluto: `Ciao ${nome},`,
    paragrafi: [`il ${giorno(dati.fine_periodo, fuso, en)} il tuo abbonamento alla telemetria si rinnova da solo: ${euro(dati.prezzo_cents, en)} sulla tua carta.`,
      "Se vuoi continuare non devi fare niente. Per fermarlo, disdici dalla pagina Telemetria prima di quel giorno."],
    pulsante: { testo: "Gestisci l'abbonamento", url: appUrl },
  } },

  /* PROFILO COACH */
  inv_profilo_coach: { genere: "invito", fn: ({ nome, en, appUrl, dati }) => {
    const voci: Record<string, [string, string]> = {
      bio: ["una presentazione di almeno 20 caratteri", "a presentation of at least 20 characters"],
      lingue: ["le lingue in cui fai coaching", "the languages you coach in"],
      offerta: ["almeno un pacchetto di ore attivo", "at least one active pack of hours"],
    };
    const manca = (dati.manca as string[]).map((k) => voci[k]?.[en ? 1 : 0]).filter(Boolean) as string[];
    return en ? {
      oggetto: "Drivers can't see you yet", etichetta: "Your coach profile", titolo: "Drivers can't see you yet", saluto: `Hi ${nome},`,
      paragrafi: ["your profile is not shown in the coach list because it's missing:"], elenco: manca,
      pulsante: { testo: "Complete the profile", url: appUrl },
      dopo: ["As soon as it's complete you appear in the list, by yourself."],
    } : {
      oggetto: "I piloti non ti vedono ancora", etichetta: "Il tuo profilo coach", titolo: "I piloti non ti vedono ancora", saluto: `Ciao ${nome},`,
      paragrafi: ["il tuo profilo non compare nell'elenco dei coach perché manca:"], elenco: manca,
      pulsante: { testo: "Completa il profilo", url: appUrl },
      dopo: ["Appena è completo compari nell'elenco, da solo."],
    };
  } },

  /* PAGAMENTI */
  srv_pagamenti: { genere: "servizio", fn: ({ nome, en, appUrl, dati }) => {
    const manca = [
      ...(dati.fiscali ? [] : [en ? "your tax details" : "i dati fiscali"]),
      ...(dati.stripe ? [] : [en ? "the payment verification with Stripe (a few minutes)" : "la verifica dei pagamenti con Stripe (pochi minuti)"]),
    ];
    return en ? {
      oggetto: "Complete your details to get paid", etichetta: "Earnings", titolo: "We can't pay you yet", saluto: `Hi ${nome},`,
      paragrafi: ["to transfer your earnings we still need:"], elenco: manca,
      pulsante: { testo: "Open Earnings", url: appUrl },
      dopo: ["Until it's done your earnings build up but are not transferred."],
    } : {
      oggetto: "Completa i dati per ricevere i compensi", etichetta: "Compensi", titolo: "Non possiamo ancora pagarti", saluto: `Ciao ${nome},`,
      paragrafi: ["per trasferirti i compensi ci mancano ancora:"], elenco: manca,
      pulsante: { testo: "Apri Compensi", url: appUrl },
      dopo: ["Finché non è fatto, i compensi maturano ma non ti vengono trasferiti."],
    };
  } },

  /* AGENDA VUOTA */
  inv_agenda_vuota: { genere: "invito", fn: ({ nome, en, appUrl, dati }) => en ? {
    oggetto: "Your students can't book: open some slots", etichetta: "Your calendar", titolo: "No free slots in the next 2 weeks", saluto: `Hi ${nome},`,
    paragrafi: [`${dati.allievi === 1 ? "1 student has" : `${dati.allievi} students have`} hours to use with you, but your calendar has no free slots in the next 14 days.`,
      "Open a few slots: they'll be able to book right away."],
    pulsante: { testo: "Open the calendar", url: appUrl },
  } : {
    oggetto: "I tuoi allievi non possono prenotare: apri qualche orario", etichetta: "La tua agenda", titolo: "Nessun orario libero nelle prossime 2 settimane", saluto: `Ciao ${nome},`,
    paragrafi: [`${dati.allievi === 1 ? "1 allievo ha" : `${dati.allievi} allievi hanno`} ore da usare con te, ma il tuo calendario non ha orari liberi nei prossimi 14 giorni.`,
      "Apri qualche orario: potranno prenotare subito."],
    pulsante: { testo: "Apri l'agenda", url: appUrl },
  } },

  /* NUOVO ALLIEVO */
  srv_nuovo_allievo: { genere: "servizio", fn: ({ nome, en, appUrl, dati }) => en ? {
    oggetto: dati.primo ? `New student: ${dati.pilota}` : `${dati.pilota} bought more hours`, etichetta: "Students", titolo: dati.primo ? "You have a new student" : "New hours purchased", saluto: `Hi ${nome},`,
    paragrafi: [`${dati.pilota} bought ${ore(dati.ore, en)} with you.`,
      dati.primo ? "Write them a welcome message in the chat and check their Driver Card: a quick hello before the first session makes a difference." : "They'll book on your calendar: keep some slots open."],
    pulsante: { testo: "Open the chat", url: appUrl },
  } : {
    oggetto: dati.primo ? `Nuovo allievo: ${dati.pilota}` : `${dati.pilota} ha comprato altre ore`, etichetta: "Allievi", titolo: dati.primo ? "Hai un nuovo allievo" : "Nuove ore acquistate", saluto: `Ciao ${nome},`,
    paragrafi: [`${dati.pilota} ha comprato ${ore(dati.ore, en)} con te.`,
      dati.primo ? "Scrivigli un messaggio di benvenuto in chat e guarda la sua Scheda Pilota: un saluto prima della prima sessione fa la differenza." : "Prenoterà dal tuo calendario: tieni aperto qualche orario."],
    pulsante: { testo: "Apri la chat", url: appUrl },
  } },

  /* COMPENSO */
  srv_compenso: { genere: "servizio", fn: ({ nome, en, appUrl, dati }) => en ? {
    oggetto: `Payment sent: ${euro(dati.importo_cents, en)}`, etichetta: "Earnings", titolo: "We've sent your earnings", saluto: `Hi ${nome},`,
    paragrafi: [`we transferred ${euro(dati.importo_cents, en)} to your Stripe account. It reaches your bank account in a few working days, depending on your bank.`,
      "The detail of each session is in the Earnings section."],
    pulsante: { testo: "Open Earnings", url: appUrl },
  } : {
    oggetto: `Compenso inviato: ${euro(dati.importo_cents, en)}`, etichetta: "Compensi", titolo: "Ti abbiamo inviato il compenso", saluto: `Ciao ${nome},`,
    paragrafi: [`abbiamo trasferito ${euro(dati.importo_cents, en)} sul tuo conto Stripe. Arriva sul conto in banca in pochi giorni lavorativi, secondo la tua banca.`,
      "Il dettaglio di ogni sessione è nella sezione Compensi."],
    pulsante: { testo: "Apri Compensi", url: appUrl },
  } },
};
