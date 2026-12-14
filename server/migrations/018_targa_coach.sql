-- Targa del coach (numero di gara e colore della banda), come quella del
-- pilota: il coach la sceglie dal profilo e i piloti la vedono nell'elenco.
-- null = predefiniti (numero ricavato dall'id, banda della categoria).
alter table profilo_coach add column numero text check (numero ~ '^[0-9]{1,2}$');
alter table profilo_coach add column banda text check (banda ~ '^#[0-9A-Fa-f]{6}$');
