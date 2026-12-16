-- Email automatiche (16/12/2026): inviti disattivabili da un link nell'email,
-- senza accedere. Il token serve solo a spegnere o riaccendere gli inviti.
alter table utente add column if not exists inviti_spenti boolean not null default false;
alter table utente add column if not exists token_promemoria text
  not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
create unique index if not exists utente_token_promemoria on utente (token_promemoria);
-- per i limiti di frequenza (un invito ogni 2 giorni a persona)
create index if not exists notifica_utente_creata on notifica (utente_id, creata_il desc);
