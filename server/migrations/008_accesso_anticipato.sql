-- Accesso anticipato: i coach si registrano senza dati fiscali (li danno al
-- lancio, prima della verifica dei pagamenti); i visitatori lasciano l'email
-- per essere avvisati quando aprono le prenotazioni.
alter table profilo_coach alter column nome_fiscale drop not null;
alter table profilo_coach alter column codice_fiscale drop not null;
alter table profilo_coach alter column indirizzo drop not null;
alter table profilo_coach alter column paese drop not null;

create table lista_attesa (
  id          bigint generated always as identity primary key,
  email       citext not null unique,
  lingua      text not null default 'it' check (lingua in ('it','en')),
  coach_id    uuid references utente(id) on delete set null,
  creato_il   timestamptz not null default now(),
  avvisato_il timestamptz
);
create index lista_attesa_da_avvisare on lista_attesa (creato_il) where avvisato_il is null;
