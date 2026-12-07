# CORDA — backend

Node + TypeScript (Fastify), PostgreSQL, Stripe in **sola sandbox**.

## Avvio in locale

```bash
cd server
npm install
cp .env.example .env          # compila DATABASE_URL e le chiavi sk_test_…
npm run migrate               # applica le migrazioni (le applica anche npm start)
npm run dev                   # server su http://localhost:3000
```

Webhook in sviluppo, con la CLI di Stripe:

```bash
# eventi "snapshot" (checkout, charge, transfer) → STRIPE_WEBHOOK_SECRET
stripe listen --forward-to localhost:3000/api/webhooks/stripe
# eventi "thin" degli account v2 → STRIPE_WEBHOOK_SECRET_V2
stripe listen --forward-thin-to localhost:3000/api/webhooks/stripe \
  --thin-events 'v2.core.account[requirements].updated,v2.core.account[configuration.recipient].capability_status_updated'
```

Lavori pianificati (da lanciare con lo scheduler dell'hosting, ogni 15 minuti):

```bash
npm run jobs                  # promemoria, conferma automatica, liquidazione, rimborsi in sospeso
```

Test (serve un PostgreSQL con il database `corda_test`; si può cambiare con `TEST_DATABASE_URL`):

```bash
npm test
```

## Front-end collegato

Il sito è lo stesso della demo. Costruito con `VITE_API_URL` legge e scrive
sul server; senza, resta la demo con dati finti (è il link pubblico).

```bash
# dalla radice del progetto
VITE_API_URL=http://localhost:3000 npm run dev      # sito su http://localhost:5173
```

Per provarlo senza chiavi Stripe c'è un server di sviluppo con uno Stripe
finto: il pagamento passa da una pagina locale che manda al server un webhook
firmato, come farebbe Stripe. `--semina` crea un coach approvato con offerte e
agenda e un pilota (credenziali stampate all'avvio).

```bash
cd server
DATABASE_URL=postgres://… APP_URL=http://localhost:5173 CORS_ORIGINS=http://localhost:5173 \
  npx tsx scripts/dev-finto.ts --semina
```

Non parte con `NODE_ENV=production`.

## Regole che il codice garantisce

| Regola | Dove |
|---|---|
| Nessuna chiave nel browser né nel repository; chiavi live rifiutate all'avvio | `src/config.ts` |
| Il client manda l'id dell'offerta, mai un prezzo | `src/domain/acquisti.ts` |
| Importi in centesimi interi, aliquote in punti base | ovunque; `quotaBp` in `src/domain/registro.ts` |
| Idempotenza: intestazione `Idempotency-Key` su ogni operazione che muove ore o denaro; chiavi uniche sulle righe del registro, sui trasferimenti e su Stripe | `src/domain/idempotenza.ts` |
| Firma verificata su ogni webhook, ogni evento trattato una volta | `src/stripe/webhook.ts` |
| Registro in sola aggiunta (il database rifiuta UPDATE/DELETE), con la fotografia delle condizioni su ogni riga | `migrations/001_fondamenta.sql` |
| Offerte storicizzate (il database rifiuta modifiche ai campi economici) | idem |

## Punti aperti da decidere

- **Tetto ore**: implementato come saldo massimo (100 ore su tutti i coach), non come limite mensile.
- **Recesso**: finestra configurabile (`RECESSO_GIORNI`, oggi 14); la forma esatta va chiusa con l'avvocato.
- **Ricalcolo dello sconto**: le ore consumate si pagano alla tariffa oraria del pacchetto più grande con ore ≤ ore consumate; sotto il pacchetto più piccolo, alla tariffa di quello. Da confermare.
- **Account dei coach senza pannello**: con `dashboard: none` e la sola configurazione `recipient`, Stripe impone che CORDA sia responsabile di commissioni e saldi negativi (`losses_collector: application`). In questa combinazione la raccolta dei requisiti di verifica è a carico della piattaforma: l'onboarding resta quello ospitato da Stripe, ma quando i requisiti cambiano è CORDA che deve rimandare il coach al link (il webhook degli account aggiorna lo stato). Va accettata la responsabilità per i saldi negativi nel pannello Connect.
- **Valore dell'ora**: prezzo del pacchetto diviso per le ore, per difetto al centesimo; il resto resta a CORDA ed è scritto nel registro.
