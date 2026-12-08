-- accettazione di Termini e Privacy: quale versione e quando
alter table utente add column termini_versione text;
alter table utente add column termini_accettati_il timestamptz;
