-- ── Materiali del coach: archivio file e pagina della settimana ────────
-- I file stanno su R2; qui solo i dati per trovarli e decidere chi li vede.

create table post_coach (
  id           uuid primary key default gen_random_uuid(),
  coach_id     uuid not null references profilo_coach(utente_id),
  titolo       text not null check (length(titolo) between 1 and 120),
  testo        text not null default '' check (length(testo) <= 8000),
  serie        text,
  pista        text,
  settimana    text,
  -- solo l'identificativo YouTube (11 caratteri), mai un indirizzo libero
  video_yt     text check (video_yt ~ '^[A-Za-z0-9_-]{11}$'),
  -- pubblico: lo vede chiunque abbia fatto l'accesso; allievi: solo i suoi
  visibilita   text not null default 'allievi' check (visibilita in ('pubblico','allievi')),
  creato_il    timestamptz not null default now(),
  modificato_il timestamptz not null default now(),
  eliminato_il timestamptz
);
create index on post_coach (coach_id, creato_il desc) where eliminato_il is null;

create table file_coach (
  id           uuid primary key default gen_random_uuid(),
  coach_id     uuid not null references profilo_coach(utente_id),
  chiave       text not null unique,
  nome_file    text not null check (length(nome_file) between 1 and 200),
  titolo       text not null default '' check (length(titolo) <= 120),
  -- archivio: cartelle del coach; post: immagine di un post
  uso          text not null default 'archivio' check (uso in ('archivio','post')),
  cartella     text check (cartella in ('setup','giri','replay','telemetria','documenti')),
  post_id      uuid references post_coach(id),
  auto         text check (length(auto) <= 80),
  pista        text check (length(pista) <= 80),
  -- allievi: tutti i suoi allievi; allievo: uno solo (pilota_id)
  visibilita   text not null default 'allievi' check (visibilita in ('allievi','allievo')),
  pilota_id    uuid references utente(id),
  tipo         text not null,
  dimensione   bigint not null check (dimensione > 0),
  stato        text not null default 'in_caricamento' check (stato in ('in_caricamento','pronto')),
  creato_il    timestamptz not null default now(),
  eliminato_il timestamptz,
  check ((visibilita = 'allievo') = (pilota_id is not null)),
  check ((uso = 'archivio') = (cartella is not null))
);
create index on file_coach (coach_id, creato_il desc) where eliminato_il is null;
create index on file_coach (post_id) where post_id is not null;

-- segnalazioni di contenuti inadatti, per l'amministratore
create table segnalazione (
  id           uuid primary key default gen_random_uuid(),
  autore_id    uuid not null references utente(id),
  post_id      uuid references post_coach(id),
  file_id      uuid references file_coach(id),
  motivo       text not null check (length(motivo) between 3 and 1000),
  stato        text not null default 'aperta' check (stato in ('aperta','chiusa','rimosso')),
  creata_il    timestamptz not null default now(),
  chiusa_il    timestamptz,
  check ((post_id is null) <> (file_id is null))
);
create index on segnalazione (stato, creata_il);
