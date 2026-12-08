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
| Rimborsi sulla carta | Partono subito; se falliscono si ritentano | `server/src/jobs/lavori.ts` |
| Approvazione dei coach | Automatica (`APPROVAZIONE_AUTOMATICA_COACH=true`) | `render.yaml` |
| Email del sito | Resend, dominio verificato, DMARC attivo | `server/src/email/` |
| Inoltro di info@ | Cloudflare Email Routing verso la casella del titolare | Cloudflare |

## Da fare, in ordine

| # | Attività | Proposta | Chi | Tempo di gestione dopo |
|---|---|---|---|---|
| 1 | **Database** | Passare `corda-db` a un piano a pagamento con backup automatici (il piano gratuito scade dopo 30 giorni) | Titolare, con guida | 0 |
| 2 | **Riepilogo settimanale** | Email ogni lunedì all'admin: incassi, nuovi coach e piloti, contestazioni aperte, contenuti segnalati, errori della settimana | Sviluppo | 5 min/settimana |
| 3 | **Allarmi** | Email immediata solo se: il server non risponde, un lavoro pianificato fallisce, un pagamento o un rimborso resta bloccato | Sviluppo | 0 se va tutto bene |
| 4 | **Contestazioni** | Se il coach non risponde entro 48 ore, la contestazione si chiude da sola a favore del pilota; l'admin interviene solo se il coach contesta | Sviluppo | Solo eccezioni |
| 5 | **Contenuti segnalati** | Dopo 3 segnalazioni da persone diverse il contenuto si nasconde da solo; revisione nel riepilogo | Sviluppo | Nel riepilogo |
| 6 | **Caricamenti interrotti** | Pulizia notturna dei file rimasti "in caricamento" da più di 24 ore | Sviluppo | 0 |
| 7 | **Supporto** | Guida e FAQ più complete; avviso anti-aggiramento in chat | Sviluppo | Meno email a info@ |
| 8 | **Verifica dei coach** | Controllo automatico di licenza e iRating via API iRacing, quando iRacing riapre le registrazioni OAuth | Sviluppo | 0 |

## Restano manuali (per scelta)

- Le contestazioni in cui il coach risponde: serve un giudizio.
- Il passaggio di Stripe ai pagamenti veri: una volta sola, con calma.
- La revisione legale dei testi: una volta sola, da un avvocato.
