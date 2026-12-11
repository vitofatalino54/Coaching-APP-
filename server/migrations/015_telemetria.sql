-- ── Telemetria: app sul PC del pilota, sessioni divise in giri ─────────
-- I campioni di ogni giro (un punto ogni 2 m, compresso) stanno su R2;
-- qui solo i dati per elencarli, confrontarli e decidere chi li vede.

-- codice di 6 cifre mostrato sul sito e scritto nell'app: vale 10 minuti,
-- una volta sola. Nel database solo l'hash.
create table tele_codice (
  codice_hash  text primary key,
  utente_id    uuid not null references utente(id),
  scade_il     timestamptz not null,
  usato_il     timestamptz,
  creato_il    timestamptz not null default now()
);
create index on tele_codice (utente_id);

-- un PC collegato. Il token dell'app vale finché il pilota non lo scollega.
create table tele_dispositivo (
  id           uuid primary key default gen_random_uuid(),
  utente_id    uuid not null references utente(id),
  token_hash   text not null unique,
  nome         text not null check (length(nome) between 1 and 60),
  versione_app text check (length(versione_app) <= 30),
  creato_il    timestamptz not null default now(),
  usato_il     timestamptz,
  revocato_il  timestamptz
);
create index on tele_dispositivo (utente_id) where revocato_il is null;

create table tele_sessione (
  id            uuid primary key default gen_random_uuid(),
  utente_id     uuid not null references utente(id),
  dispositivo_id uuid references tele_dispositivo(id),
  -- impronta del file registrato: lo stesso file inviato due volte è la stessa sessione
  impronta      text not null check (length(impronta) between 16 and 100),
  pista         text not null check (length(pista) <= 120),
  pista_id      int,
  lunghezza_m   int not null check (lunghezza_m between 0 and 50000),
  auto          text not null check (length(auto) <= 120),
  auto_id       int,
  tipo          text not null default '' check (length(tipo) <= 60),
  gommatura     text not null default '' check (length(gommatura) <= 60),
  iniziata_il   timestamptz,
  stato         text not null default 'in_caricamento' check (stato in ('in_caricamento','pronta')),
  creata_il     timestamptz not null default now(),
  eliminata_il  timestamptz
);
create unique index on tele_sessione (utente_id, impronta) where eliminata_il is null;
create index on tele_sessione (utente_id, iniziata_il desc) where eliminata_il is null;
create index on tele_sessione (pista_id, auto_id) where eliminata_il is null and stato = 'pronta';

create table tele_giro (
  id            uuid primary key default gen_random_uuid(),
  sessione_id   uuid not null references tele_sessione(id) on delete cascade,
  numero        int not null check (numero between 1 and 1000),
  tipo          text not null check (tipo in ('uscita','valido','nonvalido','rientro','incompleto')),
  tempo_ms      int check (tempo_ms > 0),
  da_m          int not null,
  a_m           int not null,
  incidenti     int not null default 0,
  fuori_pista   int not null default 0,
  condizioni    jsonb not null,
  chiave        text not null unique,
  dimensione    int not null check (dimensione > 0),
  pronto        boolean not null default false,
  unique (sessione_id, numero)
);
