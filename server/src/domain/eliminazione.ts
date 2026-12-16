/* Cancellazione di un account (pilota, coach o entrambi).
   Regole, decise da sole:
   - si blocca finché c'è qualcosa in sospeso che muove ore o denaro:
     sessioni aperte, ore pagate non usate, pagamenti in corso, compensi del
     coach non ancora trasferiti, allievi con ore ancora da usare;
   - il credito CORDA residuo si perde solo se la persona lo conferma;
   - i dati personali si cancellano subito; restano, anonimi, le righe che la
     legge chiede di conservare per la contabilità (acquisti, sessioni,
     registro dei movimenti) e i dati fiscali del coach se ha incassato.
   L'operazione è idempotente: rifarla su un account già eliminato non fa
   niente. */
import { randomBytes } from "node:crypto";
import type { Db, Tx } from "../db.js";
import { inTx } from "../db.js";
import { err } from "../errori.js";
import { compensoDaTrasferire, creditoPilota } from "./registro.js";

export const NOME_ELIMINATO = "Account eliminato";
export const emailEliminata = (id: string) => `eliminato+${id}@corda.invalid`;

const euro = (c: number) => (c / 100).toFixed(2).replace(".", ",");

/* Cosa impedisce la cancellazione, nell'ordine in cui conviene risolverlo. */
export async function ostacoli(tx: Tx, utenteId: string) {
  const u = (await tx.query("select ruoli, eliminato_il from utente where id = $1", [utenteId])).rows[0];
  if (!u) throw err.nonTrovato("L'account");
  const r = (sql: string) => tx.query(sql, [utenteId]).then((x) => x.rows[0]);
  const sessioni = (await r(`select count(*)::int n from sessione where (pilota_id = $1 or coach_id = $1)
                             and stato in ('allocata','svolta','in_contestazione')`)).n as number;
  const ore = (await r(`select coalesce(sum(ore),0)::int n from movimento where pilota_id = $1`)).n as number;
  const pagamenti = (await r(`select count(*)::int n from acquisto where pilota_id = $1 and stato = 'in_attesa'
                              and creato_il > now() - interval '1 day'`)).n as number;
  const coach = (u.ruoli as string[]).includes("coach");
  const compenso = coach ? Number(await compensoDaTrasferire(tx, utenteId)) : 0;
  const trasferimenti = coach ? (await r(`select count(*)::int n from trasferimento where coach_id = $1 and stato = 'in_corso'`)).n as number : 0;
  const allievi = coach ? (await r(`select count(*)::int n from (select pilota_id from movimento where coach_id = $1
                                     group by pilota_id having sum(ore) > 0) x`)).n as number : 0;
  const credito = Number(await creditoPilota(tx, utenteId));
  return { gia_eliminato: !!u.eliminato_il, sessioni, ore, pagamenti, compenso_cents: compenso, trasferimenti, allievi, credito_cents: credito };
}

function verifica(o: Awaited<ReturnType<typeof ostacoli>>, rinunciaCredito: boolean) {
  if (o.sessioni > 0)
    throw err.regola("eliminazione_sessioni_aperte", `Hai ancora ${o.sessioni} sessioni prenotate o da confermare.`,
      "Cancella le sessioni future e conferma quelle già svolte, poi riprova.", { sessioni: o.sessioni });
  if (o.pagamenti > 0)
    throw err.regola("eliminazione_pagamento_in_corso", "C'è un pagamento ancora in corso.",
      "Aspetta qualche minuto che il pagamento si chiuda, poi riprova.");
  if (o.ore > 0)
    throw err.regola("eliminazione_ore_non_usate", `Hai ancora ${o.ore} ore pagate e non usate.`,
      "Chiedi il rimborso delle ore dal tuo percorso (sezione di ogni coach), poi riprova.", { ore: o.ore });
  if (o.allievi > 0)
    throw err.regola("eliminazione_allievi_con_ore", `${o.allievi} allievi hanno ancora ore pagate con te.`,
      "Scrivi loro di usarle o di chiederne il rimborso dal loro percorso; quando non ne restano, riprova.", { allievi: o.allievi });
  if (o.compenso_cents > 0 || o.trasferimenti > 0)
    throw err.regola("eliminazione_compensi_in_arrivo", `Devi ancora ricevere ${euro(o.compenso_cents)} € di compensi.`,
      "Il trasferimento parte da solo entro 3 giorni lavorativi: aspetta che arrivi, poi riprova.", { compenso_cents: o.compenso_cents });
  if (o.credito_cents > 0 && !rinunciaCredito)
    throw err.regola("eliminazione_credito_residuo", `Hai ${euro(o.credito_cents)} € di credito CORDA che andrebbero persi.`,
      "Usalo per un pacchetto di ore, oppure conferma che ci rinunci e riprova.", { credito_cents: o.credito_cents });
}

/* Controllo preventivo (stesse regole): serve prima di chiudere l'abbonamento
   alla telemetria, così non si chiude se poi l'eliminazione si blocca. */
export async function controllaEliminabile(db: Db, utenteId: string, rinunciaCredito: boolean) {
  const o = await inTx(db, (tx) => ostacoli(tx, utenteId));
  if (!o.gia_eliminato) verifica(o, rinunciaCredito);
}

export type Esito = { eliminato: true; email: string | null; nome: string | null; lingua: string; file: string[] };

/* Cancella l'account. Restituisce email e nome di prima (per l'email di
   conferma) e le chiavi dei file da togliere dall'archivio. */
export async function eliminaAccount(db: Db, p: { utenteId: string; rinunciaCredito: boolean; ora: Date }): Promise<Esito> {
  return inTx(db, async (tx) => {
    // un solo lucchetto per utente: niente acquisti o prenotazioni a metà
    await tx.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`pilota:${p.utenteId}`]);
    await tx.query("select 1 from utente where id = $1 for update", [p.utenteId]);
    const o = await ostacoli(tx, p.utenteId);
    const u = (await tx.query("select email, nome, lingua from utente where id = $1", [p.utenteId])).rows[0];
    if (o.gia_eliminato) return { eliminato: true, email: null, nome: null, lingua: u.lingua, file: [] };
    verifica(o, p.rinunciaCredito);
    const id = p.utenteId;
    const q = (sql: string, extra: unknown[] = []) => tx.query(sql, [id, ...extra]);

    // accesso: impossibile da subito, su ogni dispositivo
    await q("delete from sessione_auth where utente_id = $1");
    await q("delete from recupero_password where utente_id = $1");
    await q("delete from notifica where utente_id = $1 and inviata_il is null");
    await tx.query("delete from lista_attesa where email = $1", [u.email]);

    // pilota: profilo, note e compiti ricevuti
    await q(`update profilo_pilota set categoria = null, vetture = '{}', obiettivi = '{}', fasce_orarie = '{}', nota_coach = '',
               iracing_cust_id = null, iracing_collegato_il = null, irating = null, licenza = null, numero = null, banda = null
             where utente_id = $1`);
    await q("delete from compito where pilota_id = $1");
    await q("delete from nota where pilota_id = $1");
    // messaggi scritti da questa persona
    await q("delete from messaggio where autore_id = $1");

    // coach: profilo nascosto, offerte spente, agenda e materiali cancellati
    const file: string[] = [];
    const pc = (await q("select utente_id from profilo_coach where utente_id = $1")).rowCount;
    if (pc) {
      // i dati fiscali restano solo se ha incassato (obbligo di conservazione)
      const incassato = (await q("select 1 from movimento where coach_id = $1 and tipo = 'maturazione_compenso' limit 1")).rowCount;
      await q(`update profilo_coach set candidatura = 'chiusa', bio = '', vetture = '{}', lingue = '{}', fascia_dichiarata = null,
                 link_sessione = null, irating = null, irating_aggiornato_il = null, nazionalita = null
                 ${incassato ? "" : ", nome_fiscale = null, codice_fiscale = null, partita_iva = null, indirizzo = null, paese = null"}
               where utente_id = $1`);
      await q("update offerta set attiva = false where coach_id = $1 and attiva");
      await q("delete from disponibilita_regola where coach_id = $1");
      await q("delete from disponibilita_slot where coach_id = $1");
      await q("delete from sospensione where coach_id = $1");
      await q("update post_coach set eliminato_il = $2 where coach_id = $1 and eliminato_il is null", [p.ora]);
      const f = await q("update file_coach set eliminato_il = $2 where coach_id = $1 and eliminato_il is null returning chiave", [p.ora]);
      for (const x of f.rows) file.push(x.chiave);
    }

    // telemetria: PC scollegati, sessioni e giri cancellati (anche quelli da coach)
    await q("update tele_dispositivo set revocato_il = $2 where utente_id = $1 and revocato_il is null", [p.ora]);
    await q("delete from tele_codice where utente_id = $1");
    await q("delete from coach_debrief d using tele_sessione s where s.id = d.sessione_id and s.utente_id = $1");
    await q("delete from coach_messaggio m using tele_sessione s where s.id = m.sessione_id and s.utente_id = $1");
    await q("delete from coach_messaggio where utente_id = $1");
    await q("update tele_sessione set eliminata_il = $2 where utente_id = $1 and eliminata_il is null", [p.ora]);
    const tg = await q("delete from tele_giro g using tele_sessione s where s.id = g.sessione_id and s.utente_id = $1 returning g.chiave");
    for (const x of tg.rows) file.push(x.chiave);

    // l'utente resta come riga anonima: serve ai collegamenti contabili
    await q(`update utente set email = $2, nome = $3, password_hash = $4, guida = '{}'::jsonb,
               ruoli = array_remove(ruoli, 'admin'), eliminato_il = $5 where id = $1`,
      [emailEliminata(id), NOME_ELIMINATO, `!eliminato:${randomBytes(16).toString("hex")}`, p.ora]);
    // ruoli non può restare vuoto: chi era solo admin resta come pilota anonimo
    await q("update utente set ruoli = array['pilota'] where id = $1 and cardinality(ruoli) = 0");
    return { eliminato: true, email: u.email, nome: u.nome, lingua: u.lingua, file };
  });
}
