-- Esito dell'invio di una notifica ("inviata", "scaduta", "senza_servizio"…)
alter table notifica add column esito text;
create index notifica_da_inviare on notifica (creata_il) where inviata_il is null;
-- elenco conversazioni del coach
create index messaggio_per_coach on messaggio (coach_id, id desc);
