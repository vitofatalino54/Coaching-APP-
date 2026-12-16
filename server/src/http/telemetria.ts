/* Telemetria: l'app CORDA sul PC di chi guida legge i file di iRacing,
   li divide in giri (stesso codice di src/telemetria) e li manda qui.

   Collegamento dell'app, una volta sola:
   1. sul sito il pilota (o il coach) chiede un codice di 6 cifre;
   2. lo scrive nell'app, che riceve un token suo, valido finché non lo
      si scollega dal sito. Il token dell'app serve solo a inviare
      sessioni: non apre il resto dell'account.

   Invio di una sessione:
   1. l'app manda il riassunto (pista, auto, giri, condizioni) e riceve un
      indirizzo firmato per ogni giro;
   2. carica su R2 i campioni compressi di ogni giro;
   3. dice "fatto": il server controlla che ogni file ci sia e abbia la
      dimensione dichiarata, poi la sessione compare sul sito.
   Lo stesso file inviato due volte è la stessa sessione (impronta).

   Chi vede una sessione: chi l'ha registrata, il suo coach (allievo con ore
   o sessioni recenti) e, per il giro di riferimento, gli allievi del coach
   che l'ha registrata. */
import { indiceSessioni } from "../telemetria/indice.js";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { z } from "zod";
import type { Db, Q } from "../db.js";
import { inTx } from "../db.js";
import { err, ErroreCorda } from "../errori.js";
import type { Archivio } from "../archivio/archivio.js";
import { hashToken, type Utente, type Ruolo } from "../auth/auth.js";
import { eAllievo, MB } from "./materiali.js";
import { ATTIVA_MS, CANALI_LIVE, DIMENTICA_MS, Diretta } from "../telemetria/diretta.js";
import type { Gateway } from "../stripe/gateway.js";
import { registraCoachAi, type ConfigCoachAi } from "./coach-ai.js";
import { allinea, attivo, avviaAbbonamento, cambia, leggiAbbonamentoDb, recedi, recessoPossibile } from "../domain/abbonamento.js";

export const DURATA_CODICE_MIN = 10;
export const LIMITE_GIRO = 2 * MB;            // un giro compresso pesa ~60–100 kB
export const SPAZIO_UTENTE = 1024 * MB;       // 1 GB a testa, circa 500 sessioni
export const SESSIONI_AL_GIORNO = 50;
export const MAX_DISPOSITIVI = 5;

type Aiuti = {
  db: Db;
  telemetriaEmails: string;
  appUrl: string;
  archivio: Archivio | null;
  adesso: () => Date;
  io: (req: FastifyRequest) => Utente;
  conRuolo: (req: FastifyRequest, r: Ruolo) => Utente;
  gw: Gateway;
  sitoUrl: string;
  prezzoCents: number;
  recessoGiorni: number;
  accessoAnticipato?: boolean;
  chiave: (req: FastifyRequest) => string;
  coachAi?: ConfigCoachAi;
};

const Uuid = z.string().uuid();
const leggi = <T extends z.ZodTypeAny>(s: T, v: unknown): z.infer<T> => s.parse(v ?? {});
const testo = (max: number) => z.string().trim().max(max);
const intero = (min: number, max: number) => z.number().int().min(min).max(max);
const reale = (min: number, max: number) => z.number().finite().min(min).max(max);

const Condizioni = z.object({
  aria: reale(-60, 80), pista: reale(-60, 100), umidita: reale(0, 100),
  ventoKmh: reale(0, 300), ventoDa: reale(0, 360), cielo: testo(40), pioggia: reale(0, 100), asfalto: testo(40),
});
const GiroIn = z.object({
  numero: intero(1, 1000),
  tipo: z.enum(["uscita", "valido", "nonvalido", "rientro", "incompleto"]),
  tempo: reale(1, 3600).nullable(),
  daM: intero(-1000, 50000), aM: intero(-1000, 50000),
  incidenti: intero(0, 10000), fuoriPista: intero(0, 10_000_000),
  condizioni: Condizioni,
  dimensione: intero(1, LIMITE_GIRO),
});
export const SessioneIn = z.object({
  impronta: z.string().regex(/^[A-Za-z0-9_-]{16,100}$/),
  pista: testo(120).min(1), pistaId: intero(0, 1e9).nullable(), lunghezzaM: intero(0, 50000),
  settori: z.array(reale(0, 1)).max(50).optional(),
  auto: testo(120).min(1), autoId: intero(0, 1e9).nullable(),
  tipo: testo(60).default(""), gommatura: testo(60).default(""),
  inizio: z.string().datetime({ offset: true }).nullable(),
  giri: z.array(GiroIn).min(1).max(500)
    .refine((g) => new Set(g.map((x) => x.numero)).size === g.length, "numeri dei giri ripetuti"),
});

/* Diretta: un pacchetto al secondo, al massimo 30 s di arretrati (20 Hz) */
const MAX_PACCHETTO = 600;
const InfoLive = z.object({
  pista: testo(120).min(1), pistaId: intero(0, 1e9).nullable(), auto: testo(120).min(1), autoId: intero(0, 1e9).nullable(),
  lunghezzaM: intero(0, 50000), tipo: testo(60).default(""), settori: z.array(reale(0, 1)).max(50).optional(),
  condizioni: z.object({ aria: reale(-60, 80), pista: reale(-60, 100), umidita: reale(0, 100), ventoKmh: reale(0, 300), ventoDa: reale(0, 360),
    cielo: testo(40), asfalto: testo(40) }).optional(),
});
export const PacchettoIn = z.object({
  info: InfoLive.nullable().optional(),
  c: z.object(Object.fromEntries(CANALI_LIVE.map((k) => [k, z.array(z.number().finite()).max(MAX_PACCHETTO)])) as Record<(typeof CANALI_LIVE)[number], z.ZodArray<z.ZodNumber>>)
    .refine((c) => CANALI_LIVE.every((k) => c[k].length === c.t.length), "canali di lunghezza diversa"),
});

const hashCodice = (c: string) => createHash("sha256").update(`tele-codice:${c}`).digest("hex");

/* Chi può vedere le sessioni di `proprietario`? */
export async function puoVedere(q: Q, io: string, proprietario: string, ora: Date) {
  if (io === proprietario) return true;
  return (await eAllievo(q, io, proprietario, ora)) || (await eAllievo(q, proprietario, io, ora));
}

const giroPubblico = (g: any, url?: string) => ({
  id: g.id, numero: g.numero, tipo: g.tipo, tempo: g.tempo_ms == null ? null : g.tempo_ms / 1000,
  da_m: g.da_m, a_m: g.a_m, incidenti: g.incidenti, fuori_pista: g.fuori_pista, condizioni: g.condizioni,
  pronto: g.pronto, ...(url ? { url } : {}),
});

/* Canali che il sito disegna. Sospensioni e altezza da terra arrivano come
   s0…s3 e h0…h3 (ant. sx, ant. dx, post. sx, post. dx). Un canale che manca
   (file di un'app vecchia) torna pieno di zeri; h0…h3 e gomme mancano del tutto. */
const CANALI = ["m", "t", "v", "gas", "freno", "marcia", "rpm", "sterzo", "lat", "lon", "gLat", "gLon", "imbardata", "rotta", "abs", "fuori"] as const;
export type CampioniSito = { passo: number; gomme?: unknown } & Record<string, number[]>;
const numeri = (a: unknown, n: number): a is number[] => Array.isArray(a) && a.length === n && a.every((v) => typeof v === "number" && Number.isFinite(v));
export function campioniDa(z0: Uint8Array): CampioniSito | null {
  try {
    const j = JSON.parse(gunzipSync(z0, { maxOutputLength: 40 * MB }).toString("utf8"));
    const n = Array.isArray(j?.m) ? j.m.length : 0;
    if (n < 2 || n > 100000 || !(j.passo > 0)) return null;
    const o: any = { passo: Number(j.passo) };
    for (const k of CANALI) o[k] = numeri(j[k], n) ? j[k] : new Array(n).fill(0);
    for (let k = 0; k < 4; k++) o[`s${k}`] = numeri(j.sosp?.[k], n) ? j.sosp[k] : new Array(n).fill(0);
    if (numeri(j.tc, n)) o.tc = j.tc;
    if (Array.isArray(j.altezza) && [0, 1, 2, 3].every((k) => numeri(j.altezza[k], n))) for (let k = 0; k < 4; k++) o[`h${k}`] = j.altezza[k];
    const r = j.gomme?.ruote;
    const tre = (x: unknown) => Array.isArray(x) && x.length === 3 && x.every((v) => typeof v === "number" && Number.isFinite(v));
    if (Array.isArray(r) && r.length === 4 && r.every((x: any) => tre(x?.t) && tre(x?.tMax) && Number.isFinite(x?.p) && Number.isFinite(x?.pMax)))
      o.gomme = { ruote: r.map((x: any) => ({ t: x.t, tMax: x.tMax, p: x.p, pMax: x.pMax })) };
    if (o.m.some((v: number, i: number) => i > 0 && v <= o.m[i - 1])) return null;
    return o;
  } catch { return null; }
}

export function registraTelemetria(app: FastifyInstance, a: Aiuti) {
  const { db } = a;
  const archivio = () => {
    if (!a.archivio) throw err.servizio("L'archivio dei file non è ancora attivo: la telemetria non si può ancora salvare.");
    return a.archivio;
  };
  const idDa = (req: FastifyRequest, k = "id") => Uuid.parse((req.params as any)[k]);

  /* Chi la usa: amministratori e coach gratis; chi è in TELEMETRIA_EMAILS
     gratis (prova, "*" = tutti); gli altri con l'abbonamento attivo. */
  const elenco = a.telemetriaEmails.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  const gratis = (u: { ruoli: string[]; email: string }): "admin" | "coach" | "prova" | null =>
    u.ruoli.includes("admin") ? "admin" : u.ruoli.includes("coach") ? "coach"
      : elenco.includes("*") || elenco.includes(u.email.toLowerCase()) ? "prova" : null;
  const motivoAccesso = async (u: { id: string; ruoli: string[]; email: string }) =>
    gratis(u) ?? (attivo(await leggiAbbonamentoDb(db, u.id)) ? "abbonamento" as const : null);
  const NON_ATTIVA = () => new ErroreCorda(403, "telemetria_non_attiva", "La telemetria non è attiva per il tuo account.", "Abbonati dalla pagina Telemetria del sito: costa poco e la disdici quando vuoi.");
  const conTelemetria = async (req: FastifyRequest) => {
    const u = a.io(req);
    if (!(await motivoAccesso(u))) throw NON_ATTIVA();
    return u;
  };
  /* per l'app (che conosce solo l'id dell'utente) */
  const attivaPerId = async (utenteId: string) => {
    const r = await db.query("select id, ruoli, email from utente where id = $1", [utenteId]);
    return !!r.rows[0] && !!(await motivoAccesso(r.rows[0]));
  };

  app.get("/api/tele/accesso", async (req) => {
    const u = a.io(req);
    const q = leggi(z.object({ allinea: z.string().optional() }), req.query);
    let ab = await leggiAbbonamentoDb(db, u.id);
    // di ritorno dalla pagina di pagamento: si chiede lo stato a Stripe, senza aspettare il webhook
    if (q.allinea && ab?.stripe_subscription) ab = await allinea(db, a.gw, u.id, a.adesso()).catch(() => ab);
    const motivo = await motivoAccesso(u);
    const ora = a.adesso();
    return {
      attiva: !!motivo, motivo, app_url: a.appUrl || null, prezzo_cents: a.prezzoCents, recesso_giorni: a.recessoGiorni,
      abbonamento: ab && ab.stripe_subscription ? {
        stato: ab.stato, attivo: attivo(ab), disdetto: ab.disdetto, fine_periodo: ab.fine_periodo,
        recesso_possibile: recessoPossibile(ab, ora, a.recessoGiorni),
        recesso_fino: ab.iniziato_il ? new Date(new Date(ab.iniziato_il).getTime() + a.recessoGiorni * 86_400_000) : null,
      } : null,
    };
  });

  /* Abbonamento: il prezzo lo decide il server, il client chiede e basta */
  app.post("/api/tele/abbonamento", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const u = a.io(req);
    if (gratis(u)) throw err.regola("telemetria_gratis", "Per il tuo account la telemetria è già inclusa.", "Non serve abbonarsi.");
    // in accesso anticipato i pagamenti non sono ancora aperti: si abbona al lancio
    if (a.accessoAnticipato) throw err.regola("accesso_anticipato", "L'abbonamento alla telemetria si apre al lancio di CORDA.", "Ti avvisiamo noi via email il giorno dell'apertura.");
    return avviaAbbonamento(db, a.gw, { utenteId: u.id, email: u.email, prezzoCents: a.prezzoCents, appUrl: a.sitoUrl, ora: a.adesso() });
  });
  for (const azione of ["disdici", "riattiva"] as const)
    app.post(`/api/tele/abbonamento/${azione}`, async (req) => {
      const u = a.io(req);
      await cambia(db, a.gw, { utenteId: u.id, azione, ora: a.adesso() });
      return { ok: true };
    });
  app.post("/api/tele/abbonamento/recesso", async (req) => {
    const u = a.io(req);
    return recedi(db, a.gw, { utenteId: u.id, ora: a.adesso(), giorni: a.recessoGiorni });
  });

  /* l'app si presenta con il suo token; aggiorna l'ultimo uso */
  async function dispositivo(req: FastifyRequest) {
    const h = req.headers.authorization;
    const t = h?.startsWith("Bearer ") ? h.slice(7).trim() : "";
    if (!t.startsWith("app_")) throw new ErroreCorda(401, "app_non_collegata", "L'app non è collegata a un account CORDA.",
      "Sul sito apri Telemetria, chiedi un codice e scrivilo nell'app.");
    const r = await db.query(
      `update tele_dispositivo d set usato_il = $2 from utente u
        where d.token_hash = $1 and d.revocato_il is null and u.id = d.utente_id and u.eliminato_il is null
        returning d.id, d.utente_id, u.nome`, [hashToken(t), a.adesso()]);
    if (!r.rowCount) throw new ErroreCorda(401, "app_scollegata", "Questo PC è stato scollegato dal tuo account.",
      "Sul sito apri Telemetria, chiedi un nuovo codice e scrivilo nell'app.");
    return r.rows[0] as { id: string; utente_id: string; nome: string };
  }

  /* ── Diretta ──────────────────────────────────────────────────────
     Tenuta in memoria del server (un solo processo su Render): se il
     server riparte, la diretta riprende dal pacchetto successivo. */
  const dirette = new Map<string, { d: Diretta; nome: string }>();
  const tokenVisti = new Map<string, { id: string; utente_id: string; nome: string; attiva: boolean; fino: number }>();
  const pulisci = (ora: number) => { for (const [k, x] of dirette) if (ora - x.d.aggiornato > DIMENTICA_MS) dirette.delete(k); };
  /* l'app manda un pacchetto al secondo: il token si controlla sul database
     una volta al minuto, non a ogni pacchetto */
  async function dispositivoLive(req: FastifyRequest) {
    const h = req.headers.authorization, t = h?.startsWith("Bearer ") ? h.slice(7).trim() : "";
    const k = hashToken(t), ora = a.adesso().getTime(), x = tokenVisti.get(k);
    if (x && x.fino > ora) return x;
    const d = await dispositivo(req);
    const v = { ...d, attiva: await attivaPerId(d.utente_id), fino: ora + 60_000 };
    if (tokenVisti.size > 5000) tokenVisti.clear();
    tokenVisti.set(k, v);
    return v;
  }

  app.post("/api/tele/app/live", { bodyLimit: 512 * 1024, config: { rateLimit: { max: 240, timeWindow: "1 minute" } } }, async (req) => {
    const d = await dispositivoLive(req);
    if (!d.attiva) throw NON_ATTIVA();
    const b = leggi(PacchettoIn, req.body);
    const ora = a.adesso().getTime();
    pulisci(ora);
    let x = dirette.get(d.utente_id);
    if (!x) { x = { d: new Diretta(ora), nome: d.nome }; dirette.set(d.utente_id, x); }
    x.d.aggiungi(b.c, ora, b.info ?? undefined);
    return { ok: true };
  });

  /* chi è in diretta adesso, tra le persone che posso vedere */
  app.get("/api/tele/live", async (req) => {
    const u = await conTelemetria(req), ora = a.adesso();
    const o = [];
    for (const [id, x] of dirette) {
      if (ora.getTime() - x.d.aggiornato > ATTIVA_MS) continue;
      if (!(await puoVedere(db, u.id, id, ora))) continue;
      o.push({ utente_id: id, nome: x.nome, mia: id === u.id, pista: x.d.info?.pista ?? null, auto: x.d.info?.auto ?? null });
    }
    return { dirette: o };
  });

  const direttaDi = async (req: FastifyRequest) => {
    const u = await conTelemetria(req), id = idDa(req, "utente");
    if (!(await puoVedere(db, u.id, id, a.adesso()))) throw err.vietato("Non puoi vedere la telemetria di questa persona.");
    return dirette.get(id) ?? null;
  };
  app.get("/api/tele/live/:utente", { config: { rateLimit: { max: 300, timeWindow: "1 minute" } } }, async (req) => {
    const x = await direttaDi(req);
    const q = leggi(z.object({ giro: z.coerce.number().int().optional(), da: z.coerce.number().int().min(0).optional() }), req.query);
    if (!x) return { attiva: false };
    return { nome: x.nome, ...x.d.vista(a.adesso().getTime(), q.giro, q.da ?? 0) };
  });
  app.get("/api/tele/live/:utente/migliore", async (req) => {
    const x = await direttaDi(req);
    const m = x?.d.migliore;
    if (!m) throw err.nonTrovato("Il giro migliore");
    return { numero: m.numero, tempo: m.tempo, campioni: m.c };
  });

  /* ── Sito: collegare e scollegare l'app ─────────────────────────── */
  app.post("/api/tele/codice", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const u = await conTelemetria(req), ora = a.adesso();
    const codice = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const scade = new Date(ora.getTime() + DURATA_CODICE_MIN * 60_000);
    await db.query("delete from tele_codice where utente_id = $1 or scade_il < $2", [u.id, ora]); // un codice alla volta
    await db.query("insert into tele_codice (codice_hash, utente_id, scade_il) values ($1,$2,$3) on conflict (codice_hash) do nothing",
      [hashCodice(codice), u.id, scade]);
    return { codice, scade_il: scade.toISOString() };
  });

  app.get("/api/tele/dispositivi", async (req) => {
    const u = await conTelemetria(req);
    const r = await db.query(`select id, nome, versione_app, creato_il, usato_il from tele_dispositivo
      where utente_id = $1 and revocato_il is null order by creato_il desc`, [u.id]);
    return { dispositivi: r.rows };
  });

  app.delete("/api/tele/dispositivi/:id", async (req) => {
    const u = await conTelemetria(req);
    const r = await db.query("update tele_dispositivo set revocato_il = $3 where id = $1 and utente_id = $2 and revocato_il is null",
      [idDa(req), u.id, a.adesso()]);
    if (!r.rowCount) throw err.nonTrovato("Il PC");
    return { scollegato: true };
  });

  /* ── App: collegamento con il codice ────────────────────────────── */
  app.post("/api/tele/app/collega", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const b = leggi(z.object({ codice: z.string().trim().regex(/^\d{6}$/, "il codice è di 6 cifre"), nome: testo(60).min(1), versione: testo(30).optional() }), req.body);
    const ora = a.adesso();
    return inTx(db, async (tx) => {
      const c = await tx.query(
        `update tele_codice set usato_il = $2 where codice_hash = $1 and usato_il is null and scade_il > $2 returning utente_id`,
        [hashCodice(b.codice), ora]);
      const utenteId = c.rows[0]?.utente_id as string | undefined;
      if (!utenteId) throw err.regola("codice_non_valido", "Il codice non è valido o è scaduto.",
        "Sul sito chiedi un nuovo codice (vale 10 minuti) e scrivilo subito nell'app.");
      // oltre il limite si scollega il PC usato meno di recente
      await tx.query(`update tele_dispositivo set revocato_il = $2 where id in (
          select id from tele_dispositivo where utente_id = $1 and revocato_il is null
           order by coalesce(usato_il, creato_il) desc offset $3)`, [utenteId, ora, MAX_DISPOSITIVI - 1]);
      const token = "app_" + randomBytes(32).toString("base64url");
      await tx.query("insert into tele_dispositivo (utente_id, token_hash, nome, versione_app) values ($1,$2,$3,$4)",
        [utenteId, hashToken(token), b.nome, b.versione ?? null]);
      const u = await tx.query("select nome from utente where id = $1", [utenteId]);
      return { token, nome: u.rows[0].nome };
    });
  });

  app.get("/api/tele/app/io", async (req) => {
    const d = await dispositivo(req);
    return { nome: d.nome };
  });

  /* ── App: invio di una sessione ─────────────────────────────────── */
  app.post("/api/tele/app/sessioni", { bodyLimit: 1 * MB, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req) => {
    const d = await dispositivo(req);
    if (!(await attivaPerId(d.utente_id))) throw NON_ATTIVA();
    const s = leggi(SessioneIn, req.body);
    const arch = archivio(), ora = a.adesso();
    const res = await inTx(db, async (tx) => {
      await tx.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`tele:${d.utente_id}`]);
      const gia = await tx.query("select id, stato from tele_sessione where utente_id = $1 and impronta = $2 and eliminata_il is null",
        [d.utente_id, s.impronta]);
      if (gia.rowCount) {
        // stesso file: si riprende da dove si era interrotto
        const g = await tx.query("select numero, chiave, dimensione, pronto from tele_giro where sessione_id = $1 order by numero", [gia.rows[0].id]);
        return { id: gia.rows[0].id as string, stato: gia.rows[0].stato as string, giri: g.rows };
      }
      const oggi = await tx.query("select count(*)::int as n from tele_sessione where utente_id = $1 and creata_il > $2::timestamptz - interval '1 day'",
        [d.utente_id, ora]);
      if (oggi.rows[0].n >= SESSIONI_AL_GIORNO)
        throw err.regola("troppe_sessioni", `Hai già inviato ${SESSIONI_AL_GIORNO} sessioni nelle ultime 24 ore.`, "Le altre partiranno da sole domani.");
      const usato = await tx.query(`select coalesce(sum(g.dimensione),0)::bigint as b from tele_giro g join tele_sessione s on s.id = g.sessione_id
        where s.utente_id = $1 and s.eliminata_il is null`, [d.utente_id]);
      const nuovo = s.giri.reduce((t, g) => t + g.dimensione, 0);
      if (usato.rows[0].b + nuovo > SPAZIO_UTENTE)
        throw err.regola("spazio_telemetria_esaurito", "Lo spazio per la telemetria è pieno.", "Sul sito elimina le sessioni vecchie che non ti servono più.");
      const r = await tx.query(
        `insert into tele_sessione (utente_id, dispositivo_id, impronta, pista, pista_id, lunghezza_m, auto, auto_id, tipo, gommatura, iniziata_il, creata_il, settori)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
        [d.utente_id, d.id, s.impronta, s.pista, s.pistaId, s.lunghezzaM, s.auto, s.autoId, s.tipo, s.gommatura, s.inizio, a.adesso(),
          s.settori && s.settori.length >= 2 ? JSON.stringify(s.settori) : null]);
      const id = r.rows[0].id as string;
      const giri = [];
      for (const g of s.giri) {
        const chiave = `tele/${d.utente_id}/${id}/${g.numero}.json.gz`;
        await tx.query(
          `insert into tele_giro (sessione_id, numero, tipo, tempo_ms, da_m, a_m, incidenti, fuori_pista, condizioni, chiave, dimensione)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [id, g.numero, g.tipo, g.tempo == null ? null : Math.round(g.tempo * 1000), g.daM, g.aM, g.incidenti, g.fuoriPista, g.condizioni, chiave, g.dimensione]);
        giri.push({ numero: g.numero, chiave, dimensione: g.dimensione, pronto: false });
      }
      return { id, stato: "in_caricamento", giri };
    });
    const caricamenti = [];
    for (const g of res.giri) if (!g.pronto)
      caricamenti.push({ numero: g.numero, url: await arch.urlCaricamento({ chiave: g.chiave, tipo: "application/gzip", dimensione: g.dimensione }) });
    return { id: res.id, stato: res.stato, caricamenti, tipo: "application/gzip" };
  });

  app.post("/api/tele/app/sessioni/:id/fatto", { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (req) => {
    const d = await dispositivo(req), id = idDa(req), arch = archivio();
    const g = await db.query(
      `select g.id, g.numero, g.chiave, g.dimensione, g.pronto from tele_giro g join tele_sessione s on s.id = g.sessione_id
        where s.id = $1 and s.utente_id = $2 and s.eliminata_il is null order by g.numero`, [id, d.utente_id]);
    if (!g.rowCount) throw err.nonTrovato("La sessione");
    const mancanti: number[] = [];
    for (const x of g.rows) {
      if (x.pronto) continue;
      const dim = await arch.dimensione(x.chiave);
      if (dim === x.dimensione) await db.query("update tele_giro set pronto = true where id = $1", [x.id]);
      else mancanti.push(x.numero);
    }
    if (!mancanti.length) await db.query("update tele_sessione set stato = 'pronta' where id = $1", [id]);
    return { pronta: !mancanti.length, mancanti };
  });

  /* ── Sito: elenco, dettaglio, eliminazione ──────────────────────── */
  const sintesi = `select s.id, s.utente_id, s.pista, s.pista_id, s.lunghezza_m, s.auto, s.auto_id, s.tipo, s.gommatura, s.iniziata_il, s.creata_il,
      coalesce(s.settori, (select x.settori from tele_sessione x where x.pista_id = s.pista_id and x.settori is not null
        order by x.creata_il desc limit 1)) as settori,
      (select count(*)::int from tele_giro g where g.sessione_id = s.id) as giri,
      (select g.condizioni from tele_giro g where g.sessione_id = s.id order by (g.tipo = 'valido') desc, g.numero limit 1) as condizioni,
      (select min(tempo_ms) from tele_giro g where g.sessione_id = s.id and g.tipo = 'valido') as migliore_ms,
      (select g.condizioni from tele_giro g where g.sessione_id = s.id and g.tipo = 'valido' order by g.tempo_ms, g.numero limit 1) as condizioni_migliore
    from tele_sessione s`;

  app.get("/api/tele/sessioni", async (req) => {
    const u = await conTelemetria(req);
    const q = leggi(z.object({ utente: Uuid.optional() }), req.query);
    const chi = q.utente ?? u.id;
    if (!(await puoVedere(db, u.id, chi, a.adesso()))) throw err.vietato("Non puoi vedere la telemetria di questa persona.");
    const r = await db.query(`${sintesi} where s.utente_id = $1 and s.stato = 'pronta' and s.eliminata_il is null
      order by coalesce(s.iniziata_il, s.creata_il) desc limit 200`, [chi]);
    // indice della pista: le condizioni del giro migliore, confrontate tra
    // sessioni con la stessa pista e la stessa auto (telemetria/indice.ts)
    const righe = r.rows.map(({ condizioni_migliore, ...x }) => ({ ...x, migliore: x.migliore_ms == null ? null : x.migliore_ms / 1000, cond_indice: condizioni_migliore ?? x.condizioni }));
    return { sessioni: indiceSessioni(righe.map((x) => ({ ...x, condizioni: x.cond_indice })))
      .map(({ cond_indice, ...x }, i) => ({ ...x, condizioni: righe[i]!.condizioni })) };
  });

  app.get("/api/tele/sessioni/:id", async (req) => {
    const u = await conTelemetria(req), id = idDa(req), arch = archivio();
    const s = await db.query(`${sintesi} where s.id = $1 and s.stato = 'pronta' and s.eliminata_il is null`, [id]);
    const x = s.rows[0];
    if (!x || !(await puoVedere(db, u.id, x.utente_id, a.adesso()))) throw err.nonTrovato("La sessione");
    const nome = (await db.query("select nome from utente where id = $1", [x.utente_id])).rows[0]?.nome ?? "";
    const g = await db.query("select * from tele_giro where sessione_id = $1 order by numero", [id]);
    const giri = [];
    for (const r of g.rows) giri.push(giroPubblico(r, r.pronto ? await arch.urlScaricamento({ chiave: r.chiave, nomeFile: `giro-${r.numero}.json.gz` }) : undefined));
    delete x.condizioni_migliore;
    return { sessione: { ...x, nome, mia: x.utente_id === u.id, migliore: x.migliore_ms == null ? null : x.migliore_ms / 1000 }, giri };
  });

  /* I campioni di un giro per i grafici della dashboard. Li legge il server
     da R2 (niente CORS da configurare), li decomprime e restituisce solo i
     canali che il sito disegna. Un giro non cambia mai: si può tenere in cache. */
  app.get("/api/tele/sessioni/:id/giri/:numero", async (req, reply) => {
    const u = await conTelemetria(req), id = idDa(req), arch = archivio();
    const numero = z.coerce.number().int().min(1).max(500).parse((req.params as any).numero);
    const r = await db.query(
      `select g.chiave, s.utente_id from tele_giro g join tele_sessione s on s.id = g.sessione_id
        where s.id = $1 and g.numero = $2 and g.pronto and s.stato = 'pronta' and s.eliminata_il is null`, [id, numero]);
    const x = r.rows[0];
    if (!x || !(await puoVedere(db, u.id, x.utente_id, a.adesso()))) throw err.nonTrovato("Il giro");
    const z0 = await arch.leggi(x.chiave, LIMITE_GIRO);
    if (!z0) throw err.nonTrovato("Il giro");
    const c = campioniDa(z0);
    if (!c) throw err.servizio("Il file di questo giro è danneggiato: rimandalo dall'app o eliminalo.");
    reply.header("Cache-Control", "private, max-age=86400");
    return c;
  });

  /* Giri di riferimento per pista e auto: il migliore giro valido dei miei
     coach (per un pilota) o il mio (per un coach). */
  app.get("/api/tele/riferimenti", async (req) => {
    const u = await conTelemetria(req), ora = a.adesso();
    const q = leggi(z.object({ pista_id: z.coerce.number().int(), auto_id: z.coerce.number().int() }), req.query);
    const r = await db.query(
      `select distinct on (s.utente_id) s.utente_id, u.nome, s.id as sessione_id, g.numero, g.tempo_ms, g.condizioni, s.iniziata_il
         from tele_giro g join tele_sessione s on s.id = g.sessione_id join utente u on u.id = s.utente_id
        where s.pista_id = $1 and s.auto_id = $2 and s.stato = 'pronta' and s.eliminata_il is null and g.tipo = 'valido' and g.pronto
          and 'coach' = any(u.ruoli)
        order by s.utente_id, g.tempo_ms`, [q.pista_id, q.auto_id]);
    const miei = [];
    for (const x of r.rows) if (x.utente_id === u.id || (await eAllievo(db, x.utente_id, u.id, ora)))
      miei.push({ coach_id: x.utente_id, nome: x.nome, sessione_id: x.sessione_id, numero: x.numero, tempo: x.tempo_ms / 1000, condizioni: x.condizioni, iniziata_il: x.iniziata_il });
    return { riferimenti: miei };
  });

  app.delete("/api/tele/sessioni/:id", async (req) => {
    const u = await conTelemetria(req), id = idDa(req);
    const r = await db.query("update tele_sessione set eliminata_il = $3 where id = $1 and utente_id = $2 and eliminata_il is null returning id",
      [id, u.id, a.adesso()]);
    if (!r.rowCount) throw err.nonTrovato("La sessione");
    await db.query("delete from coach_debrief where sessione_id = $1", [id]);
    await db.query("delete from coach_messaggio where sessione_id = $1", [id]);
    const g = await db.query("delete from tele_giro where sessione_id = $1 returning chiave", [id]);
    if (a.archivio) for (const x of g.rows) await a.archivio.elimina(x.chiave).catch(() => {});
    return { eliminata: true };
  });

  if (a.coachAi) registraCoachAi(app, { ...a.coachAi, db, archivio: a.archivio, adesso: a.adesso, io: a.io, conTelemetria });
}

/* Lavoro pianificato: toglie le sessioni rimaste a metà da più di un giorno
   (l'app si è chiusa durante l'invio) e i codici scaduti. */
export async function puliziaTelemetria(db: Db, archivio: Archivio | null, ora: Date) {
  await db.query("delete from tele_codice where scade_il < $1::timestamptz - interval '1 day'", [ora]);
  const s = await db.query(`update tele_sessione set eliminata_il = $1
    where stato = 'in_caricamento' and eliminata_il is null and creata_il < $1::timestamptz - interval '1 day' returning id`, [ora]);
  let file = 0;
  for (const x of s.rows) {
    const g = await db.query("delete from tele_giro where sessione_id = $1 returning chiave", [x.id]);
    if (archivio) for (const k of g.rows) { await archivio.elimina(k.chiave).catch(() => {}); file++; }
  }
  return { sessioni_tolte: s.rowCount, file_tolti: file };
}
