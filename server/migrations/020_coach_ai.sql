-- ── Coach AI ──────────────────────────────────────────────────────────
-- Debrief automatico di ogni sessione di telemetria, compiti del coach
-- misurati sui giri, domande al Coach AI e quanto costano.

-- compiti del coach: si possono misurare con la telemetria
--   frenata: punto di frenata entro `soglia` m da quello del coach, nella curva `curva`
--   minima:  velocità minima non più bassa di `soglia` km/h rispetto al coach
--   gas:     gas pieno non più di `soglia` m dopo il coach
--   costanza: giri validi entro `soglia` secondi dal migliore
--   libero:  solo testo (come prima)
alter table compito
  add column tipo text not null default 'libero' check (tipo in ('libero', 'frenata', 'minima', 'gas', 'costanza')),
  add column curva text check (length(curva) <= 20),
  add column soglia numeric(8,3) check (soglia >= 0 and soglia <= 1000),
  add column pista_id integer,
  add column auto_id integer,
  add column pista text check (length(pista) <= 120),
  add column auto text check (length(auto) <= 120);

-- debrief di una sessione: misure (codice) e testo (AI o automatico).
-- `firma` cambia quando cambiano il riferimento del coach o i compiti:
-- allora il debrief si rifà da solo alla prossima apertura.
create table coach_debrief (
  sessione_id  uuid not null references tele_sessione(id) on delete cascade,
  lingua       text not null check (lingua in ('it', 'en', 'es', 'fr')),
  firma        text not null,
  misure       jsonb not null,
  testo        jsonb not null,
  fonte        text not null check (fonte in ('ai', 'automatico')),
  creato_il    timestamptz not null default now(),
  primary key (sessione_id, lingua)
);

-- domande al Coach AI su una sessione e risposte
create table coach_messaggio (
  id           bigint generated always as identity primary key,
  sessione_id  uuid not null references tele_sessione(id) on delete cascade,
  utente_id    uuid not null references utente(id),
  ruolo        text not null check (ruolo in ('pilota', 'ai')),
  testo        text not null check (length(testo) between 1 and 4000),
  creato_il    timestamptz not null default now()
);
create index on coach_messaggio (sessione_id, id);
create index on coach_messaggio (utente_id, creato_il) where ruolo = 'pilota';

-- ogni chiamata al modello: token e costo in milionesimi di dollaro.
-- Serve al riepilogo settimanale e a tenere il costo sotto controllo.
create table coach_uso (
  id           bigint generated always as identity primary key,
  utente_id    uuid references utente(id),
  tipo         text not null check (tipo in ('debrief', 'domanda')),
  modello      text not null,
  input        integer not null,
  output       integer not null,
  cache_scritti integer not null default 0,
  cache_letti  integer not null default 0,
  costo_micro  bigint not null,
  creato_il    timestamptz not null default now()
);
create index on coach_uso (creato_il);
