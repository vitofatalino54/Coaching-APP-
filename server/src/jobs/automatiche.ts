/* Email automatiche (elenco approvato il 16/12/2026; testi in
   email/testi-automatici.ts). Questo lavoro gira con gli altri ogni 15
   minuti e mette in coda le email; le spedisce inviaNotifiche subito dopo.

   Regole uguali per tutte:
   - partono solo tra le 9 e le 20 nell'ora della persona;
   - inviti (tipo "inv_…"): al massimo uno ogni 2 giorni a persona, e mai a
     chi li ha disattivati dal link nell'email;
   - email di servizio (tipo "srv_…"): arrivano sempre;
   - ogni email si ferma da sola appena la persona fa quello che chiediamo
     (la condizione si ricontrolla a ogni giro);
   - una serie (per esempio dopo 2, 7 e 14 giorni) non manda mai due passi
     insieme: tra un passo e l'altro passa almeno la differenza di giorni;
   - nessun doppione: la chiave della notifica è unica.
   Le email "dal lancio" restano spente finché ACCESSO_ANTICIPATO è true. */
import type { Db } from "../db.js";
import { conTraccia } from "./lavori.js";
import { slotLiberi } from "../domain/disponibilita.js";

const GIORNO_MS = 86_400_000;
const PAUSA_INVITI_GIORNI = 2;
const ORA_INIZIO = 9, ORA_FINE = 20; // dalle 9:00 alle 19:59
/* Resend gratuito manda 100 email al giorno: gli inviti ne usano al massimo
   40, il resto resta per password, promemoria delle sessioni e servizio.
   Con il piano a pagamento di Resend si alza con INVITI_AL_GIORNO. */
const INVITI_AL_GIORNO = Number(process.env.INVITI_AL_GIORNO ?? 40);

export type OpzioniAutomatiche = { accessoAnticipato: boolean; recessoGiorni: number; prezzoTeleCents: number };

type Riga = { utente_id: string; rif: string; ancora: Date; dati: any };
type Regola = {
  tipo: string;
  /* solo dopo il lancio (ACCESSO_ANTICIPATO=false) */
  lancio: boolean;
  /* giorni dall'"ancora" per ogni passo della serie; [0] = una volta sola */
  serie: number[];
  /* non ripetere lo stesso tipo alla stessa persona prima di N giorni */
  ripetiDopoGiorni?: number;
  /* candidati: $1 è l'ora del giro. Colonne: utente_id, rif, ancora, dati */
  sql: (o: OpzioniAutomatiche) => string;
  /* controllo in più fatto dal codice (per esempio il calendario) */
  filtro?: (db: Db, r: Riga, ora: Date) => Promise<boolean>;
};

const saldiCoppia = `select pilota_id, coach_id, sum(ore)::int as ore from movimento group by pilota_id, coach_id`;
const coachPronto = `length(trim(c.bio)) >= 20 and cardinality(c.lingue) > 0
  and exists (select 1 from offerta o where o.coach_id = c.utente_id and o.attiva)`;

/* In ordine di priorità: se a una persona spettano due inviti nello stesso
   giro, parte il primo e l'altro aspetta la pausa di 2 giorni. */
export const REGOLE: Regola[] = [
  /* ── servizio: arrivano sempre ── */
  { tipo: "srv_carta", lancio: true, serie: [0, 3],
    sql: () => `select utente_id, coalesce(extract(epoch from fine_periodo)::bigint::text, '') as rif, $1::timestamptz as ancora, '{}'::jsonb as dati
                  from tele_abbonamento where stato in ('past_due', 'unpaid')` },
  { tipo: "srv_benvenuto_tele", lancio: true, serie: [0],
    sql: () => `select utente_id, '' as rif, $1::timestamptz as ancora, '{}'::jsonb as dati
                  from tele_abbonamento where stato in ('active', 'trialing') and iniziato_il > $1::timestamptz - interval '7 days'` },
  { tipo: "srv_rinnovo", lancio: true, serie: [0],
    sql: (o) => `select t.utente_id, extract(epoch from t.fine_periodo)::bigint::text as rif, $1::timestamptz as ancora,
                        jsonb_build_object('fine_periodo', t.fine_periodo, 'prezzo_cents', ${Math.trunc(o.prezzoTeleCents)}) as dati
                   from tele_abbonamento t
                  where t.stato = 'active' and not t.disdetto
                    and t.fine_periodo > $1::timestamptz and t.fine_periodo <= $1::timestamptz + interval '3 days'
                    and (select count(*) from tele_pagamento p where p.utente_id = t.utente_id) = 1` },
  { tipo: "srv_recesso", lancio: true, serie: [0],
    sql: (o) => `select a.pilota_id as utente_id, a.id::text as rif, $1::timestamptz as ancora,
                        jsonb_build_object('coach', cu.nome, 'ore_comprate', a.ore, 'ore', l.ore, 'giorni', ${Math.trunc(o.recessoGiorni)},
                                           'fine', a.pagato_il + make_interval(days => ${Math.trunc(o.recessoGiorni)})) as dati
                   from acquisto a join utente cu on cu.id = a.coach_id
                   cross join lateral (select coalesce(sum(m.ore), 0)::int as ore from movimento m where m.acquisto_id = a.id) l
                  where a.stato = 'pagato' and l.ore > 0 and ${Math.trunc(o.recessoGiorni)} > 3
                    and $1::timestamptz >= a.pagato_il + make_interval(days => ${Math.trunc(o.recessoGiorni) - 3})
                    and $1::timestamptz < a.pagato_il + make_interval(days => ${Math.trunc(o.recessoGiorni)})` },
  { tipo: "srv_nuovo_allievo", lancio: true, serie: [0],
    sql: () => `select a.coach_id as utente_id, a.id::text as rif, $1::timestamptz as ancora,
                       jsonb_build_object('pilota', pu.nome, 'ore', a.ore, 'primo', not exists (
                         select 1 from acquisto b where b.pilota_id = a.pilota_id and b.coach_id = a.coach_id
                            and b.stato = 'pagato' and b.pagato_il < a.pagato_il)) as dati
                  from acquisto a join utente pu on pu.id = a.pilota_id
                 where a.stato = 'pagato' and a.pagato_il > $1::timestamptz - interval '3 days'` },
  { tipo: "srv_compenso", lancio: true, serie: [0],
    sql: () => `select coach_id as utente_id, id::text as rif, $1::timestamptz as ancora, jsonb_build_object('importo_cents', importo_cents) as dati
                  from trasferimento where stato = 'eseguito' and creato_il > $1::timestamptz - interval '3 days'` },
  // dopo l'avviso di lancio ai coach: 7, 14, 21 e 28 giorni, poi basta
  { tipo: "srv_pagamenti", lancio: true, serie: [7, 14, 21, 28],
    sql: () => `select c.utente_id, '' as rif,
                       greatest(u.creato_il, (select max(n.inviata_il) from notifica n where n.utente_id = c.utente_id and n.tipo = 'lancio_coach')) as ancora,
                       jsonb_build_object('fiscali', c.codice_fiscale is not null, 'stripe', c.stripe_trasferimenti_attivi) as dati
                  from profilo_coach c join utente u on u.id = c.utente_id
                 where c.candidatura = 'approvata' and (c.codice_fiscale is null or not c.stripe_trasferimenti_attivi)` },

  /* ── inviti: si possono disattivare ── */
  // stesso criterio dei "Primi passi" del sito: la Scheda Pilota vive nel
  // browser, quindi vale la visita (o l'iRating dichiarato)
  { tipo: "inv_profilo", lancio: false, serie: [2, 7, 14],
    sql: () => `select u.id as utente_id, '' as rif, u.creato_il as ancora, '{}'::jsonb as dati
                  from utente u left join profilo_pilota p on p.utente_id = u.id
                 where 'pilota' = any(u.ruoli) and coalesce((u.guida->'visite'->>'p_scheda')::int, 0) = 0 and p.irating is null` },
  { tipo: "inv_profilo_coach", lancio: false, serie: [2, 7, 14],
    sql: () => `select c.utente_id, '' as rif, u.creato_il as ancora,
                       jsonb_build_object('manca', array_remove(array[
                         case when length(trim(c.bio)) < 20 then 'bio' end,
                         case when cardinality(c.lingue) = 0 then 'lingue' end,
                         case when not exists (select 1 from offerta o where o.coach_id = c.utente_id and o.attiva) then 'offerta' end], null)) as dati
                  from profilo_coach c join utente u on u.id = c.utente_id
                 where c.candidatura in ('in_attesa', 'approvata') and not (${coachPronto})` },
  { tipo: "inv_ricarica", lancio: true, serie: [0],
    sql: () => `select s.pilota_id as utente_id,
                       (select a.id::text from acquisto a where a.pilota_id = s.pilota_id and a.coach_id = s.coach_id and a.stato = 'pagato'
                         order by a.pagato_il desc limit 1) as rif,
                       $1::timestamptz as ancora, jsonb_build_object('coach', cu.nome) as dati
                  from (${saldiCoppia}) s join utente cu on cu.id = s.coach_id
                 where s.ore + (select count(*) from sessione x where x.pilota_id = s.pilota_id and x.coach_id = s.coach_id and x.stato = 'allocata') = 1
                   and exists (select 1 from sessione x where x.pilota_id = s.pilota_id and x.coach_id = s.coach_id and x.stato in ('svolta', 'confermata'))` },
  // ore comprate e nessuna sessione prenotata: 7, 14 e 21 giorni dall'ultima
  // prenotazione (o acquisto). Una nuova prenotazione fa ripartire il conto.
  { tipo: "inv_ore_ferme", lancio: true, serie: [7, 14, 21],
    sql: () => `select s.pilota_id as utente_id, s.coach_id::text || '@' || extract(epoch from x.ancora)::bigint as rif, x.ancora,
                       jsonb_build_object('ore', s.ore, 'coach', cu.nome) as dati
                  from (${saldiCoppia}) s join utente cu on cu.id = s.coach_id
                  cross join lateral (select greatest(
                    (select max(z.creata_il) from sessione z where z.pilota_id = s.pilota_id and z.coach_id = s.coach_id),
                    (select max(a.pagato_il) from acquisto a where a.pilota_id = s.pilota_id and a.coach_id = s.coach_id and a.stato = 'pagato')) as ancora) x
                 where s.ore > 0 and x.ancora is not null
                   and not exists (select 1 from sessione z where z.pilota_id = s.pilota_id and z.coach_id = s.coach_id
                                      and z.stato = 'allocata' and z.inizio > $1::timestamptz)` },
  { tipo: "inv_primo_coach", lancio: true, serie: [3, 10],
    sql: () => `select u.id as utente_id, '' as rif, u.creato_il as ancora, '{}'::jsonb as dati
                  from utente u where 'pilota' = any(u.ruoli)
                   and not exists (select 1 from acquisto a where a.pilota_id = u.id and a.stato = 'pagato')` },
  { tipo: "inv_collega_app", lancio: true, serie: [3, 10],
    sql: () => `select t.utente_id, '' as rif, t.iniziato_il as ancora, '{}'::jsonb as dati
                  from tele_abbonamento t
                 where t.stato in ('active', 'trialing') and t.iniziato_il is not null
                   and not exists (select 1 from tele_sessione s where s.utente_id = t.utente_id)` },
  // una volta a settimana (rif = settimana), solo se ha allievi con ore
  { tipo: "inv_agenda_vuota", lancio: true, serie: [0],
    sql: () => `select s.coach_id as utente_id, to_char($1::timestamptz at time zone 'UTC', 'IYYY-IW') as rif, $1::timestamptz as ancora,
                       jsonb_build_object('allievi', count(*)) as dati
                  from (${saldiCoppia}) s where s.ore > 0 group by s.coach_id`,
    filtro: async (db, r, ora) => (await slotLiberi(db, r.utente_id, ora, new Date(ora.getTime() + 14 * GIORNO_MS), ora)).length === 0 },
  // più di 30 giorni dall'ultima sessione, al massimo una volta ogni 60 giorni
  { tipo: "inv_ci_manchi", lancio: true, serie: [30], ripetiDopoGiorni: 60,
    sql: () => `select s.pilota_id as utente_id, (array_agg(s.id::text order by s.fine desc))[1] as rif, max(s.fine) as ancora, '{}'::jsonb as dati
                  from sessione s where s.stato in ('svolta', 'confermata')
                   and not exists (select 1 from sessione z where z.pilota_id = s.pilota_id and z.stato = 'allocata' and z.inizio > $1::timestamptz)
                 group by s.pilota_id` },
];

export async function emailAutomatiche(db: Db, o: OpzioniAutomatiche, ora = new Date()) {
  return conTraccia(db, "email_automatiche", async () => {
    const messe: Record<string, number> = {};
    let invitiOggi = Number((await db.query(
      `select count(*) as n from notifica where tipo like 'inv\\_%' and creata_il > $1::timestamptz - interval '1 day'`, [ora])).rows[0].n);
    for (const r of REGOLE) {
      if (r.lancio && o.accessoAnticipato) continue;
      const invito = r.tipo.startsWith("inv_");
      const cand = await db.query(
        `with c as (${r.sql(o)})
         select c.utente_id, c.rif, c.ancora, c.dati from c join utente u on u.id = c.utente_id
          where u.eliminato_il is null and c.rif is not null and c.ancora is not null
            and extract(hour from ($1::timestamptz at time zone u.fuso)) >= ${ORA_INIZIO}
            and extract(hour from ($1::timestamptz at time zone u.fuso)) < ${ORA_FINE}
            ${invito ? "and not u.inviti_spenti" : ""}`, [ora]);
      for (const c of cand.rows as Riga[]) {
        if (invito && invitiOggi >= INVITI_AL_GIORNO) break; // gli altri al giorno dopo
        if (await metti(db, r, c, ora, invito)) {
          messe[r.tipo] = (messe[r.tipo] ?? 0) + 1;
          if (invito) invitiOggi++;
        }
      }
    }
    return messe;
  });
}

async function metti(db: Db, r: Regola, c: Riga, ora: Date, invito: boolean) {
  const prefisso = `${r.tipo}:${c.utente_id}:${c.rif}:`;
  const prima = (await db.query(
    `select count(*)::int as n, max(creata_il) as ultima from notifica where left(chiave, length($1)) = $1`, [prefisso])).rows[0];
  const passo = prima.n as number;
  if (passo >= r.serie.length) return false;
  if (ora.getTime() < new Date(c.ancora).getTime() + r.serie[passo]! * GIORNO_MS) return false;
  if (passo > 0 && ora.getTime() < new Date(prima.ultima).getTime() + (r.serie[passo]! - r.serie[passo - 1]!) * GIORNO_MS) return false;
  if (r.ripetiDopoGiorni) {
    const recente = await db.query(
      `select 1 from notifica where utente_id = $1 and tipo = $2 and creata_il > $3::timestamptz - make_interval(days => $4)`,
      [c.utente_id, r.tipo, ora, r.ripetiDopoGiorni]);
    if (recente.rowCount) return false;
  }
  if (invito) {
    const pausa = await db.query(
      `select 1 from notifica where utente_id = $1 and tipo like 'inv\\_%' and coalesce(esito, '') <> 'scaduta'
          and creata_il > $2::timestamptz - make_interval(days => $3)`, [c.utente_id, ora, PAUSA_INVITI_GIORNI]);
    if (pausa.rowCount) return false;
  }
  if (r.filtro && !(await r.filtro(db, c, ora))) return false;
  const ins = await db.query(
    `insert into notifica (utente_id, tipo, dati, chiave, creata_il) values ($1, $2, $3, $4, $5) on conflict (chiave) do nothing`,
    [c.utente_id, r.tipo, c.dati ?? {}, prefisso + passo, ora]);
  return (ins.rowCount ?? 0) > 0;
}
