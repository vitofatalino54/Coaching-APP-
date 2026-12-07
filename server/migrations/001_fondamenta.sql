-- 001 — Fondamenta di CORDA: utenti, profili, offerte, disponibilità,
-- sessioni, registro dei movimenti, Stripe, lavori pianificati.
--
-- Convenzioni
--  * Denaro sempre in centesimi interi (bigint) con la valuta accanto.
--  * Aliquote in punti base (1200 = 12%), mai numeri con la virgola.
--  * Tempi in timestamptz (UTC). Il fuso dell'utente serve solo a mostrare.

create extension if not exists citext;
create extension if not exists pgcrypto;

-- ── Utenti e autenticazione ─────────────────────────────────────────────
create table utente (
  id            uuid primary key default gen_random_uuid(),
  email         citext not null unique,
  password_hash text not null,
  nome          text not null,
  -- un utente può essere pilota e coach insieme
  ruoli         text[] not null check (ruoli <@ array['pilota','coach','admin']::text[] and cardinality(ruoli) > 0),
  lingua        text not null default 'it' check (lingua in ('it','en')),
  fuso          text not null default 'Europe/Rome',
  creato_il     timestamptz not null default now()
);

-- token opachi: nel database solo l'hash, mai il token
create table sessione_auth (
  id          uuid primary key default gen_random_uuid(),
  utente_id   uuid not null references utente(id) on delete cascade,
  token_hash  text not null unique,
  creato_il   timestamptz not null default now(),
  scade_il    timestamptz not null,
  revocato_il timestamptz
);
create index on sessione_auth (utente_id);

create table recupero_password (
  id         uuid primary key default gen_random_uuid(),
  utente_id  uuid not null references utente(id) on delete cascade,
  token_hash text not null unique,
  scade_il   timestamptz not null,
  usato_il   timestamptz
);

-- ── Profili ─────────────────────────────────────────────────────────────
create table profilo_pilota (
  utente_id     uuid primary key references utente(id) on delete cascade,
  categoria     text,
  vetture       text[] not null default '{}',
  obiettivi     text[] not null default '{}',
  fasce_orarie  text[] not null default '{}',
  nota_coach    text not null default '',
  -- collegamento iRacing: previsto nel modello, non costruito ora
  iracing_cust_id     bigint,
  iracing_collegato_il timestamptz
);

create table profilo_coach (
  utente_id          uuid primary key references utente(id) on delete cascade,
  bio                text not null default '',
  vetture            text[] not null default '{}',
  lingue             text[] not null default '{}',
  fascia_dichiarata  text,
  candidatura        text not null default 'in_attesa' check (candidatura in ('in_attesa','approvata','respinta')),
  -- dati fiscali, raccolti alla registrazione
  nome_fiscale       text not null,
  codice_fiscale     text not null,
  partita_iva        text,
  indirizzo          jsonb not null,
  paese              char(2) not null,
  -- Stripe (Accounts v2, senza pannello)
  stripe_account_id  text unique,
  stripe_verifica    text not null default 'non_iniziata'
                     check (stripe_verifica in ('non_iniziata','in_corso','completa','limitata')),
  stripe_trasferimenti_attivi boolean not null default false,
  stripe_aggiornato_il timestamptz
);

-- ── Offerte: storicizzate ──────────────────────────────────────────────
-- Una riga non si modifica mai nei campi economici: cambiare un'offerta
-- vuol dire disattivare la vecchia e crearne una nuova (sostituisce).
create table offerta (
  id           uuid primary key default gen_random_uuid(),
  coach_id     uuid not null references profilo_coach(utente_id),
  nome         text not null,
  ore          int not null check (ore between 1 and 100),
  prezzo_cents bigint not null check (prezzo_cents > 0),
  valuta       char(3) not null default 'EUR',
  attiva       boolean not null default true,
  sostituisce  uuid references offerta(id),
  creata_il    timestamptz not null default now()
);
create index on offerta (coach_id) where attiva;

create function offerta_immutabile() returns trigger language plpgsql as $$
begin
  if (new.coach_id, new.ore, new.prezzo_cents, new.valuta, new.nome)
     is distinct from (old.coach_id, old.ore, old.prezzo_cents, old.valuta, old.nome) then
    raise exception 'offerta % è storicizzata: crea una nuova offerta invece di modificarla', old.id;
  end if;
  return new;
end $$;
create trigger offerta_immutabile before update on offerta
  for each row execute function offerta_immutabile();

-- ── Disponibilità del coach ────────────────────────────────────────────
-- regole ricorrenti nel fuso del coach: giorno 1=lun … 7=dom, ore intere
create table disponibilita_regola (
  id        uuid primary key default gen_random_uuid(),
  coach_id  uuid not null references profilo_coach(utente_id) on delete cascade,
  giorno    int not null check (giorno between 1 and 7),
  dalle     int not null check (dalle between 0 and 23),
  alle      int not null check (alle between 1 and 24 and alle > dalle)
);
-- eccezioni a mano su un singolo slot (inizio ora intera)
create table disponibilita_slot (
  coach_id  uuid not null references profilo_coach(utente_id) on delete cascade,
  inizio    timestamptz not null,
  aperto    boolean not null,
  primary key (coach_id, inizio)
);
create table sospensione (
  id        uuid primary key default gen_random_uuid(),
  coach_id  uuid not null references profilo_coach(utente_id) on delete cascade,
  dal       timestamptz not null,
  al        timestamptz not null check (al > dal)
);

-- ── Acquisti ───────────────────────────────────────────────────────────
create table acquisto (
  id              uuid primary key default gen_random_uuid(),
  pilota_id       uuid not null references utente(id),
  coach_id        uuid not null references profilo_coach(utente_id),
  offerta_id      uuid not null references offerta(id),
  ore             int not null,
  prezzo_cents    bigint not null,          -- prezzo del pacchetto
  credito_cents   bigint not null default 0, -- parte pagata con credito CORDA
  valuta          char(3) not null,
  -- listino del coach al momento dell'acquisto: serve al ricalcolo
  -- dello sconto in caso di rimborso
  listino         jsonb not null,
  stato           text not null default 'in_attesa'
                  check (stato in ('in_attesa','pagato','fallito','annullato')),
  chiave_idem     text not null unique,
  stripe_checkout_id text unique,
  stripe_checkout_url text,
  stripe_payment_intent text,
  creato_il       timestamptz not null default now(),
  pagato_il       timestamptz
);
create index on acquisto (pilota_id, coach_id);

-- ── Sessioni ───────────────────────────────────────────────────────────
create table sessione (
  id            uuid primary key default gen_random_uuid(),
  pilota_id     uuid not null references utente(id),
  coach_id      uuid not null references profilo_coach(utente_id),
  inizio        timestamptz not null,
  fine          timestamptz not null,
  -- riferimento per la finestra delle 24 ore: resta quello originale se
  -- la sessione è stata spostata a meno di 24 ore (chiude l'aggiramento)
  rif_finestra  timestamptz not null,
  -- lotto (acquisto) da cui viene l'ora: dà il valore dell'ora
  acquisto_id   uuid not null references acquisto(id),
  stato         text not null default 'allocata'
                check (stato in ('allocata','svolta','confermata','cancellata','in_contestazione','no_show')),
  creata_il     timestamptz not null default now(),
  confermata_il timestamptz,
  promemoria    text[] not null default '{}'
);
-- uno slot occupato non si prenota due volte, né dal coach né dal pilota
create unique index sessione_slot_coach on sessione (coach_id, inizio)
  where stato in ('allocata','svolta','in_contestazione');
create unique index sessione_slot_pilota on sessione (pilota_id, inizio)
  where stato in ('allocata','svolta','in_contestazione');

-- ── Registro dei movimenti: solo aggiunta ──────────────────────────────
create table movimento (
  id            bigint generated always as identity primary key,
  creato_il     timestamptz not null default now(),
  pilota_id     uuid references utente(id),
  coach_id      uuid references profilo_coach(utente_id),
  sessione_id   uuid references sessione(id),
  acquisto_id   uuid references acquisto(id),
  tipo          text not null check (tipo in (
    'acquisto','uso_credito','allocazione','cancellazione_oltre_24h','cancellazione_entro_24h',
    'spostamento','no_show_coach','apertura_contestazione','risoluzione_contestazione',
    'conferma','maturazione_compenso','trasferimento_coach','rimborso_credito','rimborso_contanti')),
  -- ore del portafoglio pilota–coach (lotto = acquisto_id), con segno
  ore           int not null default 0,
  -- denaro con segno, sul conto indicato
  conto         text check (conto in ('incasso','credito_pilota','compenso_coach','rimborso')),
  importo_cents bigint not null default 0,
  valuta        char(3) not null default 'EUR',
  chiave_idem   text not null unique,
  -- fotografia delle condizioni applicate: obbligatoria
  condizioni    jsonb not null check (jsonb_typeof(condizioni) = 'object'),
  nota          text,
  check ((conto is null) = (importo_cents = 0))
);
create index on movimento (pilota_id, coach_id);
create index on movimento (acquisto_id);
create index on movimento (sessione_id);
create index on movimento (coach_id, tipo);

create function movimento_solo_aggiunta() returns trigger language plpgsql as $$
begin
  raise exception 'il registro dei movimenti è in sola aggiunta';
end $$;
create trigger movimento_solo_aggiunta before update or delete on movimento
  for each row execute function movimento_solo_aggiunta();

-- ── Trasferimenti ai coach ─────────────────────────────────────────────
create table trasferimento (
  id               uuid primary key default gen_random_uuid(),
  coach_id         uuid not null references profilo_coach(utente_id),
  importo_cents    bigint not null check (importo_cents > 0),
  valuta           char(3) not null default 'EUR',
  maturazioni      bigint[] not null,   -- id dei movimenti di maturazione coperti
  chiave_idem      text not null unique,
  stato            text not null default 'in_corso' check (stato in ('in_corso','eseguito','fallito','stornato')),
  stripe_transfer_id text unique,
  errore           text,
  creato_il        timestamptz not null default now()
);

-- ── Rimborsi ───────────────────────────────────────────────────────────
create table rimborso (
  id            uuid primary key default gen_random_uuid(),
  pilota_id     uuid not null references utente(id),
  coach_id      uuid not null references profilo_coach(utente_id),
  modo          text not null check (modo in ('credito','contanti')),
  ore           int not null,
  importo_cents bigint not null,
  dettaglio     jsonb not null,
  chiave_idem   text not null unique,
  stato         text not null default 'registrato' check (stato in ('registrato','eseguito','fallito')),
  stripe_refunds text[] not null default '{}',
  creato_il     timestamptz not null default now()
);

-- ── Contestazioni ──────────────────────────────────────────────────────
create table contestazione (
  id           uuid primary key default gen_random_uuid(),
  sessione_id  uuid not null unique references sessione(id),
  aperta_da    uuid not null references utente(id),
  motivo       text not null,
  esito        text check (esito in ('favore_pilota','favore_coach')),
  risolta_da   uuid references utente(id),
  aperta_il    timestamptz not null default now(),
  risolta_il   timestamptz
);

-- ── Percorso, chat ─────────────────────────────────────────────────────
create table nota (
  id          uuid primary key default gen_random_uuid(),
  coach_id    uuid not null references profilo_coach(utente_id),
  pilota_id   uuid not null references utente(id),
  sessione_id uuid references sessione(id),
  argomento   text not null default '',
  circuito    text,
  testo       text not null,
  creata_il   timestamptz not null default now()
);
create table compito (
  id          uuid primary key default gen_random_uuid(),
  coach_id    uuid not null references profilo_coach(utente_id),
  pilota_id   uuid not null references utente(id),
  testo       text not null,
  fatto       boolean not null default false,
  creato_il   timestamptz not null default now()
);
create table messaggio (
  id          bigint generated always as identity primary key,
  coach_id    uuid not null references profilo_coach(utente_id),
  pilota_id   uuid not null references utente(id),
  autore_id   uuid not null references utente(id),
  testo       text not null check (length(testo) between 1 and 4000),
  creato_il   timestamptz not null default now()
);
create index on messaggio (coach_id, pilota_id, id);

-- ── Stripe: eventi ricevuti (idempotenza dei webhook) ─────────────────
create table evento_stripe (
  id           text primary key,
  tipo         text not null,
  ricevuto_il  timestamptz not null default now()
);

-- ── Notifiche in uscita (email/promemoria): coda idempotente ──────────
create table notifica (
  id          bigint generated always as identity primary key,
  utente_id   uuid not null references utente(id),
  tipo        text not null,
  dati        jsonb not null default '{}',
  chiave      text not null unique,
  creata_il   timestamptz not null default now(),
  inviata_il  timestamptz
);

-- ── Idempotenza delle richieste ────────────────────────────────────────
-- La risposta di un'operazione che muove ore o denaro si salva nella stessa
-- transazione: ripetere la richiesta con la stessa chiave restituisce la
-- stessa risposta senza rieseguire niente.
create table richiesta_idem (
  utente_id   uuid not null references utente(id),
  chiave      text not null check (length(chiave) between 8 and 200),
  operazione  text not null,
  risposta    jsonb not null,
  creata_il   timestamptz not null default now(),
  primary key (utente_id, chiave)
);

-- ── Traccia delle esecuzioni dei lavori pianificati ───────────────────
create table esecuzione_lavoro (
  id          bigint generated always as identity primary key,
  lavoro      text not null,
  iniziato_il timestamptz not null default now(),
  finito_il   timestamptz,
  esito       text,
  dettaglio   jsonb
);
