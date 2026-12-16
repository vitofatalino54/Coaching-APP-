/* Coach AI sul sito.

   Debrief di una sessione: si calcola la prima volta che qualcuno lo apre
   (pilota o suo coach) e si salva. Si rifà da solo quando cambiano il giro
   di riferimento del coach, i compiti o la disponibilità dell'AI (firma).
   Così si paga l'AI solo per i debrief che qualcuno legge.

   Chi ha l'AI: l'AI scrive per le sessioni dei piloti con il Coach AI
   (COACH_AI_EMAILS, "*" = tutti con la telemetria; gli admin sempre) e
   solo se su Render c'è ANTHROPIC_API_KEY. Altrimenti il debrief è quello
   automatico (stesse misure, frasi fisse).

   Costi sotto controllo: domande al giorno e al mese per pilota, tetto di
   spesa del mese per tutto il sito; superato il tetto l'AI si ferma da sola
   e torna il testo automatico. Ogni chiamata è registrata in coach_uso. */
import type { FastifyInstance, FastifyRequest } from "fastify";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { Db } from "../db.js";
import { err, ErroreCorda } from "../errori.js";
import type { Archivio } from "../archivio/archivio.js";
import type { Utente } from "../auth/auth.js";
import { eAllievo } from "./materiali.js";
import { campioniDa, LIMITE_GIRO, puoVedere } from "./telemetria.js";
import { calcolaMisure, curveDelGiro, type CampioniGiro, type Compito, type Misure } from "../coach/misure.js";
import { costoMicro, scriviDebrief, scriviRisposta, type Lingua, type Scrittore, type Uso } from "../coach/ai.js";

export type ConfigCoachAi = {
  emails: string;
  scrittore: Scrittore | null;
  domandeGiorno: number;
  domandeMese: number;
  spesaMeseUsd: number;
};
type Aiuti = ConfigCoachAi & {
  db: Db;
  archivio: Archivio | null;
  adesso: () => Date;
  io: (req: FastifyRequest) => Utente;
  conTelemetria: (req: FastifyRequest) => Promise<Utente>;
};

const Uuid = z.string().uuid();
const LinguaQ = z.enum(["it", "en", "es", "fr"]).catch("it");
const MAX_GIRI = 40;

export function registraCoachAi(app: FastifyInstance, a: Aiuti) {
  const { db } = a;
  const elenco = a.emails.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  const conCoachAi = (u: { ruoli: string[]; email: string }) =>
    u.ruoli.includes("admin") || elenco.includes("*") || elenco.includes(u.email.toLowerCase());

  /* l'AI si ferma da sola se la spesa del mese supera il tetto */
  const spesaMese = async (ora: Date) => Number((await db.query(
    "select coalesce(sum(costo_micro), 0) n from coach_uso where creato_il >= date_trunc('month', $1::timestamptz)", [ora])).rows[0].n) / 1e6;
  const scrittore = async (ora: Date) => (a.scrittore && (await spesaMese(ora)) < a.spesaMeseUsd ? a.scrittore : null);
  const registra = (utenteId: string, tipo: "debrief" | "domanda") => async (u: Uso) => {
    await db.query(`insert into coach_uso (utente_id, tipo, modello, input, output, cache_scritti, cache_letti, costo_micro)
                    values ($1,$2,$3,$4,$5,$6,$7,$8)`, [utenteId, tipo, u.modello, u.input, u.output, u.cache_scritti, u.cache_letti, costoMicro(u)]);
  };

  const sessione = async (id: string, io: string, ora: Date) => {
    const r = await db.query(`select s.id, s.utente_id, s.pista, s.pista_id, s.auto, s.auto_id, s.lunghezza_m, s.gommatura, u.ruoli, u.email
                                from tele_sessione s join utente u on u.id = s.utente_id
                               where s.id = $1 and s.stato = 'pronta' and s.eliminata_il is null`, [id]);
    const s = r.rows[0];
    if (!s || !(await puoVedere(db, io, s.utente_id, ora))) throw err.nonTrovato("La sessione");
    return s;
  };

  const leggiGiro = async (chiave: string): Promise<CampioniGiro | null> => {
    if (!a.archivio) return null;
    const z0 = await a.archivio.leggi(chiave, LIMITE_GIRO);
    const c = z0 && campioniDa(z0);
    return c ? (c as unknown as CampioniGiro) : null;
  };

  /* giro di riferimento: il migliore giro valido di un coach del pilota, stessa pista e auto */
  const riferimento = async (s: any, ora: Date) => {
    if (s.pista_id == null || s.auto_id == null) return null;
    const r = await db.query(
      `select distinct on (s.utente_id) s.utente_id, u.nome, s.id as sessione_id, s.gommatura, g.numero, g.tempo_ms, g.condizioni, g.chiave
         from tele_giro g join tele_sessione s on s.id = g.sessione_id join utente u on u.id = s.utente_id
        where s.pista_id = $1 and s.auto_id = $2 and s.stato = 'pronta' and s.eliminata_il is null and g.tipo = 'valido' and g.pronto
          and 'coach' = any(u.ruoli) and s.utente_id <> $3
        order by s.utente_id, g.tempo_ms`, [s.pista_id, s.auto_id, s.utente_id]);
    const miei = [];
    for (const x of r.rows) if (await eAllievo(db, x.utente_id, s.utente_id, ora)) miei.push(x);
    miei.sort((p, q) => p.tempo_ms - q.tempo_ms);
    return miei[0] ?? null;
  };

  const compiti = async (s: any): Promise<Compito[]> => (await db.query(
    `select id, tipo, curva, soglia::float8 as soglia, testo, pista_id, auto_id from compito
      where pilota_id = $1 and not fatto
        and (pista_id is null or (pista_id = $2 and auto_id = $3))
      order by creato_il desc limit 10`, [s.utente_id, s.pista_id, s.auto_id])).rows;

  /* misure e testo del debrief, con firma; uno alla volta per sessione e lingua */
  const inCorso = new Map<string, Promise<any>>();
  async function debrief(s: any, lingua: Lingua, ora: Date) {
    const rif = await riferimento(s, ora);
    const cc = await compiti(s);
    const ai = conCoachAi(s) ? await scrittore(ora) : null;
    const firma = createHash("sha256").update(JSON.stringify({
      v: 1, rif: rif ? `${rif.sessione_id}:${rif.numero}` : null, compiti: cc, ai: ai ? ai.modello : null,
    })).digest("hex").slice(0, 32);
    const gia = (await db.query("select * from coach_debrief where sessione_id = $1 and lingua = $2", [s.id, lingua])).rows[0];
    if (gia && gia.firma === firma) return gia;

    const k = `${s.id}:${lingua}`;
    if (inCorso.has(k)) return inCorso.get(k);
    const p = (async () => {
      const g = await db.query(`select numero, tempo_ms, chiave, condizioni from tele_giro
                                 where sessione_id = $1 and tipo = 'valido' and pronto order by tempo_ms limit $2`, [s.id, MAX_GIRI]);
      if (!g.rowCount) return null;
      const giri = [];
      for (const x of g.rows) { const c = await leggiGiro(x.chiave); if (c) giri.push({ numero: x.numero, tempo: x.tempo_ms / 1000, c }); }
      const cRif = rif ? await leggiGiro(rif.chiave) : null;
      const m = calcolaMisure({
        pistaId: s.pista_id, lunghezzaM: s.lunghezza_m, giri, condizioni: g.rows[0].condizioni, gommatura: s.gommatura,
        riferimento: rif && cRif ? { nome: rif.nome.split(" ")[0], tempo: rif.tempo_ms / 1000, c: cRif, condizioni: rif.condizioni, gommatura: rif.gommatura } : null,
        compiti: cc,
      });
      if (!m) return null;
      const t = await scriviDebrief(ai, m, lingua, registra(s.utente_id, "debrief"));
      const r = await db.query(
        `insert into coach_debrief (sessione_id, lingua, firma, misure, testo, fonte, creato_il) values ($1,$2,$3,$4,$5,$6,$7)
         on conflict (sessione_id, lingua) do update set firma = excluded.firma, misure = excluded.misure, testo = excluded.testo,
           fonte = excluded.fonte, creato_il = excluded.creato_il returning *`,
        [s.id, lingua, firma, JSON.stringify(m), JSON.stringify(t.dati), t.fonte, ora]);
      return r.rows[0];
    })().finally(() => inCorso.delete(k));
    inCorso.set(k, p);
    return p;
  }

  const contaDomande = async (utenteId: string, ora: Date) => (await db.query(
    `select count(*) filter (where creato_il > $2::timestamptz - interval '1 day')::int as giorno,
            count(*) filter (where creato_il >= date_trunc('month', $2::timestamptz))::int as mese
       from coach_messaggio where utente_id = $1 and ruolo = 'pilota'`, [utenteId, ora])).rows[0] as { giorno: number; mese: number };

  const statoChat = async (u: Utente, s: any, ora: Date) => {
    const mia = s.utente_id === u.id;
    const attivo = mia && conCoachAi(u);
    const c = attivo ? await contaDomande(u.id, ora) : { giorno: 0, mese: 0 };
    const disponibile = attivo && !!(await scrittore(ora));
    return {
      attiva: attivo, disponibile,
      motivo: !mia ? "non_tua" : !attivo ? "non_attivo" : !disponibile ? "in_arrivo" : null,
      domande_oggi: c.giorno, limite_giorno: a.domandeGiorno, domande_mese: c.mese, limite_mese: a.domandeMese,
    };
  };

  /* ── Rotte ─────────────────────────────────────────────────────── */
  app.get("/api/coach-ai/sessioni/:id", async (req) => {
    const u = await a.conTelemetria(req), ora = a.adesso();
    const id = Uuid.parse((req.params as any).id);
    const lingua = LinguaQ.parse((req.query as any)?.lingua);
    const s = await sessione(id, u.id, ora);
    const d = await debrief(s, lingua, ora);
    const msg = await db.query("select id, ruolo, testo, creato_il from coach_messaggio where sessione_id = $1 order by id limit 200", [id]);
    return {
      debrief: d ? { misure: d.misure as Misure, testo: d.testo, fonte: d.fonte, creato_il: d.creato_il } : null,
      messaggi: msg.rows,
      chat: await statoChat(u, s, ora),
    };
  });

  app.post("/api/coach-ai/sessioni/:id/domande", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const u = await a.conTelemetria(req), ora = a.adesso();
    const id = Uuid.parse((req.params as any).id);
    const b = z.object({ testo: z.string().trim().min(2).max(1000), lingua: LinguaQ }).parse(req.body ?? {});
    const s = await sessione(id, u.id, ora);
    const st = await statoChat(u, s, ora);
    if (st.motivo === "non_tua") throw err.vietato("Al Coach AI può fare domande solo chi ha guidato la sessione.");
    if (st.motivo === "non_attivo") throw new ErroreCorda(403, "coach_ai_non_attivo", "Il Coach AI non è attivo per il tuo account.", "Arriva con il piano con il Coach AI: ti avvisiamo noi.");
    if (st.motivo === "in_arrivo") throw new ErroreCorda(503, "coach_ai_in_pausa", "Il Coach AI per ora non risponde alle domande.", "Il debrief automatico qui sopra funziona lo stesso. Riprova più tardi o chiedi al tuo coach.");
    if (st.domande_oggi >= a.domandeGiorno) throw err.regola("limite_giorno", `Hai fatto ${a.domandeGiorno} domande nelle ultime 24 ore: è il massimo.`, "Riprova domani, oppure scrivi al tuo coach in chat.");
    if (st.domande_mese >= a.domandeMese) throw err.regola("limite_mese", `Hai fatto ${a.domandeMese} domande questo mese: è il massimo.`, "Si riparte il primo del mese. Intanto puoi scrivere al tuo coach in chat.");
    const d = await debrief(s, b.lingua, ora);
    if (!d) throw err.regola("senza_giri", "Questa sessione non ha giri validi da analizzare.", "Fai qualche giro valido e manda la sessione dall'app.");
    const storico = (await db.query("select ruolo, testo from coach_messaggio where sessione_id = $1 order by id desc limit 6", [id])).rows.reverse();
    await db.query("insert into coach_messaggio (sessione_id, utente_id, ruolo, testo, creato_il) values ($1,$2,'pilota',$3,$4)", [id, u.id, b.testo, ora]);
    const ai = (await scrittore(ora))!;
    let testo: string | null = null;
    try {
      testo = (await scriviRisposta(ai, d.misure, b.testo, storico, b.lingua, registra(u.id, "domanda"))).testo;
    } catch (e) { console.error("coach ai, domanda:", (e as Error).message); }
    const risposta = testo ?? ({
      it: "Non sono sicuro di poter rispondere con i dati di questa sessione. Chiedilo al tuo coach: vede la stessa telemetria.",
      en: "I'm not sure I can answer from this session's data. Ask your coach: they can see the same telemetry.",
      es: "No estoy seguro de poder responder con los datos de esta sesión. Pregúntale a tu coach: ve la misma telemetría.",
      fr: "Je ne suis pas sûr de pouvoir répondre avec les données de cette session. Demande à ton coach : il voit la même télémétrie.",
    } as const)[b.lingua];
    const r = await db.query("insert into coach_messaggio (sessione_id, utente_id, ruolo, testo, creato_il) values ($1,$2,'ai',$3,$4) returning id, ruolo, testo, creato_il",
      [id, u.id, risposta, ora]);
    return { messaggio: r.rows[0], chat: await statoChat(u, s, ora) };
  });

  /* Per i compiti misurabili: le combinazioni pista/auto su cui il coach ha
     un giro valido, e le curve del suo giro migliore. */
  app.get("/api/coach-ai/combinazioni", async (req) => {
    const u = await a.conTelemetria(req);
    if (!u.ruoli.includes("coach")) throw err.vietato("Solo per i coach.");
    const r = await db.query(
      `select distinct on (s.pista_id, s.auto_id) s.pista_id, s.auto_id, s.pista, s.auto, g.tempo_ms
         from tele_giro g join tele_sessione s on s.id = g.sessione_id
        where s.utente_id = $1 and s.stato = 'pronta' and s.eliminata_il is null and g.tipo = 'valido' and g.pronto
          and s.pista_id is not null and s.auto_id is not null
        order by s.pista_id, s.auto_id, g.tempo_ms`, [u.id]);
    return { combinazioni: r.rows.map((x) => ({ pista_id: x.pista_id, auto_id: x.auto_id, pista: x.pista, auto: x.auto, tempo: x.tempo_ms / 1000 })) };
  });
  app.get("/api/coach-ai/curve", async (req) => {
    const u = await a.conTelemetria(req);
    if (!u.ruoli.includes("coach")) throw err.vietato("Solo per i coach.");
    const q = z.object({ pista_id: z.coerce.number().int(), auto_id: z.coerce.number().int() }).parse(req.query ?? {});
    const r = await db.query(
      `select s.pista_id, s.lunghezza_m, g.chiave from tele_giro g join tele_sessione s on s.id = g.sessione_id
        where s.utente_id = $1 and s.pista_id = $2 and s.auto_id = $3 and s.stato = 'pronta' and s.eliminata_il is null
          and g.tipo = 'valido' and g.pronto order by g.tempo_ms limit 1`, [u.id, q.pista_id, q.auto_id]);
    const x = r.rows[0];
    if (!x) throw err.nonTrovato("Il tuo giro su questa pista con questa auto");
    const c = await leggiGiro(x.chiave);
    if (!c) throw err.servizio("Il file del tuo giro non si legge: rimandalo dall'app.");
    return { curve: curveDelGiro(c, x.pista_id, x.lunghezza_m) };
  });
}
