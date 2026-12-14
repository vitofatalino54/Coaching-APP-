-- Costo di servizio pagato dal pilota a ogni acquisto (sopra il prezzo delle
-- ore, calcolato dal server). Gli acquisti vecchi restano a zero.
alter table acquisto add column if not exists servizio_cents bigint not null default 0 check (servizio_cents >= 0);

-- Abbonamento del pilota alla telemetria (Stripe Billing). Una riga per
-- utente; lo stato è quello di Stripe, ricopiato da webhook e dal lavoro
-- giornaliero di allineamento.
create table if not exists tele_abbonamento (
  utente_id            uuid primary key references utente(id),
  stripe_customer      text,
  stripe_subscription  text unique,
  stripe_checkout_id   text,
  stripe_checkout_url  text,
  checkout_il          timestamptz,
  stato                text not null default 'in_attesa',   -- in_attesa | active | trialing | past_due | unpaid | canceled | incomplete…
  disdetto             boolean not null default false,       -- si chiude a fine periodo
  fine_periodo         timestamptz,
  iniziato_il          timestamptz,
  aggiornato_il        timestamptz not null default now()
);

-- Pagamenti dell'abbonamento (una riga per fattura pagata): servono ai
-- guadagni e al recesso.
create table if not exists tele_pagamento (
  invoice_id       text primary key,
  utente_id        uuid not null references utente(id),
  importo_cents    bigint not null check (importo_cents >= 0),
  rimborsato_cents bigint not null default 0 check (rimborsato_cents >= 0),
  pagato_il        timestamptz not null
);
create index if not exists tele_pagamento_utente on tele_pagamento (utente_id);
