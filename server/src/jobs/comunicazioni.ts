/* Comunicazioni automatiche che non riguardano una sessione:
   - lancio: quando l'accesso anticipato si spegne, chi era in lista d'attesa
     riceve un'email (una sola, anche se il lavoro gira di nuovo);
   - riepilogo settimanale: il lunedì mattina (ora di Roma) un'email agli
     amministratori con i numeri della settimana. Nessun altro avviso. */
import type { Db } from "../db.js";
import type { Inviatore } from "../email/invio.js";
import { conTraccia } from "./lavori.js";
import { impagina } from "../email/modello.js";


export const emailLancio = (lingua: string, appUrl: string) => impagina(lingua !== "it" // es e fr ricevono l'inglese
  ? { genere: "servizio", oggetto: "CORDA Racing Academy is open: you can book your coach", etichetta: "We're open", titolo: "Bookings are open", saluto: "Hi,",
      paragrafi: ["you asked to be told when bookings open: they are open now. Pick your coach, buy a pack of hours and book your first session."],
      pulsante: { testo: "Pick your coach", url: appUrl },
      dopo: ["You got this email because you joined the waiting list. We won't write again about it."] }
  : { genere: "servizio", oggetto: "CORDA Racing Academy è aperta: puoi prenotare il tuo coach", etichetta: "Siamo aperti", titolo: "Le prenotazioni sono aperte", saluto: "Ciao,",
      paragrafi: ["ci avevi chiesto di avvisarti quando aprivano le prenotazioni: ora sono aperte. Scegli il coach, compra un pacchetto di ore e prenota la prima sessione."],
      pulsante: { testo: "Scegli il tuo coach", url: appUrl },
      dopo: ["Hai ricevuto questa email perché ti eri iscritto alla lista d'attesa. Non ti scriveremo altro per questo."] }, lingua, appUrl);

/* Un'email per indirizzo, al massimo `limite` per giro: il resto al giro dopo. */
export const avvisoLancio = (db: Db, invia: Inviatore | null, appUrl: string, accessoAnticipato: boolean, limite = 50) =>
  conTraccia(db, "avviso_lancio", async () => {
    if (accessoAnticipato || !invia) return { inviate: 0, motivo: accessoAnticipato ? "accesso_anticipato" : "email_spenta" };
    // i coach dell'accesso anticipato: un avviso (via la coda delle notifiche)
    // per dare i dati fiscali e fare la verifica dei pagamenti
    const coach = await db.query(
      `insert into notifica (utente_id, tipo, dati, chiave)
       select utente_id, 'lancio_coach', '{}'::jsonb, 'lancio_coach:' || utente_id
         from profilo_coach where stripe_trasferimenti_attivi = false
       on conflict (chiave) do nothing`);
    const r = await db.query("select id, email, lingua from lista_attesa where avvisato_il is null order by id limit $1", [limite]);
    let inviate = 0, errori = 0;
    for (const x of r.rows) {
      try {
        await invia({ a: x.email, ...emailLancio(x.lingua, appUrl) });
        await db.query("update lista_attesa set avvisato_il = now() where id = $1", [x.id]);
        inviate++;
      } catch { errori++; }
    }
    return { inviate, errori, avvisi_coach: coach.rowCount };
  });

/* Lunedì in Italia, dalle 8 in poi. */
function eLunediMattina(ora: Date) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(ora);
  const giorno = p.find((x) => x.type === "weekday")?.value;
  const h = Number(p.find((x) => x.type === "hour")?.value);
  return giorno === "Mon" && h >= 8;
}

export async function numeriSettimana(db: Db, ora: Date) {
  const q = async (sql: string, p: unknown[] = [ora]) => Number((await db.query(sql, p)).rows[0].n);
  const settimana = "$1::timestamptz - interval '7 days'";
  return {
    coach_nuovi: await q(`select count(*) n from utente where eliminato_il is null and 'coach' = any(ruoli) and creato_il > ${settimana}`),
    coach_totali: await q("select count(*) n from utente where eliminato_il is null and 'coach' = any(ruoli)", []),
    // profilo pronto: presentazione scritta e almeno un'offerta attiva
    coach_profilo_completo: await q(`select count(*) n from profilo_coach c where c.candidatura <> 'chiusa' and length(trim(c.bio)) >= 20
                                       and exists (select 1 from offerta o where o.coach_id = c.utente_id and o.attiva)`, []),
    coach_senza_dati_fiscali: await q("select count(*) n from profilo_coach where codice_fiscale is null and candidatura <> 'chiusa'", []),
    piloti_nuovi: await q(`select count(*) n from utente where eliminato_il is null and 'pilota' = any(ruoli) and creato_il > ${settimana}`),
    account_eliminati: await q(`select count(*) n from utente where eliminato_il > ${settimana}`),
    lista_attesa_nuovi: await q(`select count(*) n from lista_attesa where creato_il > ${settimana}`),
    lista_attesa_totale: await q("select count(*) n from lista_attesa where avvisato_il is null", []),
    sessioni_confermate: await q(`select count(*) n from sessione where stato = 'confermata' and fine > ${settimana}`),
    contestazioni_aperte: await q("select count(*) n from contestazione where risolta_il is null", []),
    segnalazioni_aperte: await q("select count(*) n from segnalazione where stato = 'aperta'", []),
    lavori_in_errore: await q(`select count(*) n from esecuzione_lavoro where esito = 'errore' and iniziato_il > ${settimana}`),
    // Coach AI: chiamate al modello e costo (milionesimi di dollaro)
    coach_ai_chiamate: await q(`select count(*) n from coach_uso where creato_il > ${settimana}`),
    coach_ai_costo_micro: await q(`select coalesce(sum(costo_micro), 0) n from coach_uso where creato_il > ${settimana}`),
  };
}

export function testoRiepilogo(n: Awaited<ReturnType<typeof numeriSettimana>>, appUrl: string, accessoAnticipato: boolean) {
  const daFare: string[] = [];
  if (n.contestazioni_aperte) daFare.push(`• ${n.contestazioni_aperte} contestazioni da guardare`);
  if (n.segnalazioni_aperte) daFare.push(`• ${n.segnalazioni_aperte} segnalazioni di contenuti da guardare`);
  if (n.lavori_in_errore) daFare.push(`• ${n.lavori_in_errore} lavori pianificati finiti in errore (guarda i log su Render)`);
  return impagina({
    genere: "admin",
    oggetto: `CORDA: riepilogo della settimana${daFare.length ? ` — ${daFare.length} cose da guardare` : ""}`,
    etichetta: "Riepilogo settimanale", titolo: daFare.length ? `${daFare.length} cose da guardare` : "Tutto in ordine", saluto: "Ciao,",
    paragrafi: [accessoAnticipato ? "Il sito è in accesso anticipato." : "Il sito è aperto.", "Ultimi 7 giorni:"],
    elenco: [
      `coach nuovi: ${n.coach_nuovi} (in totale ${n.coach_totali}, con profilo completo ${n.coach_profilo_completo})`,
      `piloti nuovi: ${n.piloti_nuovi}`,
      `iscritti alla lista d'attesa: ${n.lista_attesa_nuovi} (in attesa in totale ${n.lista_attesa_totale})`,
      `sessioni confermate: ${n.sessioni_confermate}`,
      ...(n.account_eliminati ? [`account eliminati dagli utenti: ${n.account_eliminati}`] : []),
      ...(n.coach_ai_chiamate ? [`Coach AI: ${n.coach_ai_chiamate} chiamate all'AI, costo ${(n.coach_ai_costo_micro / 1e6).toFixed(2)} $`] : []),
      ...(accessoAnticipato ? [] : [`coach senza dati fiscali: ${n.coach_senza_dati_fiscali}`]),
    ],
    pulsante: { testo: "Apri CORDA", url: appUrl },
    dopo: [daFare.length ? "Da guardare:\n" + daFare.join("\n") : "Niente da fare questa settimana."],
  }, "it", appUrl);
}

/* Una volta a settimana: se nei 6 giorni prima un riepilogo è già partito, non si rimanda. */
export async function riepilogoSettimanale(db: Db, invia: Inviatore | null, appUrl: string, admin: string[], accessoAnticipato: boolean, ora = new Date(), forza = false) {
  if (!invia || admin.length === 0) return "email_spenta";
  if (!forza && !eLunediMattina(ora)) return "non_oggi";
  const gia = "select 1 from esecuzione_lavoro where lavoro = 'riepilogo_settimanale' and esito = 'ok' and iniziato_il > now() - interval '6 days'";
  if ((await db.query(gia)).rowCount) return "gia_inviato";
  return conTraccia(db, "riepilogo_settimanale", async () => {
    const n = await numeriSettimana(db, ora);
    const e = testoRiepilogo(n, appUrl, accessoAnticipato);
    for (const a of admin) await invia({ a, ...e });
    return n;
  });
}

/* Avviso agli amministratori a ogni nuova registrazione (pilota o coach),
   con i totali del momento. Passa dalla coda delle notifiche: se l'invio
   fallisce si ritenta al giro dopo, e non parte mai due volte. */
export async function avvisaAdminRegistrazione(db: Db, utenteId: string, ruolo: "pilota" | "coach") {
  const u = (await db.query("select nome, email from utente where id = $1", [utenteId])).rows[0];
  if (!u) return 0;
  const tot = (await db.query(
    `select count(*) filter (where 'pilota' = any(ruoli))::int as piloti,
            count(*) filter (where 'coach' = any(ruoli))::int as coach,
            (select count(*)::int from lista_attesa where avvisato_il is null) as attesa
       from utente where eliminato_il is null`)).rows[0];
  const r = await db.query(
    `insert into notifica (utente_id, tipo, dati, chiave)
     select a.id, 'nuova_registrazione', $2::jsonb, 'registrazione:' || $1::text || ':' || $3::text || ':' || a.id
       from utente a where 'admin' = any(a.ruoli) and a.id <> $1::uuid
     on conflict (chiave) do nothing`,
    [utenteId, JSON.stringify({ nome: u.nome, email: u.email, ruolo, piloti: tot.piloti, coach: tot.coach, attesa: tot.attesa }), ruolo]);
  return r.rowCount ?? 0;
}
