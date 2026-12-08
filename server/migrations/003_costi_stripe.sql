-- Costo reale di Stripe per ogni pagamento (dalla balance transaction).
-- Si legge da Stripe la prima volta che serve e poi resta qui: non cambia.
alter table acquisto add column stripe_fee_cents bigint;
