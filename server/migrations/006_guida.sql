-- Guida in app: cosa l'utente ha già visto o chiuso (uguale su ogni dispositivo)
alter table utente add column guida jsonb not null default '{}'::jsonb;
