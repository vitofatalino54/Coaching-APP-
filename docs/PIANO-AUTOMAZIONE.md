# Piano di automazione della gestione

Obiettivo: CORDA Racing Academy deve richiedere **al massimo 30 minuti di gestione a
settimana**. Vedi la regola in `CLAUDE.md`.

Ultimo aggiornamento: 9 dicembre 2026

## Già automatico

| Attività | Come funziona | Dove |
|---|---|---|
| Conferma delle sessioni | Si confermano da sole 72 ore dopo la fine, salvo contestazione | `server/src/jobs/lavori.ts` |
| Promemoria ai piloti | Email 24 ore e 1 ora prima della sessione | `server/src/jobs/lavori.ts` |
| Pagamenti ai coach | Trasferimento Stripe dopo la conferma | `server/src/domain/liquidazioni.ts` |
| Dati di pagamento dei coach | Il coach inserisce chi è, indirizzo e IBAN in un modulo dentro CORDA (modulo incorporato di Stripe, grafica CORDA, nessun account Stripe da creare). Serve `STRIPE_PUBLISHABLE_KEY` (pk_test_…) su Render; se manca o il modulo non si carica, si usa la pagina di Stripe. Gestione: 0 minuti a settimana | `src/App.tsx` (ModuloPagamentiCoach), `POST /api/coach-area/stripe/sessione` |
| Rimborsi sulla carta | Partono subito; se falliscono si ritentano | `server/src/jobs/lavori.ts` |
| Approvazione dei coach | Automatica (`APPROVAZIONE_AUTOMATICA_COACH=true`) | `render.yaml` |
| Email del sito | Resend, dominio verificato, DMARC attivo | `server/src/email/` |
| Inoltro di info@ | Cloudflare Email Routing verso la casella del titolare | Cloudflare |
| Riepilogo settimanale | Email il lunedì mattina agli indirizzi di `ADMIN_EMAILS`: coach e piloti nuovi, profili completi, lista d'attesa, sessioni, contestazioni e segnalazioni aperte, lavori in errore | `server/src/jobs/comunicazioni.ts` |
| Accesso anticipato | `ACCESSO_ANTICIPATO=true`: coach registrati con nome, email e password; acquisti chiusi; lista d'attesa per i piloti | `render.yaml`, `server/src/http/app.ts` |
| Avviso nuove registrazioni | Email agli amministratori a ogni nuovo pilota o coach, con i totali del momento. Si spegne con `AVVISO_REGISTRAZIONI=false` (quando gli iscritti diventano tanti basta il riepilogo del lunedì) | `server/src/jobs/comunicazioni.ts` |
| Email automatiche | 15 email (approvate il 16/12/2026) messe in coda dal lavoro `automatiche` ogni 15 minuti: vedi la sezione qui sotto | `server/src/jobs/automatiche.ts` |
| Email di lancio | Quando `ACCESSO_ANTICIPATO` passa a `false`: un'email sola a chi è in lista d'attesa e ai coach l'invito a dare i dati fiscali e fare la verifica Stripe | `server/src/jobs/comunicazioni.ts` |

## Da fare, in ordine

| # | Attività | Proposta | Chi | Tempo di gestione dopo |
|---|---|---|---|---|
| 1 | **Database** | Passare `corda-db` a un piano a pagamento con backup automatici (il piano gratuito scade dopo 30 giorni) | Titolare, con guida | 0 |
| 2 | ~~Riepilogo settimanale~~ | Fatto (vedi sopra). Da aggiungere gli incassi quando i pagamenti sono aperti | Sviluppo | 5 min/settimana |
| 3 | **Allarmi** | Email immediata solo se: il server non risponde, un lavoro pianificato fallisce, un pagamento o un rimborso resta bloccato | Sviluppo | 0 se va tutto bene |
| 4 | **Contestazioni** | Se il coach non risponde entro 48 ore, la contestazione si chiude da sola a favore del pilota; l'admin interviene solo se il coach contesta | Sviluppo | Solo eccezioni |
| 5 | **Contenuti segnalati** | Dopo 3 segnalazioni da persone diverse il contenuto si nasconde da solo; revisione nel riepilogo | Sviluppo | Nel riepilogo |
| 6 | **Caricamenti interrotti** | Pulizia notturna dei file rimasti "in caricamento" da più di 24 ore | Sviluppo | 0 |
| 7 | **Supporto** | Guida e FAQ più complete; avviso anti-aggiramento in chat | Sviluppo | Meno email a info@ |
| 7b | ~~iRating dichiarato e targa~~ | Fatto: il pilota scrive iRating e licenza (il coach li vede come «dichiarato»); numero di gara e banda sono salvati sul server, il coach vede la stessa targa. La foto resta solo sul dispositivo | Sviluppo | 0 |
| 7c | ~~Nazionalità e lingue del coach~~ | Fatto: obbligatorie alla registrazione (codici ISO, elenco fisso di lingue), mostrate su card e scheda coach, filtro «Lingua del coach» nella ricerca. I coach registrati prima vedono un avviso in home finché non le indicano | Sviluppo | 0 |
| 7d | ~~iRating del coach~~ | Fatto: iRating obbligatorio alla registrazione, aggiornabile dal profilo (con data dell'ultimo aggiornamento), ordina l'elenco coach. Le statistiche sull'iRating guadagnato dagli allievi sono spente (`STAT_ALLIEVI = false` in App.tsx) finché iRacing non riapre le API: nessun inserimento manuale dei risultati da parte dei piloti. Avviso in home ai coach senza iRating | Sviluppo | 0 |
| 7e | ~~Vetrina pubblica dei coach~~ | Fatto: pagina senza accesso (`#coach`, rotta `/api/vetrina`) con coach approvati, iRating, lingue, vetture e prezzi; si aggiorna da sola quando un coach viene approvato o cambia profilo | Sviluppo | 0 |
| 7f | ~~Cancellazione dell'account~~ | Fatto: pilota e coach si cancellano da soli dal profilo (password di conferma). Il server blocca finché ci sono sessioni aperte, ore pagate non usate, pagamenti in corso, compensi non trasferiti o allievi con ore; il credito residuo si perde solo se confermato. Dati personali cancellati, contabilità anonima conservata 10 anni, file tolti da R2, email di conferma. L'amministratore può eliminare un account dall'email (area Amministrazione). Il numero di account eliminati compare nel riepilogo settimanale | Sviluppo | 0 |
| 8 | **Verifica dei coach** | Controllo automatico di licenza e iRating via API iRacing, quando iRacing riapre le registrazioni OAuth | Sviluppo | 0 |
| 9 | **Telemetria (abbonamento del pilota)** | Deciso: paga il pilota, il coach la usa gratis. Tre tappe: 1) analisi dei file `.ibt` caricati; 2) app Windows e diretta (video e voce restano su Discord); 3) abbonamento Stripe con rinnovo e blocco automatici. Mockup in `docs/mockup-telemetria/`. Fatto: lettore dei file `.ibt` e analisi (giri, condizioni della pista, curve e punti) in `server/src/telemetria/`, provato su un file vero di Bathurst; lo userà anche l'app. Fatto anche il server (`server/src/http/telemetria.ts`): collegamento dell'app con codice di 6 cifre, invio delle sessioni su R2, chi le vede (pilota, suo coach, riferimento del coach), limiti di spazio (1 GB a testa, 50 sessioni al giorno), pulizia automatica degli invii interrotti (lavoro `telemetria`) e cancellazione con l'account. Fatta l'app per Windows (`app-windows/`): collegamento con il codice, registrazione accesa da sola, invio a fine sessione con nuovi tentativi, avvio con Windows; il file di installazione lo prepara GitHub Actions ("App Windows") a ogni modifica, per ora senza firma. Fatta la pagina Telemetria sul sito (pilota: sessioni, giri, condizioni, "Collega l'app" con codice; coach: sessioni dei suoi allievi e i propri giri), visibile solo agli indirizzi in `TELEMETRIA_EMAILS` su Render (`*` = tutti) e agli admin; link di scaricamento dell'app in `TELEMETRIA_APP_URL`. Fatta la dashboard sui dati veri, provata su un file vero di Monza (tempi identici a iRacing al millesimo): tracce di delta, velocità, gas, freno, marcia e sterzo; mappa della pista; curve trovate da sole con tempo guadagnato o perso e i punti (frenata, picco, attacco, minima, riapertura, gas pieno); confronto con un altro giro o con il giro di riferimento del coach. Un giro è "non valido" solo con un incidente iRacing. Fatta la diretta (app 0.2.0): l'app legge la memoria di iRacing 20 volte al secondo e manda un pacchetto al secondo; il server divide i giri in memoria (niente database, si libera dopo 30 minuti) e il sito mostra "In diretta" con velocità, marcia, pedali, delta, tracce che si disegnano, curve e mappa, al pilota e ai suoi coach. Manca: aggiornamenti automatici dell'app, prova su un PC con iRacing. Da decidere: prova gratuita, togliere la dashboard dal piano Ultra, IVA col commercialista. **Abbonamento fatto (14/12/2026): 6,90 € al mese** (`TELEMETRIA_PREZZO_CENTS` su Render), pagato con Stripe Billing; coach e admin gratis, e gratis anche gli indirizzi in `TELEMETRIA_EMAILS` (togliere `*` per far pagare i piloti). Rinnovo, disdetta (attiva fino a fine mese) e blocco automatici: lo stato arriva dai webhook di Stripe e il lavoro `abbonamenti` lo riallinea ogni giorno. Recesso entro 14 giorni dal primo abbonamento con rimborso completo, dal sito, senza intervento. Senza abbonamento l'app non può mandare sessioni né la diretta. Gli abbonamenti compaiono nei Guadagni CORDA. Gestione: 0 minuti a settimana. Dashboard migliorata: schermo intero, pagina larga sul PC, colori delle due linee scelti dall'utente (ricordati nel browser), giro e confronto in tendina, zoom trascinando sulle tracce, unità di misura accanto ai valori, distacchi nelle curve con 3 decimali, numeri delle curve come in iRacing (tabella `CURVE_PISTE` in `src/App.tsx`: per ora solo Monza; le altre piste mostrano C1, C2… finché non si aggiungono). Microsettori: il giro diviso in 10/20/30/50 tratti uguali, con tempo del giro, del confronto, differenza, migliore della sessione e giro ideale (la somma torna al millesimo con il tempo di iRacing). Settori: di base quelli ufficiali di iRacing (SplitTimeInfo del file), mandati dall'app dalla 0.3.0 e salvati con la sessione; le sessioni vecchie li prendono da un'altra sessione sulla stessa pista (Monza è già in tabella nel sito). Restano a scelta i microsettori uguali. Analisi del giro per curva, settore di iRacing o microsettore (menu «Analizza per»); nell'elenco delle sessioni tipo (test drive, prove libere, qualifica, gara) e condizioni. Schede **Principale / Stile di guida / Assetto** (come nel mockup): cerchio dell'aderenza, forma della frenata, sforzo gomme stimato, costanza su tutti i giri; sospensioni, altezza da terra e gomme (temperature e pressioni registrate dall'app 0.4.0 in poi). Nessuna gestione in più: 0 minuti a settimana. **Indice della pista fatto (16/12/2026)**: nell'elenco delle sessioni e nel dettaglio, per ogni sessione asciutta una percentuale (100% = condizioni più veloci, 0% = più lente) confrontata con le altre sessioni sulla stessa pista e con la stessa auto, badge «⚡ PIÙ VELOCE» / «PIÙ LENTA», simbolo in basso a destra di ogni sessione (fulmine verde da 75% in su, meno grigio tra 31% e 74%, avviso giallo fino al 30%, goccia blu per pista bagnata; la barra ha gli stessi colori), secondi al giro persi per le condizioni, tempo corretto e il «Perché» voce per voce. Regole del titolare: pista più pulita, più fresca (asfalto e aria) e meno umida = più veloce; il vento si mostra ma non conta; pista bagnata fuori dal confronto. Calcolo sul server senza AI (`server/src/telemetria/indice.ts`, costo zero), scalato sulla lunghezza della pista rispetto a Monza. I pesi sono in `PESI`: gommatura 0,6 s a Monza (dato del titolare); temperature e umidità sono stime da tarare con i dati veri. Gestione: 0 minuti a settimana. Non fatto: previsione per la sessione ufficiale di stasera (manca una fonte del meteo delle sessioni). **Nuova vista Principale fatta (16/12/2026)**, come dal mockup approvato: lettura dei valori nel punto scelto (curva, metri, velocità, marcia, delta, gas e freno, spie ABS e TC) sopra i grafici; mappa accanto ai grafici (piccola in alto a destra sul telefono) con il tratto ingrandito evidenziato, il vento (bussola, «qui: contro / a favore / laterale») e «Ingrandisci»: mappa a tutto schermo con zoom fino a 32×, «Segui l'auto» e «Riproduci» a tempo reale. Tratti con ABS (arancio) e TC (azzurro) su velocità, freno, gas e mappa; interruttore km/h | mph ricordato nel browser; «Da … a … m» per ingrandire un tratto preciso; «Grafici più alti». Il TC non esiste nei dati di iRacing: si stima dallo slittamento delle ruote posteriori (posteriori più veloci delle anteriori di oltre il 4% con gas sopra il 30%), calcolato dall'app dalla 0.5.0 in poi; i giri registrati prima non hanno il TC (l'ABS sì). Gestione: 0 minuti a settimana. | Sviluppo | 0 (tappa 1), circa 5 min con la diretta |

## Prezzi e margine (14/12/2026)

- **Costo di servizio del 3%** pagato dal pilota su ogni pacchetto di ore (solo sulla parte pagata con la carta, non sul credito CORDA): compare già nel prezzo mostrato e nel pagamento Stripe come riga a parte. Si restituisce solo con il recesso entro 14 giorni, per la parte di ore non usate. `COSTO_SERVIZIO_BP` su Render (300 = 3%).
- **Trattenuta sui rimborsi in contanti scesa dal 6% al 3%** (`TRATTENUTA_CONTANTI_BP`).
- Termini aggiornati alla versione 2026-12-14. Tutto automatico: 0 minuti a settimana.

## Accesso anticipato (14/12/2026)

- Chi entra la prima volta (pilota o coach) vede una pagina di benvenuto, una sola volta: cosa può fare subito e cosa arriva al lancio.
- Finché `ACCESSO_ANTICIPATO` è `true` su Render: niente acquisto di ore, niente verifica Stripe dei coach, niente abbonamento alla telemetria (il server rifiuta, il sito mostra «Disponibile al lancio»).
- La vetrina mostra solo coach con presentazione, lingue e almeno un pacchetto di ore.
- Al lancio basta mettere `ACCESSO_ANTICIPATO` su `false`: tutto si sblocca da solo e parte l'email a chi era in lista d'attesa. 0 minuti a settimana.

## Email automatiche (16/12/2026)

Tutte le email hanno lo stesso modello grafico (`server/src/email/modello.ts`): logo CORDA, titolo, un pulsante, firma «Il team di CORDA Racing Academy», piè di pagina; versione in solo testo inclusa. Le risposte arrivano a info@. Testi in `server/src/email/testi-automatici.ts`, condizioni in `server/src/jobs/automatiche.ts`.

- Partono solo tra le 9 e le 20 nell'ora della persona; si fermano da sole appena la persona fa quello che chiediamo.
- Inviti (si possono spegnere dal link in fondo all'email, pagina `?promemoria=` del sito): al massimo uno ogni 2 giorni a persona. Un invito rimasto in coda più di un giorno non parte più.
- Email di servizio: arrivano sempre.
- Attive già ora: **PROFILO** (pilota senza Scheda Pilota: dopo 2, 7, 14 giorni) e **PROFILO COACH** (manca presentazione, lingue o pacchetto: dopo 2, 7, 14 giorni).
- Dal lancio (`ACCESSO_ANTICIPATO=false`): PRIMO COACH, ORE FERME, RICARICA, CI MANCHI, COLLEGA APP, AGENDA VUOTA (inviti); RECESSO, BENVENUTO TELE, CARTA, RINNOVO, PAGAMENTI, NUOVO ALLIEVO, COMPENSO (servizio).
- **RECENSIONE non c'è ancora**: il sito non ha le recensioni dei piloti. Si aggiunge quando costruiamo le recensioni.
- Resend gratuito manda 100 email al giorno: gli inviti ne usano al massimo 40 (il resto resta per password e sessioni), gli altri partono il giorno dopo. Con il piano a pagamento di Resend si alza la variabile `INVITI_AL_GIORNO` su Render.
- Gestione: 0 minuti a settimana.

## Coach AI (16/12/2026)

- **Già attivo senza chiave:** per ogni sessione di telemetria il server calcola da solo il debrief
  (distacco dal coach o dal proprio giro ideale, correzione per le condizioni della pista, curve dove
  si perde tempo, costanza) e lo scrive con un testo automatico. I compiti del coach possono essere
  "misurabili" (frenata, velocità minima, gas, costanza): il server conta in quanti giri riescono.
- **Con la chiave:** `ANTHROPIC_API_KEY` su Render (corda-api) accende il testo scritto dall'AI e la
  chat "Chiedi al Coach AI". L'AI può usare solo i numeri calcolati dal server: se ne scrive uno
  diverso il testo viene scartato e si usa quello automatico.
- **Chi lo vede:** `COACH_AI_EMAILS` (`*` = tutti quelli con la telemetria; gli admin sempre).
- **Limiti automatici:** `COACH_AI_DOMANDE_GIORNO` (20), `COACH_AI_DOMANDE_MESE` (100),
  `COACH_AI_SPESA_MESE_USD` (50): oltre il tetto di spesa si torna da soli al testo automatico.
  Modello: `COACH_AI_MODELLO` (predefinito claude-opus-5-5).
- **Controllo:** chiamate e costo del Coach AI compaiono nel riepilogo settimanale.
- **Gestione settimanale: 0 minuti.**
- Da decidere: prezzo/piano del Coach AI, se il debrief automatico resta gratuito per tutti.

## Restano manuali (per scelta)

- Le contestazioni in cui il coach risponde: serve un giudizio.
- Il passaggio di Stripe ai pagamenti veri: una volta sola, con calma.
- La revisione legale dei testi: una volta sola, da un avvocato.
- Dati del titolare nelle pagine legali: inseriti il 13/12/2026 (prestazione occasionale, quindi codice fiscale al posto della P.IVA). Quando si apre la partita IVA basta riempire `piva` in `TITOLARE` (`src/legale.tsx`) e aggiornare la versione dei Termini: una volta sola.
