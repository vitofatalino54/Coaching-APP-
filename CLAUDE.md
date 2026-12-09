# CORDA Racing Academy — regole del progetto

Piattaforma che mette in contatto piloti di iRacing e coach: acquisto di pacchetti
di ore, prenotazione delle sessioni, chat, materiali, pagamenti ai coach.

- Sito: https://cordaracingacademy.com (dominio su Cloudflare collegato al sito statico `corda-sito`; resta raggiungibile anche https://corda-sito.onrender.com)
- Front-end: React, tutto in `src/App.tsx`; traduzioni in `src/i18n-en.ts` (la chiave è il testo italiano)
- Server: Fastify + Postgres in `server/`; test con `cd server && npx vitest run`
- Deploy: Render (Blueprint `render.yaml`: `corda-api`, `corda-sito`, `corda-db`)
- Email: Resend, mittente `noreply@cordaracingacademy.com`; contatto `info@cordaracingacademy.com` (inoltro Cloudflare)
- File: Cloudflare R2, bucket `cordafile`

## Regola di gestione: tutto deve funzionare da solo

Chi gestisce CORDA ha già un lavoro a tempo pieno. Obiettivo: **al massimo 30 minuti
di gestione a settimana**. Quindi, per ogni funzione nuova o modificata:

1. **Niente operazioni manuali ricorrenti.** Se qualcosa va fatto più di una volta,
   lo fa un lavoro pianificato (`server/src/jobs/`), non una persona.
2. **Decisioni automatiche con regole chiare**, e l'intervento umano solo per le
   eccezioni (per esempio una contestazione a cui il coach risponde).
3. **Si avvisa solo quando serve.** Nessuna notifica = tutto va bene. Gli allarmi
   arrivano via email solo per guasti o soldi bloccati; il resto finisce nel
   riepilogo settimanale.
4. **L'utente si arrangia da solo**: guida, FAQ e messaggi d'errore che dicono
   cosa fare, così arrivano meno richieste di supporto.
5. Quando si propone un lavoro, dire quanto tempo di gestione costerà ogni settimana.

Il piano e lo stato delle automazioni sono in `docs/PIANO-AUTOMAZIONE.md`: tenerlo aggiornato.

## Regole su soldi e sicurezza (non negoziabili)

- Nessuna chiave segreta nel browser né nel repository: chiavi Stripe, R2, Resend
  e segreti dei webhook stanno solo nelle variabili d'ambiente di Render.
- Mai chiedere segreti in chat: si incollano solo nei campi di Render.
- Tutta la logica dei soldi sta sul server. Il front-end chiede e mostra; il client
  manda l'identificativo di un'offerta, mai un prezzo.
- Importi in centesimi interi. Idempotenza su ogni operazione che muove denaro o ore.
- Verifica della firma su ogni webhook; un evento non firmato si rifiuta.
- Log sufficienti a ricostruire una contestazione, senza mai registrare dati di pagamento.
- Stripe resta in sandbox finché non si decide esplicitamente di passare ai pagamenti veri.
- I numeri delle regole (24 ore, 72 ore, 14 giorni, 6%, commissioni) compaiono anche
  nelle pagine legali (`src/legale.tsx`): se cambiano nel server, vanno cambiati lì
  e va aggiornata la versione dei Termini.

## Come lavorare con il titolare

- Rispondere sempre in **italiano**, in modo semplice e passo per passo.
- Usa solo iPhone e iPad: le istruzioni devono funzionare da Safari su questi dispositivi.
- Dopo ogni modifica pubblicata: ricordare **Render → Blueprints → CORDA → Manual sync**.
- Verificare le modifiche visive con screenshot su iPhone e iPad prima di consegnarle.
