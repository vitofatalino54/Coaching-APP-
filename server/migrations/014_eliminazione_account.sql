-- Cancellazione dell'account (dal profilo o dall'amministratore).
-- I dati personali si cancellano; le righe che servono alla contabilità
-- (acquisti, sessioni, registro dei movimenti) restano, legate a un utente
-- anonimo. Il profilo coach chiuso non compare più da nessuna parte.
alter table utente add column eliminato_il timestamptz;
alter table profilo_coach drop constraint if exists profilo_coach_candidatura_check;
alter table profilo_coach add constraint profilo_coach_candidatura_check
  check (candidatura in ('in_attesa','approvata','respinta','chiusa'));
