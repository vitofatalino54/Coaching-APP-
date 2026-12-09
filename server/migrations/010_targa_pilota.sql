-- Targa del pilota (numero di gara e colore della banda) salvata sul server,
-- così il coach vede la stessa targa che il pilota ha scelto.
alter table profilo_pilota add column numero text check (numero ~ '^[0-9]{1,2}$');
alter table profilo_pilota add column banda text check (banda ~ '^#[0-9A-Fa-f]{6}$');
