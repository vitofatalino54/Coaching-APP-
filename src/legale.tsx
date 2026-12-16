/* Pagine legali di CORDA Racing Academy: Termini di servizio, Informativa privacy, Rimborsi
   e cancellazioni, Cookie. Italiano e inglese, scelti con la lingua del sito.

   I numeri (24 ore, 72 ore, 14 giorni, 3% di trattenuta, 3% di costo di
   servizio, 6,90 € di abbonamento, scaglioni di commissione) sono
   quelli che il server applica davvero: server/src/config.ts, render.yaml,
   server/src/domain/sessioni.ts e rimborsi.ts. Se cambiano lì, vanno
   cambiati anche qui, e va aggiornata VERSIONE (e TERMINI_VERSIONE in
   server/src/auth/auth.ts), così chi si registra dopo accetta il testo nuovo.

   I dati del titolare stanno in TITOLARE: finché c'è un campo tra parentesi
   quadre, la pagina mostra l'avviso di bozza. */
import React from "react";
import { linguaCorrente } from "./i18n";

export const VERSIONE = "2026-12-16";

export const TITOLARE = {
  nome: "Vito Fatalino",
  sede: "Via Vincenzo Guerra 5/F, 70015 Noci (BA), Italia",
  cf: "FTLVTI99H25F915Z",
  piva: "", // vuota finché si lavora in prestazione occasionale: si mostra il codice fiscale
  email: "info@cordaracingacademy.com",
  pec: "", // vuota: nessuna PEC
};

const incompleto = () => Object.values(TITOLARE).some((v) => v.startsWith("["));

export type ChiaveDoc = "termini" | "privacy" | "rimborsi" | "cookie";
export const DOCUMENTI: ChiaveDoc[] = ["termini", "privacy", "rimborsi", "cookie"];

/* Un paragrafo è una stringa; una stringa che inizia con "• " è una voce di
   elenco (le voci consecutive diventano un unico elenco). */
type Doc = { titolo: string; breve: string; sezioni: Array<{ h: string; p: string[] }> };

const T = TITOLARE;
const chi = () => `${T.nome}, ${T.sede}, ${T.piva ? `P.IVA ${T.piva}` : `codice fiscale ${T.cf}`}`;
const who = () => `${T.nome}, ${T.sede}, ${T.piva ? `VAT no. ${T.piva}` : `Italian tax code ${T.cf}`}`;

const IT = (): Record<ChiaveDoc, Doc> => ({
  termini: {
    titolo: "Termini di servizio",
    breve: "Termini",
    sezioni: [
      { h: "1. Chi siamo", p: [
        `CORDA Racing Academy (di seguito "CORDA") è una piattaforma online, raggiungibile all'indirizzo cordaracingacademy.com, gestita da ${chi()}. Per qualsiasi comunicazione: ${T.email}.`,
        "Questi Termini regolano l'uso della piattaforma da parte dei piloti (chi acquista ore di coaching) e dei coach (chi le offre). Registrandoti dichiari di averli letti e accettati.",
      ] },
      { h: "2. Cosa fa CORDA", p: [
        "CORDA mette in contatto piloti di simulazione di guida su iRacing con coach indipendenti, e fornisce gli strumenti per acquistare pacchetti di ore, prenotare le sessioni, scambiarsi messaggi e materiali, e tenere traccia dei progressi.",
        "Le sessioni di coaching sono prestate dai coach, che agiscono come professionisti autonomi e non sono dipendenti né agenti di CORDA. Il coach è responsabile del contenuto e della qualità delle proprie sessioni. CORDA incassa il pagamento per conto del coach, trattiene la propria commissione e gli trasferisce il resto.",
        "CORDA non è affiliata, sponsorizzata o approvata da iRacing.com Motorsport Simulations. iRacing è un marchio dei rispettivi titolari.",
      ] },
      { h: "3. Account", p: [
        "Per usare la piattaforma devi avere almeno 18 anni, oppure l'autorizzazione di chi esercita la responsabilità genitoriale, e fornire dati veri. L'account è personale: non cederlo e custodisci la password. Sei responsabile di ciò che avviene con il tuo account.",
        "Puoi eliminare l'account in qualsiasi momento dal tuo profilo (Elimina account), oppure scrivendo a " + T.email + ". Prima vanno chiuse le operazioni in sospeso: sessioni prenotate o da confermare, ore pagate non usate (si possono rimborsare come indicato nella pagina Rimborsi e cancellazioni) e, per i coach, compensi ancora da ricevere e allievi con ore da usare. L'eventuale credito CORDA residuo va perso solo se lo confermi.",
      ] },
      { h: "4. Acquisto di ore e abbonamento alla telemetria", p: [
        "Le ore si acquistano a pacchetti, sempre legati a un coach specifico, al prezzo mostrato prima del pagamento, comprensivo delle imposte se dovute. Il pagamento avviene tramite Stripe; CORDA non vede né conserva i dati della tua carta.",
        "Al prezzo delle ore del coach si aggiunge un costo di servizio di CORDA pari al 3%, che copre il pagamento sicuro e il funzionamento della piattaforma. È sempre compreso nel totale che vedi prima di pagare e non si applica alla parte pagata con credito CORDA. Il coach riceve il prezzo delle sue ore, meno la commissione descritta più avanti. Il costo di servizio si rimborsa se eserciti il recesso nei primi 14 giorni (per la parte delle ore non usate); dopo non si rimborsa.",
        "La telemetria (analisi dei giri di iRacing, app per Windows e diretta) è un abbonamento mensile di 6,90 € per i piloti; per i coach è gratuita. Si rinnova ogni mese finché non lo disdici dalla pagina Telemetria: la disdetta vale dalla fine del mese già pagato e non dà diritto a rimborsi parziali. Entro 14 giorni dal primo abbonamento puoi recedere: l'abbonamento si chiude subito e ti rimborsiamo tutto quello che hai pagato. Se un rinnovo non va a buon fine, Stripe riprova per qualche giorno; poi l'abbonamento si chiude. Le sessioni già caricate restano nel tuo account.",
        "Le ore acquistate restano nel tuo saldo con quel coach finché non le usi o ne chiedi il rimborso. Non si possono trasferire a un altro coach o a un'altra persona. Per ogni coppia pilota–coach il saldo non può superare 100 ore.",
      ] },
      { h: "5. Prenotazioni, spostamenti e cancellazioni", p: [
        "Ogni sessione dura un'ora e si prenota sugli orari che il coach ha aperto nella sua agenda. Il collegamento (per esempio Discord, Zoom o Google Meet) è indicato dal coach.",
        "• Se cancelli con più di 24 ore di anticipo, l'ora torna nel tuo saldo.",
        "• Se cancelli con meno di 24 ore di anticipo, l'ora è considerata usata e viene pagata al coach.",
        "• Puoi spostare una sessione su un altro orario libero. Se la sposti quando mancano meno di 24 ore, le 24 ore continuano a contare dall'orario originale.",
        "• Se è il coach a cancellare, l'ora torna sempre nel tuo saldo.",
      ] },
      { h: "6. Conferma e contestazioni", p: [
        "Dopo la sessione puoi confermarla. Se non lo fai, si conferma da sola 72 ore dopo la fine. Una sessione confermata è definitiva.",
        "Se il coach non si presenta o c'è un problema serio, puoi aprire una contestazione dall'inizio della sessione fino a 72 ore dopo la fine. CORDA esamina il caso; se ti dà ragione, l'ora torna nel tuo saldo e il coach non viene pagato.",
      ] },
      { h: "7. Regole per i coach", p: [
        "Per offrire sessioni il coach completa la candidatura, fornisce i propri dati fiscali e completa la verifica di Stripe necessaria a ricevere i pagamenti. Il coach è responsabile dei propri adempimenti fiscali e previdenziali.",
        "Su ogni ora confermata CORDA trattiene una commissione, calcolata per ciascuna coppia pilota–coach: 15% sulle prime 10 ore, 12% dall'11ª alla 40ª, 8% dalla 41ª in poi. Il compenso viene trasferito sul conto Stripe del coach dopo la conferma della sessione, di norma entro 3 giorni lavorativi.",
        "Il coach si impegna a rispettare gli orari che pubblica, a presentarsi alle sessioni prenotate e a trattare i piloti con correttezza.",
      ] },
      { h: "8. Pagamenti fuori piattaforma", p: [
        "Le sessioni trovate tramite CORDA si pagano su CORDA. Non è consentito proporre o accettare pagamenti diretti (per esempio bonifici, PayPal o contanti) per aggirare la piattaforma. Fuori da CORDA non valgono le tutele su rimborsi, cancellazioni e contestazioni. In caso di violazione CORDA può sospendere o chiudere l'account.",
      ] },
      { h: "9. Contenuti e comportamento", p: [
        "Sei responsabile dei contenuti che pubblichi o carichi (messaggi, post, immagini, file di setup, replay, telemetria). Devono essere tuoi o devi avere il diritto di condividerli, e non devono essere illeciti, offensivi o lesivi dei diritti di altri.",
        "Caricando un contenuto concedi a CORDA il permesso, non esclusivo e gratuito, di conservarlo e mostrarlo alle persone a cui lo rendi visibile, al solo scopo di far funzionare il servizio. I diritti restano tuoi.",
        "Chiunque può segnalare un contenuto con il pulsante Segnala. CORDA può rimuovere i contenuti contrari a questi Termini e, nei casi gravi o ripetuti, sospendere l'account.",
      ] },
      { h: "10. Responsabilità", p: [
        "CORDA si impegna a mantenere il servizio disponibile e sicuro, ma non può garantire che sia sempre privo di interruzioni o errori. CORDA non garantisce un miglioramento dei risultati sportivi, che dipende dall'impegno del pilota.",
        "Nei limiti consentiti dalla legge, CORDA non risponde dei danni indiretti. Nulla in questi Termini limita i diritti che la legge riconosce ai consumatori.",
      ] },
      { h: "11. Modifiche", p: [
        "Possiamo aggiornare questi Termini. Le modifiche importanti verranno comunicate in anticipo via email o sul sito. Gli acquisti già fatti restano regolati dalle condizioni in vigore al momento dell'acquisto.",
      ] },
      { h: "12. Legge applicabile e controversie", p: [
        "Questi Termini sono regolati dalla legge italiana. Se sei un consumatore, è competente il giudice del luogo in cui risiedi, e restano salve le norme inderogabili del tuo paese di residenza.",
        "Per qualsiasi problema scrivici prima a " + T.email + ": cerchiamo di risolvere ogni questione in modo rapido e amichevole. I consumatori residenti nell'Unione europea possono anche rivolgersi a un organismo di risoluzione alternativa delle controversie (ADR).",
      ] },
    ],
  },
  privacy: {
    titolo: "Informativa privacy",
    breve: "Privacy",
    sezioni: [
      { h: "Titolare del trattamento", p: [
        `Il titolare del trattamento è ${chi()}. Contatto: ${T.email}` + (!T.pec ? "." : ` — PEC: ${T.pec}.`),
        "Questa informativa spiega quali dati personali trattiamo quando usi CORDA Racing Academy, perché, e quali sono i tuoi diritti, ai sensi del Regolamento (UE) 2016/679 (GDPR).",
      ] },
      { h: "Quali dati trattiamo", p: [
        "• Dati dell'account: nome, email, password (conservata solo in forma cifrata e non leggibile), lingua e fuso orario.",
        "• Profilo del pilota: categoria, vetture, obiettivi, fasce orarie preferite e le informazioni che scegli di condividere con i coach.",
        "• Profilo del coach: dati pubblici del profilo (presentazione, vetture, iRating indicato dal coach e data dell'ultimo aggiornamento, nazionalità, lingue in cui fa coaching e prezzi, visibili ai piloti e, una volta approvato il profilo, a chiunque visiti la pagina pubblica dei coach, anche senza account) e dati fiscali (nome fiscale, codice fiscale, partita IVA se presente, indirizzo, paese), necessari per i pagamenti. Durante l'accesso anticipato i dati fiscali si chiedono solo al lancio.",
        "• Lista d'attesa: l'email che lasci con «Avvisami all'apertura», usata solo per un'unica email quando aprono le prenotazioni.",
        "• Acquisti, ore, sessioni, cancellazioni, rimborsi e contestazioni.",
        "• Messaggi in chat, note, post, immagini e file caricati sulla piattaforma.",
        "• Telemetria, se la usi: giri di iRacing inviati dall'app (pista, auto, tempi, velocità, pedali, condizioni della pista), i debrief calcolati su quei giri e le domande che fai al Coach AI con le sue risposte.",
        "• Dati tecnici: indirizzo IP e informazioni sulle richieste al server, registrati per la sicurezza e per risolvere i problemi.",
        "Non trattiamo i dati della tua carta di pagamento: li gestisce direttamente Stripe.",
      ] },
      { h: "Perché li trattiamo e su quale base", p: [
        "• Per fornirti il servizio: account, acquisti, prenotazioni, chat, materiali, pagamenti ai coach. Base giuridica: esecuzione del contratto (art. 6.1.b GDPR).",
        "• Per gli obblighi di legge, ad esempio contabili e fiscali. Base giuridica: obbligo legale (art. 6.1.c).",
        "• Per la sicurezza del servizio, la prevenzione degli abusi e la gestione di contestazioni e reclami. Base giuridica: legittimo interesse (art. 6.1.f).",
        "• Per inviarti email di servizio (conferme, promemoria, recupero password). Non inviamo pubblicità senza il tuo consenso.",
        "• Coach AI: per scrivere il debrief delle tue sessioni e rispondere alle tue domande, il server manda a un modello di intelligenza artificiale solo le misure dei giri (tempi, punti di frenata, velocità, condizioni), i compiti del coach e la tua domanda: mai email, dati di pagamento o file. Base giuridica: esecuzione del contratto. Il Coach AI non prende decisioni che ti riguardano: le decisioni restano tue e del tuo coach.",
      ] },
      { h: "Chi vede i tuoi dati", p: [
        "Il coach con cui lavori vede il tuo nome, il tuo profilo da pilota, le sessioni e i messaggi che vi scambiate. Il pilota vede il profilo pubblico del coach. I dati fiscali del coach non sono mostrati ai piloti.",
        "Per far funzionare il servizio ci affidiamo a fornitori che trattano i dati per nostro conto, come responsabili del trattamento:",
        "• Render (hosting del sito e del database, server a Francoforte, UE).",
        "• Stripe (pagamenti, verifica dei coach e trasferimento dei compensi).",
        "• Cloudflare (archiviazione di immagini e file caricati).",
        "• Anthropic (modello di intelligenza artificiale del Coach AI, solo per i dati descritti sopra; secondo i suoi termini commerciali non li usa per addestrare i modelli).",
        "• Il fornitore del servizio email, quando attivo, per le email di servizio.",
        "• Google Fonts, per il carattere tipografico del sito: il browser lo scarica dai server di Google, che ricevono il tuo indirizzo IP.",
        "• YouTube, solo se un coach pubblica un video e tu scegli di guardarlo (usiamo la modalità a privacy avanzata youtube-nocookie.com).",
        "Alcuni di questi fornitori possono trattare dati fuori dall'Unione europea. In tal caso il trasferimento avviene sulla base di una decisione di adeguatezza (EU-US Data Privacy Framework) o delle clausole contrattuali standard approvate dalla Commissione europea.",
        "Non vendiamo i tuoi dati a nessuno.",
      ] },
      { h: "Per quanto tempo li conserviamo", p: [
        "• Dati dell'account e del profilo: finché l'account è attivo. Quando lo elimini cancelliamo subito nome, email, profilo, messaggi che hai scritto, note, compiti e file caricati; i registri contabili restano legati a un identificativo anonimo, come indicato sotto.",
        "• Registri di acquisti, pagamenti, rimborsi e compensi: 10 anni, come richiesto dalla legge (art. 2220 del Codice civile). Per il coach che ha ricevuto compensi conserviamo per lo stesso periodo anche i dati fiscali.",
        "• Dati di sessioni e contestazioni: per il tempo necessario a gestire eventuali reclami, e comunque non oltre i termini di prescrizione.",
        "• File e post eliminati: vengono rimossi dall'archivio; le copie tecniche di sicurezza scadono entro breve tempo.",
        "• Dati tecnici del server: per un periodo limitato, salvo che servano ad accertare un abuso.",
      ] },
      { h: "I tuoi diritti", p: [
        "Puoi chiedere in qualsiasi momento di accedere ai tuoi dati, correggerli, cancellarli, limitarne il trattamento, riceverli in un formato leggibile (portabilità) e opporti ai trattamenti basati sul legittimo interesse. Scrivi a " + T.email + ": rispondiamo entro un mese.",
        "Se ritieni che il trattamento non sia corretto, puoi presentare un reclamo al Garante per la protezione dei dati personali (www.garanteprivacy.it) o all'autorità del tuo paese di residenza.",
      ] },
      { h: "Sicurezza", p: [
        "Le comunicazioni con il sito sono cifrate (HTTPS). Le password sono conservate con un algoritmo di hashing robusto; i file si scaricano solo tramite collegamenti temporanei, validi pochi minuti e riservati a chi ha il permesso di vederli.",
      ] },
      { h: "Minori", p: [
        "Il servizio è rivolto a persone maggiorenni. I minori possono usarlo solo con l'autorizzazione di chi esercita la responsabilità genitoriale.",
      ] },
    ],
  },
  rimborsi: {
    titolo: "Rimborsi e cancellazioni",
    breve: "Rimborsi",
    sezioni: [
      { h: "In breve", p: [
        "• Le ore che non hai ancora usato si possono sempre rimborsare, dal tuo percorso, con il pulsante Rimborso ore non usate.",
        "• Nei primi 14 giorni dall'acquisto ricevi il rimborso pieno delle ore non usate.",
        "• Prima di confermare ti mostriamo sempre l'importo esatto.",
      ] },
      { h: "Diritto di recesso: i primi 14 giorni", p: [
        "Entro 14 giorni dall'acquisto di un pacchetto puoi recedere senza dare spiegazioni. Ti rimborsiamo per intero il valore delle ore non ancora usate, compresa la loro parte di costo di servizio, senza ricalcoli e senza trattenute. Le ore già usate in quei giorni sono servizi già prestati e non sono rimborsabili.",
      ] },
      { h: "Dopo i 14 giorni", p: [
        "Le ore non usate restano rimborsabili. Poiché i pacchetti più grandi hanno un prezzo orario scontato, le ore che hai già usato vengono ricalcolate al prezzo orario del pacchetto che corrisponde al numero di ore effettivamente usate. Il rimborso è la differenza tra quanto hai pagato e il valore così ricalcolato.",
        "Esempio: hai comprato 10 ore a 400 € (40 €/ora) e ne hai usate 3. Se il pacchetto da 1 ora del coach costa 50 €, le 3 ore usate valgono 150 € e ti rimborsiamo 250 €.",
        "Puoi scegliere come ricevere il rimborso:",
        "• Come credito CORDA, senza alcuna trattenuta, da usare per acquisti futuri con qualsiasi coach.",
        "• Sulla carta con cui hai pagato, con una trattenuta del 3% che copre i costi di pagamento e di gestione.",
        "La parte di un acquisto pagata con credito CORDA torna sempre come credito. Dopo i 14 giorni il costo di servizio pagato all'acquisto non si rimborsa.",
      ] },
      { h: "Cancellare o spostare una sessione", p: [
        "• Con più di 24 ore di anticipo: l'ora torna nel tuo saldo.",
        "• Con meno di 24 ore di anticipo: l'ora è considerata usata e viene pagata al coach, che aveva tenuto libero quell'orario per te.",
        "• Puoi spostare una sessione su un altro orario libero del coach. Se la sposti quando mancano meno di 24 ore, le 24 ore continuano a contare dall'orario originale: non si può spostare per evitare la regola.",
        "• Se è il coach a cancellare, l'ora torna sempre nel tuo saldo, a qualsiasi ora lo faccia.",
      ] },
      { h: "Se il coach non si presenta", p: [
        "Dalla sessione puoi segnalare che il coach non si è presentato o aprire una contestazione, dall'orario di inizio fino a 72 ore dopo la fine. L'ora resta bloccata finché CORDA non decide. Se la contestazione viene accolta, l'ora torna nel tuo saldo e il coach non viene pagato.",
        "Se non confermi e non contesti, la sessione si conferma da sola 72 ore dopo la fine e diventa definitiva.",
      ] },
      { h: "Abbonamento alla telemetria", p: [
        "• Disdetta: quando vuoi, dalla pagina Telemetria. Resta attivo fino alla fine del mese già pagato e non si rinnova; il mese in corso non si rimborsa.",
        "• Recesso: entro 14 giorni dal primo abbonamento, con il pulsante Recedi e rimborsa. L'abbonamento si chiude subito e ti rimborsiamo per intero quanto hai pagato, sulla carta.",
      ] },
      { h: "Tempi del rimborso", p: [
        "Il credito CORDA è disponibile subito. Il rimborso sulla carta viene avviato subito e arriva normalmente in 5–10 giorni lavorativi, secondo i tempi della tua banca.",
        "Per qualsiasi dubbio scrivi a " + T.email + ".",
      ] },
    ],
  },
  cookie: {
    titolo: "Cookie e archiviazione locale",
    breve: "Cookie",
    sezioni: [
      { h: "Niente cookie di profilazione", p: [
        "CORDA Racing Academy non usa cookie pubblicitari, di profilazione o di statistica, e non usa strumenti di tracciamento di terze parti. Per questo non ti chiediamo il consenso con un banner.",
      ] },
      { h: "Cosa salviamo sul tuo dispositivo", p: [
        "Usiamo l'archiviazione locale del browser (localStorage) solo per due informazioni tecniche, indispensabili al funzionamento del sito:",
        "• il codice di accesso, per tenerti collegato finché non esci;",
        "• la lingua che hai scelto.",
        "Puoi cancellarle in qualsiasi momento uscendo dall'account o svuotando i dati del sito nelle impostazioni del browser.",
      ] },
      { h: "Servizi di terze parti", p: [
        "• Pagamento: quando paghi vieni portato sulla pagina di Stripe, che usa propri cookie tecnici e antifrode secondo la sua informativa.",
        "• Caratteri tipografici: il carattere del sito viene scaricato da Google Fonts, che riceve il tuo indirizzo IP.",
        "• Video: i video pubblicati dai coach usano la modalità a privacy avanzata di YouTube (youtube-nocookie.com); YouTube può salvare dati sul tuo dispositivo solo quando avvii il video.",
      ] },
    ],
  },
});

const EN = (): Record<ChiaveDoc, Doc> => ({
  termini: {
    titolo: "Terms of service",
    breve: "Terms",
    sezioni: [
      { h: "1. Who we are", p: [
        `CORDA Racing Academy ("CORDA") is an online platform at cordaracingacademy.com, operated by ${who()}. Contact: ${T.email}.`,
        "These Terms govern the use of the platform by drivers (who buy coaching hours) and coaches (who offer them). By signing up you confirm you have read and accepted them. The Italian version prevails in case of discrepancy.",
      ] },
      { h: "2. What CORDA does", p: [
        "CORDA connects iRacing sim racing drivers with independent coaches and provides the tools to buy hour packages, book sessions, exchange messages and materials, and track progress.",
        "Coaching sessions are delivered by the coaches, who act as independent professionals and are not employees or agents of CORDA. Each coach is responsible for the content and quality of their sessions. CORDA collects the payment on the coach's behalf, keeps its commission and transfers the rest to the coach.",
        "CORDA is not affiliated with, sponsored or endorsed by iRacing.com Motorsport Simulations. iRacing is a trademark of its respective owners.",
      ] },
      { h: "3. Account", p: [
        "You must be at least 18, or have the permission of a parent or guardian, and provide accurate information. Your account is personal: do not share it and keep your password safe.",
        "You can delete your account at any time from your profile (Delete account), or by writing to " + T.email + ". Pending matters must be settled first: sessions booked or awaiting confirmation, unused paid hours (refundable as described on the Refunds and cancellations page) and, for coaches, earnings still to be received and students with hours left. Any remaining CORDA credit is lost only if you confirm it.",
      ] },
      { h: "4. Buying hours and the telemetry subscription", p: [
        "Hours are bought in packages, always tied to a specific coach, at the price shown before payment, including taxes where due. Payments are handled by Stripe; CORDA never sees or stores your card details.",
        "A CORDA service fee of 3% is added to the coach's price for the hours. It covers secure payment and running the platform, is always included in the total you see before paying, and does not apply to the part paid with CORDA credit. The coach receives the price of their hours, minus the commission described below. The service fee is refunded if you withdraw within the first 14 days (for the unused hours); after that it is not refunded.",
        "Telemetry (iRacing lap analysis, the Windows app and live view) is a monthly subscription of €6.90 for drivers; it is free for coaches. It renews every month until you cancel it from the Telemetry page: cancellation takes effect at the end of the month already paid, with no partial refunds. Within 14 days of your first subscription you can withdraw: the subscription closes immediately and we refund everything you paid. If a renewal fails, Stripe retries for a few days; then the subscription closes. Sessions already uploaded stay in your account.",
        "Hours stay in your balance with that coach until you use them or ask for a refund. They cannot be moved to another coach or person. Each driver–coach balance is capped at 100 hours.",
      ] },
      { h: "5. Bookings, moves and cancellations", p: [
        "Each session lasts one hour and is booked on slots the coach has opened. The coach provides the call link (e.g. Discord, Zoom or Google Meet).",
        "• Cancel more than 24 hours ahead: the hour goes back to your balance.",
        "• Cancel less than 24 hours ahead: the hour counts as used and the coach is paid.",
        "• You can move a session to another free slot. If you move it with less than 24 hours to go, the 24 hours keep counting from the original time.",
        "• If the coach cancels, the hour always goes back to your balance.",
      ] },
      { h: "6. Confirmation and disputes", p: [
        "After a session you can confirm it; otherwise it confirms itself 72 hours after it ends. Confirmed sessions are final.",
        "If the coach does not show up or there is a serious problem, you can open a dispute from the start of the session until 72 hours after it ends. CORDA reviews it; if upheld, the hour goes back to your balance and the coach is not paid.",
      ] },
      { h: "7. Rules for coaches", p: [
        "To offer sessions a coach completes the application, provides tax details and completes Stripe's verification to receive payouts. Coaches are responsible for their own tax and social-security obligations.",
        "CORDA keeps a commission on each confirmed hour, per driver–coach pair: 15% on the first 10 hours, 12% from the 11th to the 40th, 8% from the 41st. Earnings are transferred to the coach's Stripe account after the session is confirmed, normally within 3 business days.",
        "Coaches commit to honour the slots they publish, attend booked sessions and treat drivers fairly.",
      ] },
      { h: "8. Off-platform payments", p: [
        "Sessions found through CORDA are paid on CORDA. Proposing or accepting direct payments (bank transfer, PayPal, cash…) to bypass the platform is not allowed. Outside CORDA the refund, cancellation and dispute protections do not apply. CORDA may suspend or close accounts that break this rule.",
      ] },
      { h: "9. Content and conduct", p: [
        "You are responsible for what you post or upload (messages, posts, images, setups, replays, telemetry). It must be yours or you must have the right to share it, and must not be unlawful, offensive or infringe others' rights.",
        "By uploading content you give CORDA a free, non-exclusive permission to store it and show it to the people you make it visible to, solely to run the service. You keep your rights.",
        "Anyone can report content with the Report button. CORDA may remove content that breaks these Terms and, for serious or repeated cases, suspend the account.",
      ] },
      { h: "10. Liability", p: [
        "We work to keep the service available and secure but cannot guarantee it will be uninterrupted or error-free. CORDA does not guarantee improved racing results, which depend on the driver's effort.",
        "To the extent permitted by law, CORDA is not liable for indirect damages. Nothing in these Terms limits your statutory rights as a consumer.",
      ] },
      { h: "11. Changes", p: [
        "We may update these Terms. Significant changes will be announced in advance by email or on the site. Past purchases remain governed by the terms in force when they were made.",
      ] },
      { h: "12. Governing law and disputes", p: [
        "These Terms are governed by Italian law. If you are a consumer, the courts of your place of residence have jurisdiction, and the mandatory rules of your country of residence still apply.",
        "Please write to " + T.email + " first: we aim to solve every issue quickly and amicably. EU consumers may also use an alternative dispute resolution (ADR) body.",
      ] },
    ],
  },
  privacy: {
    titolo: "Privacy policy",
    breve: "Privacy",
    sezioni: [
      { h: "Data controller", p: [
        `The data controller is ${who()}. Contact: ${T.email}.`,
        "This policy explains which personal data we process when you use CORDA Racing Academy, why, and what your rights are under Regulation (EU) 2016/679 (GDPR).",
      ] },
      { h: "Data we process", p: [
        "• Account: name, email, password (stored only as a non-reversible hash), language and time zone.",
        "• Driver profile: category, cars, goals, preferred time slots and anything you choose to share with coaches.",
        "• Coach profile: public profile data (bio, cars, iRating entered by the coach and date of its last update, nationality, coaching languages and prices, visible to drivers and, once the profile is approved, to anyone visiting the public coaches page, even without an account) and tax details (legal name, tax code, VAT number if any, address, country), needed for payouts. During early access tax details are only requested at launch.",
        "• Waiting list: the email you leave with “Notify me at launch”, used only for a single email when bookings open.",
        "• Purchases, hours, sessions, cancellations, refunds and disputes.",
        "• Chat messages, notes, posts, images and files uploaded to the platform.",
        "• Telemetry, if you use it: iRacing laps sent by the app (track, car, times, speed, pedals, track conditions), the debriefs computed from those laps and the questions you ask the AI Coach with its answers.",
        "• Technical data: IP address and server request information, logged for security and troubleshooting.",
        "We do not process your card details: Stripe handles them directly.",
      ] },
      { h: "Why and on what legal basis", p: [
        "• To provide the service (account, purchases, bookings, chat, materials, coach payouts): performance of a contract (Art. 6.1.b GDPR).",
        "• To meet legal obligations, e.g. accounting and tax: legal obligation (Art. 6.1.c).",
        "• For security, abuse prevention and handling disputes and complaints: legitimate interest (Art. 6.1.f).",
        "• To send service emails (confirmations, reminders, password recovery). We send no marketing without your consent.",
        "• AI Coach: to write your session debriefs and answer your questions, the server sends an AI model only the lap measurements (times, braking points, speeds, conditions), your coach's tasks and your question: never emails, payment data or files. Legal basis: performance of the contract. The AI Coach makes no decisions about you: decisions stay with you and your coach.",
      ] },
      { h: "Who sees your data", p: [
        "The coach you work with sees your name, driver profile, sessions and your messages. Drivers see the coach's public profile. Coaches' tax details are never shown to drivers.",
        "We rely on providers that process data on our behalf as processors:",
        "• Render (site and database hosting, servers in Frankfurt, EU).",
        "• Stripe (payments, coach verification and payouts).",
        "• Cloudflare (storage of uploaded images and files).",
        "• Anthropic (the AI model behind the AI Coach, only for the data described above; under its commercial terms it does not use it to train models).",
        "• Our email provider, once active, for service emails.",
        "• Google Fonts, for the site typeface: your browser downloads it from Google, which receives your IP address.",
        "• YouTube, only if a coach posts a video and you choose to play it (privacy-enhanced mode, youtube-nocookie.com).",
        "Some providers may process data outside the EU. Transfers rely on an adequacy decision (EU-US Data Privacy Framework) or the European Commission's standard contractual clauses.",
        "We never sell your data.",
      ] },
      { h: "How long we keep it", p: [
        "• Account and profile: while the account is active. When you delete it we immediately erase your name, email, profile, messages you wrote, notes, tasks and uploaded files; accounting records stay linked to an anonymous identifier, as below.",
        "• Purchase, payment, refund and payout records: 10 years, as required by Italian law (Art. 2220 Civil Code). For coaches who received earnings we also keep their tax details for the same period.",
        "• Session and dispute data: as long as needed to handle complaints, and no longer than the limitation period.",
        "• Deleted files and posts are removed from storage; technical backups expire shortly after.",
        "• Server technical data: for a limited period, unless needed to investigate abuse.",
      ] },
      { h: "Your rights", p: [
        "You can ask to access, correct or delete your data, restrict processing, receive it in a portable format and object to processing based on legitimate interest. Write to " + T.email + ": we reply within one month.",
        "You can also lodge a complaint with the Italian Data Protection Authority (www.garanteprivacy.it) or the authority in your country of residence.",
      ] },
      { h: "Security", p: [
        "Connections to the site are encrypted (HTTPS). Passwords are stored with a strong hashing algorithm; files can only be downloaded through temporary links, valid for a few minutes and restricted to people allowed to see them.",
      ] },
      { h: "Minors", p: [
        "The service is intended for adults. Minors may use it only with the permission of a parent or guardian.",
      ] },
    ],
  },
  rimborsi: {
    titolo: "Refunds and cancellations",
    breve: "Refunds",
    sezioni: [
      { h: "In short", p: [
        "• Unused hours can always be refunded, from your progress page, with the Refund unused hours button.",
        "• Within 14 days of purchase you get a full refund of unused hours.",
        "• We always show you the exact amount before you confirm.",
      ] },
      { h: "Right of withdrawal: the first 14 days", p: [
        "Within 14 days of buying a package you can withdraw without giving a reason. We refund the full value of the hours not yet used, including their share of the service fee, with no recalculation and no deduction. Hours already used in that period are services already provided and are not refundable.",
      ] },
      { h: "After 14 days", p: [
        "Unused hours remain refundable. Because larger packages have a discounted hourly price, the hours you already used are repriced at the hourly rate of the package matching the number of hours actually used. The refund is the difference between what you paid and that repriced value.",
        "Example: you bought 10 hours for €400 (€40/hour) and used 3. If the coach's 1-hour package costs €50, the 3 used hours are worth €150 and we refund €250.",
        "You choose how to receive it:",
        "• As CORDA credit, with no fee, usable for future purchases with any coach.",
        "• To the card you paid with, minus a 3% fee covering payment and processing costs.",
        "Any part of a purchase paid with CORDA credit is always returned as credit. After 14 days the service fee paid at purchase is not refunded.",
      ] },
      { h: "Cancelling or moving a session", p: [
        "• More than 24 hours ahead: the hour goes back to your balance.",
        "• Less than 24 hours ahead: the hour counts as used and the coach, who kept that slot for you, is paid.",
        "• You can move a session to another free slot. If you move it with less than 24 hours to go, the 24 hours keep counting from the original time.",
        "• If the coach cancels, the hour always goes back to your balance, whenever they do it.",
      ] },
      { h: "If the coach doesn't show up", p: [
        "From the session you can report a no-show or open a dispute, from the start time until 72 hours after the end. The hour stays on hold until CORDA decides. If upheld, the hour goes back to your balance and the coach is not paid.",
        "If you neither confirm nor dispute, the session confirms itself 72 hours after it ends and becomes final.",
      ] },
      { h: "Telemetry subscription", p: [
        "• Cancellation: whenever you like, from the Telemetry page. It stays active until the end of the month already paid and does not renew; the current month is not refunded.",
        "• Withdrawal: within 14 days of your first subscription, with the Withdraw and refund button. The subscription closes immediately and we refund everything you paid, to your card.",
      ] },
      { h: "Refund timing", p: [
        "CORDA credit is available immediately. Card refunds are started immediately and usually arrive within 5–10 business days, depending on your bank.",
        "Questions? Write to " + T.email + ".",
      ] },
    ],
  },
  cookie: {
    titolo: "Cookies and local storage",
    breve: "Cookies",
    sezioni: [
      { h: "No profiling cookies", p: [
        "CORDA Racing Academy uses no advertising, profiling or analytics cookies and no third-party trackers. That's why we don't show a consent banner.",
      ] },
      { h: "What we store on your device", p: [
        "We use the browser's local storage (localStorage) only for two technical items the site needs to work:",
        "• your sign-in code, to keep you signed in until you sign out;",
        "• your chosen language.",
        "You can remove them at any time by signing out or clearing the site data in your browser settings.",
      ] },
      { h: "Third-party services", p: [
        "• Payments: when you pay you are taken to Stripe's page, which uses its own technical and anti-fraud cookies under its own policy.",
        "• Fonts: the site typeface is downloaded from Google Fonts, which receives your IP address.",
        "• Videos: coach videos use YouTube's privacy-enhanced mode (youtube-nocookie.com); YouTube may store data on your device only once you start the video.",
      ] },
    ],
  },
});

export function documento(k: ChiaveDoc): Doc {
  return (linguaCorrente() === "it" ? IT() : EN())[k];
}

/* Testo in paragrafi ed elenchi. */
function Corpo({ righe }: { righe: string[] }) {
  const blocchi: Array<string | string[]> = [];
  for (const r of righe) {
    if (r.startsWith("• ")) {
      const ultimo = blocchi[blocchi.length - 1];
      if (Array.isArray(ultimo)) ultimo.push(r.slice(2)); else blocchi.push([r.slice(2)]);
    } else blocchi.push(r);
  }
  return <>{blocchi.map((b, i) => Array.isArray(b)
    ? <ul key={i}>{b.map((x, j) => <li key={j}>{x}</li>)}</ul>
    : <p key={i}>{b}</p>)}</>;
}

export function PaginaLegale({ doc, vai, indietro }: { doc: ChiaveDoc; vai: (k: ChiaveDoc) => void; indietro: () => void }) {
  const l = linguaCorrente();
  const en = l !== "it";
  const d = documento(doc);
  const soloInglese = l === "es"
    ? "Los textos legales están disponibles en inglés e italiano."
    : l === "fr"
      ? "Les textes juridiques sont disponibles en anglais et en italien."
      : "";
  return (
    <div className="w colonna legale">
      <button className="indietro" onClick={indietro}>{en ? "← Back" : "← Indietro"}</button>
      <nav className="legaleNav" aria-label={en ? "Legal documents" : "Documenti legali"}>
        {DOCUMENTI.map((k) => (
          <button key={k} data-on={k === doc ? "1" : "0"} aria-current={k === doc ? "page" : undefined} onClick={() => vai(k)}>
            {documento(k).breve}
          </button>
        ))}
      </nav>
      {incompleto() && (
        <div className="notaBox legaleBozza" role="note">
          <p><b>{en ? "Draft." : "Bozza."}</b>{" "}{en
            ? "The operator's details are still missing, and these texts should be reviewed by a lawyer before going live."
            : "Mancano ancora i dati del titolare, e i testi vanno fatti rivedere da un legale prima della pubblicazione."}</p>
        </div>
      )}
      <h1 className="paginaTitolo">{d.titolo}</h1>
      {soloInglese && <p className="nota" lang={l}>{soloInglese}</p>}
      <p className="nota">{en ? "Last updated: " : "Ultimo aggiornamento: "}{new Date(VERSIONE).toLocaleDateString(en ? "en-GB" : "it-IT", { day: "numeric", month: "long", year: "numeric" })}</p>
      {d.sezioni.map((s, i) => (
        <section key={i}>
          <h2>{s.h}</h2>
          <Corpo righe={s.p} />
        </section>
      ))}
    </div>
  );
}

/* Collegamenti a piè di pagina, uguali ovunque. */
export function LinkLegali({ vai }: { vai: (k: ChiaveDoc) => void }) {
  return (
    <nav className="linkLegali" aria-label={linguaCorrente() === "it" ? "Note legali" : "Legal"}>
      {DOCUMENTI.map((k) => (
        <a key={k} href={`#${k}`} onClick={(e) => { e.preventDefault(); vai(k); }}>{documento(k).titolo}</a>
      ))}
    </nav>
  );
}
