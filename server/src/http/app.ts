import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { z, ZodError } from "zod";
import { bpCommissione, type Config, type Regole } from "../config.js";
import type { Db } from "../db.js";
import { inTx } from "../db.js";
import { err, ErroreCorda } from "../errori.js";
import type { Gateway } from "../stripe/gateway.js";
import * as auth from "../auth/auth.js";
import type { Utente } from "../auth/auth.js";
import { avviaAcquisto } from "../domain/acquisti.js";
import { alloca, cancella, conferma, contesta, risolvi, sposta } from "../domain/sessioni.js";
import { calcolaRimborso, rimborsa } from "../domain/rimborsi.js";
import { slotLiberi } from "../domain/disponibilita.js";
import { unaVolta } from "../domain/idempotenza.js";
import { creditoPilota, oreTotaliPilota, portafoglioPilota } from "../domain/registro.js";
import { estrattoCoach } from "../domain/liquidazioni.js";
import { FirmaNonValida, trattaEvento, verificaFirma } from "../stripe/webhook.js";
import { inviaNotifiche, type Inviatore } from "../email/invio.js";
import type { Archivio } from "../archivio/archivio.js";
import { registraMateriali } from "./materiali.js";
import { registraGuida } from "./guida.js";
import { scrittoreAnthropic, type Scrittore } from "../coach/ai.js";
import { registraTelemetria } from "./telemetria.js";
import { chiudiPerEliminazione } from "../domain/abbonamento.js";
import { avvisaAdminRegistrazione } from "../jobs/comunicazioni.js";
import { controllaEliminabile, eliminaAccount, ostacoli, type Esito } from "../domain/eliminazione.js";
import { impagina, EMAIL_INFO } from "../email/modello.js";

declare module "fastify" {
  interface FastifyRequest { utente?: Utente; token?: string }
}

/* Link della sessione: solo https e solo Discord, Zoom o Google Meet
   (un link qualsiasi aprirebbe al pilota un sito scelto da altri). */
export function piattaformaSessione(link: string): "discord" | "zoom" | "meet" | null {
  let u: URL;
  try { u = new URL(link); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const h = u.hostname.toLowerCase();
  if (["discord.gg", "discord.com", "www.discord.com", "discordapp.com", "www.discordapp.com"].includes(h)) return "discord";
  if (h === "zoom.us" || h.endsWith(".zoom.us")) return "zoom";
  if (h === "meet.google.com") return "meet";
  return null;
}

export type Dipendenze = { db: Db; gw: Gateway; cfg: Config; regole: Regole; adesso?: () => Date; invia?: Inviatore | null; archivio?: Archivio | null;
  scrittore?: Scrittore | null };

const Uuid = z.string().uuid();
const Istante = z.string().datetime({ offset: true }).transform((s) => new Date(s));
const leggi = <T extends z.ZodTypeAny>(s: T, v: unknown): z.infer<T> => s.parse(v ?? {});

export async function creaApp(d: Dipendenze) {
  const adesso = d.adesso ?? (() => new Date());
  // log senza corpi né intestazioni: niente token o dati di pagamento nei log
  const app = Fastify({
    logger: process.env.NODE_ENV === "test" ? false : { redact: ["req.headers.authorization", "req.headers.cookie"] },
    bodyLimit: 256 * 1024, trustProxy: d.cfg.TRUST_PROXY,
  });

  await app.register(cors, {
    origin: d.cfg.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean),
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Authorization", "Content-Type", "Idempotency-Key"],
  });
  /* Limiti per indirizzo: su Render davanti al server c'è Cloudflare, che
     scrive in CF-Connecting-IP l'indirizzo vero di chi si collega (e
     sovrascrive quello mandato dal browser). X-Forwarded-For invece lo può
     scrivere chiunque, quindi non si usa per contare i tentativi. */
  await app.register(rateLimit, { global: false, keyGenerator: (req) => {
    const cf = req.headers["cf-connecting-ip"];
    return (typeof cf === "string" && cf) || req.socket.remoteAddress || req.ip;
  } });

  app.setErrorHandler((e: any, _req, rep) => {
    if (e instanceof ErroreCorda) return rep.status(e.stato).send(e.toJSON());
    if (e instanceof ZodError)
      return rep.status(400).send({ errore: { codice: "dati_non_validi", cosa: "Alcuni dati inviati non sono validi.",
        azione: "Correggi i campi indicati e riprova.", dati: { campi: e.issues.map((i) => ({ campo: i.path.join("."), problema: i.message })) } } });
    if (e?.statusCode === 429)
      return rep.status(429).send({ errore: { codice: "troppe_richieste", cosa: "Troppi tentativi in poco tempo.", azione: "Aspetta un minuto e riprova." } });
    if (e?.code === "23505")
      return rep.status(409).send({ errore: { codice: "conflitto", cosa: "L'operazione è in conflitto con un'altra appena eseguita.", azione: "Ricarica i dati e riprova." } });
    if (e?.statusCode && e.statusCode < 500)
      return rep.status(e.statusCode).send({ errore: { codice: "richiesta_non_valida", cosa: "La richiesta non è valida.", azione: "Controlla i dati inviati." } });
    app.log.error({ err: { message: e?.message, code: e?.code } }, "errore interno");
    return rep.status(500).send({ errore: { codice: "errore_interno", cosa: "Qualcosa è andato storto dalla nostra parte. Nessuna operazione è stata registrata a metà.", azione: "Riprova; se succede ancora, scrivi al supporto." } });
  });

  /* ── Autenticazione ─────────────────────────────────────────────── */
  app.addHook("onRequest", async (req) => {
    const h = req.headers.authorization;
    if (h?.startsWith("Bearer ")) {
      const token = h.slice(7).trim();
      const u = await auth.utenteDaToken(d.db, token);
      if (u) { req.utente = u; req.token = token; }
    }
  });
  const io = (req: FastifyRequest) => { if (!req.utente) throw err.nonAutenticato(); return req.utente; };
  const conRuolo = (req: FastifyRequest, r: auth.Ruolo) => {
    const u = io(req);
    if (!u.ruoli.includes(r)) throw err.vietato(`Questa funzione è riservata a chi ha il ruolo ${r}.`);
    return u;
  };
  const chiave = (req: FastifyRequest) => String(req.headers["idempotency-key"] ?? "");

  /* Un coach vede solo i propri allievi: chi ha comprato ore da lui o ha
     una sessione con lui. */
  async function verificaRelazione(coachId: string, pilotaId: string) {
    const r = await d.db.query(
      `select 1 from acquisto where coach_id = $1 and pilota_id = $2 and stato = 'pagato'
       union all select 1 from sessione where coach_id = $1 and pilota_id = $2
       union all select 1 from messaggio where coach_id = $1 and pilota_id = $2 and autore_id = $2 limit 1`, [coachId, pilotaId]);
    if (!r.rowCount) throw err.vietato("Questo pilota non è un tuo allievo.");
  }

  const limiteAuth = { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } };

  // In accesso anticipato il coach si registra senza dati fiscali: li dà
  // prima della verifica dei pagamenti, al lancio.
  const fiscaleObbligatorio = () => {
    throw new ErroreCorda(400, "dati_fiscali_mancanti", "Per registrarti come coach servono i dati fiscali (campo fiscale).", "Compila i dati fiscali e riprova.");
  };
  // avviso agli amministratori: si mette in coda e si spedisce subito; un
  // errore qui non deve mai far fallire la registrazione
  const avvisaNuovo = async (id: string, ruolo: "pilota" | "coach") => {
    try {
      if (await avvisaAdminRegistrazione(d.db, id, ruolo) && d.invia)
        void inviaNotifiche(d.db, d.invia, d.cfg.APP_URL, 5).catch((e) => app.log.error({ err: { message: e.message } }, "email"));
    } catch (e) { app.log.error({ err: { message: (e as Error).message } }, "avviso registrazione"); }
  };
  app.post("/api/auth/registrazione", limiteAuth, async (req, rep) => {
    const dati = leggi(auth.Registrazione, req.body);
    if (dati.ruolo === "coach" && (!dati.nazionalita || !dati.lingue?.length || !dati.irating))
      throw new ErroreCorda(400, "profilo_coach_incompleto", "Per registrarti come coach indica il tuo iRating, la nazionalità e almeno una lingua in cui fai coaching.",
        "Scrivi il tuo iRating attuale, scegli la nazionalità e tocca le lingue che parli durante le sessioni, poi riprova.");
    if (dati.ruolo === "coach" && !dati.fiscale && !d.cfg.ACCESSO_ANTICIPATO) fiscaleObbligatorio();
    const r = await auth.registra(d.db, dati);
    await auth.concediAdmin(d.db, d.cfg.ADMIN_EMAILS, (req.body as any)?.email?.trim?.().toLowerCase?.());
    if (d.cfg.APPROVAZIONE_AUTOMATICA_COACH)
      await d.db.query("update profilo_coach set candidatura = 'approvata' where utente_id = $1", [r.utenteId]);
    if (d.cfg.AVVISO_REGISTRAZIONI) await avvisaNuovo(r.utenteId, dati.ruolo);
    return rep.status(201).send({ token: r.token, utente: await auth.utenteDaToken(d.db, r.token) });
  });
  app.post("/api/auth/accesso", limiteAuth, async (req) => {
    const b = leggi(z.object({ email: z.string(), password: z.string() }), req.body);
    const r = await auth.accedi(d.db, b.email, b.password);
    return { token: r.token, utente: await auth.utenteDaToken(d.db, r.token) };
  });
  app.post("/api/auth/uscita", async (req, rep) => {
    io(req); await auth.esci(d.db, req.token!); return rep.status(204).send();
  });
  app.post("/api/auth/uscita-ovunque", async (req, rep) => {
    await auth.esciOvunque(d.db, io(req).id); return rep.status(204).send();
  });
  app.post("/api/auth/recupero", limiteAuth, async (req) => {
    const b = leggi(z.object({ email: z.string() }), req.body);
    const token = await auth.chiediRecupero(d.db, b.email);
    // si spedisce subito, senza aspettare il giro dei lavori pianificati
    if (token && d.invia) void inviaNotifiche(d.db, d.invia, d.cfg.APP_URL, 5).catch((e) => app.log.error({ err: { message: e.message } }, "email"));
    // stessa risposta che l'email esista o no
    return { ok: true, messaggio: "Se l'indirizzo è registrato, riceverai un'email con il link per reimpostare la password." };
  });
  app.post("/api/auth/reimposta", limiteAuth, async (req) => {
    const b = leggi(z.object({ token: z.string().min(20), password: z.string() }), req.body);
    await auth.reimpostaPassword(d.db, b.token, b.password);
    return { ok: true };
  });
  app.get("/api/io", async (req) => io(req));
  app.patch("/api/io", async (req) => {
    const u = io(req);
    const b = leggi(z.object({ lingua: z.enum(auth.LINGUE_SITO).optional(), fuso: z.string().optional(), nome: z.string().trim().min(2).max(100).optional() }), req.body);
    if (b.fuso) { try { new Intl.DateTimeFormat("it", { timeZone: b.fuso }); } catch { throw err.regola("fuso_non_valido", "Il fuso orario non è valido.", "Scegli un fuso dall'elenco."); } }
    await d.db.query("update utente set lingua = coalesce($2, lingua), fuso = coalesce($3, fuso), nome = coalesce($4, nome) where id = $1",
      [u.id, b.lingua ?? null, b.fuso ?? null, b.nome ?? null]);
    return auth.utenteDaToken(d.db, req.token!);
  });
  app.post("/api/io/ruoli", async (req) => {
    const u = io(req);
    const b = leggi(z.object({ ruolo: z.enum(["pilota", "coach"]), fiscale: auth.DatiFiscali.optional() }), req.body);
    await auth.aggiungiRuolo(d.db, u.id, b.ruolo, b.fiscale, d.cfg.ACCESSO_ANTICIPATO);
    if (d.cfg.AVVISO_REGISTRAZIONI) await avvisaNuovo(u.id, b.ruolo);
    return auth.utenteDaToken(d.db, req.token!);
  });

  /* Un coach compare ai piloti solo con il profilo pronto: presentazione di
     almeno 20 caratteri, almeno una lingua e almeno un pacchetto di ore attivo.
     Così la vetrina pubblica non mostra profili vuoti o di prova. */
  const PROFILO_PRONTO = `length(trim(c.bio)) >= 20 and cardinality(c.lingue) > 0
    and exists (select 1 from offerta o2 where o2.coach_id = c.utente_id and o2.attiva)`;
  /* ── Catalogo coach (pubblico per chi ha fatto l'accesso) ────────── */
  /* Vetrina pubblica, senza accesso: solo i dati del profilo pubblico dei
     coach approvati (mai email, dati fiscali o Stripe), per convincere chi
     visita il sito a registrarsi. */
  app.get("/api/vetrina", { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async () => {
    const r = await d.db.query(
      `select u.id, u.nome, c.bio, c.vetture, c.lingue, c.nazionalita, c.fascia_dichiarata, c.irating, c.irating_aggiornato_il, c.numero, c.banda,
              (select json_agg(json_build_object('id', o.id, 'nome', o.nome, 'ore', o.ore, 'prezzo_cents', o.prezzo_cents, 'valuta', o.valuta,
                 'servizio_cents', round(o.prezzo_cents * $1::numeric / 10000)::bigint, 'totale_cents', o.prezzo_cents + round(o.prezzo_cents * $1::numeric / 10000)::bigint) order by o.ore)
                 from offerta o where o.coach_id = u.id and o.attiva) as offerte
         from profilo_coach c join utente u on u.id = c.utente_id
        where c.candidatura = 'approvata' and ${PROFILO_PRONTO}
        order by c.irating desc nulls last, u.nome
        limit 200`, [d.regole.costoServizioBp]);
    return r.rows;
  });
  app.get("/api/coach", async (req) => {
    io(req);
    const f = leggi(z.object({ vettura: z.string().optional(), lingua: z.string().optional() }), req.query);
    const r = await d.db.query(
      `select u.id, u.nome, c.bio, c.vetture, c.lingue, c.nazionalita, c.fascia_dichiarata, c.irating, c.irating_aggiornato_il, c.numero, c.banda,
              (select json_agg(json_build_object('id', o.id, 'nome', o.nome, 'ore', o.ore, 'prezzo_cents', o.prezzo_cents, 'valuta', o.valuta,
                 'servizio_cents', round(o.prezzo_cents * $3::numeric / 10000)::bigint, 'totale_cents', o.prezzo_cents + round(o.prezzo_cents * $3::numeric / 10000)::bigint) order by o.ore)
                 from offerta o where o.coach_id = u.id and o.attiva) as offerte
         from profilo_coach c join utente u on u.id = c.utente_id
        where c.candidatura = 'approvata' and ${PROFILO_PRONTO}
          and ($1::text is null or $1 = any(c.vetture)) and ($2::text is null or $2 = any(c.lingue))
        order by c.irating desc nulls last, u.nome`, [f.vettura ?? null, f.lingua ?? null, d.regole.costoServizioBp]);
    return r.rows;
  });
  app.get("/api/coach/:id", async (req) => {
    io(req);
    const id = Uuid.parse((req.params as any).id);
    const r = await d.db.query(
      `select u.id, u.nome, u.fuso, c.bio, c.vetture, c.lingue, c.nazionalita, c.fascia_dichiarata, c.irating, c.irating_aggiornato_il, c.numero, c.banda, c.candidatura
         from profilo_coach c join utente u on u.id = c.utente_id where u.id = $1`, [id]);
    const c = r.rows[0];
    if (!c || (c.candidatura !== "approvata" && c.id !== req.utente!.id)) throw err.nonTrovato("Il coach");
    const o = await d.db.query(
      `select id, nome, ore, prezzo_cents, valuta, round(prezzo_cents * $2::numeric / 10000)::bigint as servizio_cents,
              prezzo_cents + round(prezzo_cents * $2::numeric / 10000)::bigint as totale_cents
         from offerta where coach_id = $1 and attiva order by ore`, [id, d.regole.costoServizioBp]);
    return { ...c, offerte: o.rows };
  });
  app.get("/api/coach/:id/calendario", async (req) => {
    io(req);
    const id = Uuid.parse((req.params as any).id);
    const q = leggi(z.object({ da: Istante, a: Istante }), req.query);
    const c = await d.db.query("select 1 from profilo_coach where utente_id = $1 and (candidatura = 'approvata' or utente_id = $2)", [id, req.utente!.id]);
    if (!c.rowCount) throw err.nonTrovato("Il coach");
    return { slot: await slotLiberi(d.db, id, q.da, q.a, adesso()) };
  });

  /* ── Pilota ─────────────────────────────────────────────────────── */
  app.get("/api/pilota/portafoglio", async (req) => {
    const u = conRuolo(req, "pilota");
    const [perCoach, totale, credito] = await Promise.all([
      portafoglioPilota(d.db, u.id), oreTotaliPilota(d.db, u.id), creditoPilota(d.db, u.id)]);
    return { per_coach: perCoach, ore_totali: totale, tetto_ore: d.regole.tettoOre, credito_cents: credito, valuta: "EUR" };
  });
  app.get("/api/pilota/movimenti", async (req) => {
    const u = conRuolo(req, "pilota");
    const r = await d.db.query(
      `select id, creato_il, tipo, coach_id, sessione_id, ore, conto, importo_cents, valuta, condizioni
         from movimento where pilota_id = $1 and conto is distinct from 'compenso_coach' order by id desc limit 200`, [u.id]);
    return r.rows;
  });
  app.post("/api/pilota/acquisti", async (req, rep) => {
    const u = conRuolo(req, "pilota");
    if (d.cfg.ACCESSO_ANTICIPATO)
      throw err.regola("accesso_anticipato", "Le prenotazioni non sono ancora aperte: siamo in accesso anticipato.",
        "Lascia la tua email con «Avvisami all'apertura»: ti scriviamo appena si può prenotare.");
    const b = leggi(z.object({ offerta_id: Uuid, usa_credito: z.boolean().default(true) }), req.body);
    const r = await avviaAcquisto(d.db, d.gw, { pilotaId: u.id, email: u.email, offertaId: b.offerta_id, usaCredito: b.usa_credito,
      chiave: chiave(req), ora: adesso(), regole: d.regole, appUrl: d.cfg.APP_URL });
    return rep.status(r.stato === "pagato" ? 201 : 202).send(r);
  });
  app.get("/api/pilota/acquisti/:id", async (req) => {
    const u = conRuolo(req, "pilota");
    const r = await d.db.query("select id, coach_id, ore, prezzo_cents, credito_cents, servizio_cents, valuta, stato, creato_il, pagato_il from acquisto where id = $1 and pilota_id = $2",
      [Uuid.parse((req.params as any).id), u.id]);
    if (!r.rowCount) throw err.nonTrovato("L'acquisto");
    return r.rows[0];
  });
  app.get("/api/pilota/sessioni", async (req) => {
    const u = conRuolo(req, "pilota");
    const r = await d.db.query(
      `select s.id, s.coach_id, u.nome as coach_nome, s.inizio, s.fine, s.stato, s.confermata_il, s.rif_finestra,
              (select m.tipo from movimento m where m.sessione_id = s.id and m.tipo like 'cancellazione%' limit 1) as cancellazione,
              s.fine + make_interval(hours => $2) as conferma_automatica_il,
              pc.link_sessione as coach_link
         from sessione s join utente u on u.id = s.coach_id join profilo_coach pc on pc.utente_id = s.coach_id
        where s.pilota_id = $1 order by s.inizio desc limit 200`, [u.id, d.regole.confermaAutomaticaOre]);
    return r.rows;
  });
  app.post("/api/pilota/sessioni", async (req, rep) => {
    const u = conRuolo(req, "pilota");
    const b = leggi(z.object({ coach_id: Uuid, inizi: z.array(Istante).min(1).max(20) }), req.body);
    const r = await inTx(d.db, (tx) => unaVolta(tx, u.id, chiave(req), "allocazione",
      () => alloca(tx, { pilotaId: u.id, coachId: b.coach_id, inizi: b.inizi, ora: adesso(), regole: d.regole })));
    return rep.status(201).send(r);
  });
  const azioneSessione = (nome: string, fn: (tx: any, u: Utente, id: string, body: any) => Promise<unknown>) =>
    app.post(`/api/sessioni/:id/${nome}`, async (req) => {
      const u = io(req);
      const id = Uuid.parse((req.params as any).id);
      return inTx(d.db, (tx) => unaVolta(tx, u.id, chiave(req), `${nome}:${id}`, () => fn(tx, u, id, req.body ?? {})));
    });
  azioneSessione("sposta", (tx, u, id, body) =>
    sposta(tx, { utenteId: u.id, sessioneId: id, nuovoInizio: leggi(z.object({ inizio: Istante }), body).inizio, ora: adesso(), regole: d.regole }));
  azioneSessione("cancella", (tx, u, id) => cancella(tx, { utenteId: u.id, sessioneId: id, ora: adesso(), regole: d.regole }));
  azioneSessione("contesta", (tx, u, id, body) => {
    const b = leggi(z.object({ motivo: z.string().trim().max(2000).default(""), no_show: z.boolean().default(false) }), body);
    if (!b.no_show && b.motivo.length < 5) throw err.regola("motivo_mancante", "Spiega in poche parole cosa non è andato.", "Aggiungi un motivo e riprova.");
    return contesta(tx, { utenteId: u.id, sessioneId: id, motivo: b.motivo, noShow: b.no_show, ora: adesso(), regole: d.regole });
  });
  azioneSessione("conferma", (tx, u, id) => conferma(tx, { utenteId: u.id, sessioneId: id, ora: adesso(), regole: d.regole }));

  app.get("/api/pilota/rimborsi/anteprima", async (req) => {
    const u = conRuolo(req, "pilota");
    const q = leggi(z.object({ coach_id: Uuid }), req.query);
    // si offre prima il credito (senza trattenute), poi i contanti
    return inTx(d.db, async (tx) => {
      const credito = await calcolaRimborso(tx, u.id, q.coach_id, "credito", adesso(), d.regole);
      const contanti = await calcolaRimborso(tx, u.id, q.coach_id, "contanti", adesso(), d.regole);
      const pulisci = (c: typeof credito) => ({ ...c, righe: c.righe.map(({ payment_intent, ...r }) => r) });
      return { ore: credito.ore, credito: pulisci(credito), contanti: pulisci(contanti) };
    });
  });
  app.post("/api/pilota/rimborsi", async (req, rep) => {
    const u = conRuolo(req, "pilota");
    const b = leggi(z.object({ coach_id: Uuid, modo: z.enum(["credito", "contanti"]) }), req.body);
    return rep.status(201).send(await rimborsa(d.db, d.gw, { pilotaId: u.id, coachId: b.coach_id, modo: b.modo, chiave: chiave(req), ora: adesso(), regole: d.regole }));
  });

  app.get("/api/pilota/profilo", async (req) => {
    const u = conRuolo(req, "pilota");
    return (await d.db.query("select pp.*, u.nome from profilo_pilota pp join utente u on u.id = pp.utente_id where pp.utente_id = $1", [u.id])).rows[0];
  });
  app.put("/api/pilota/profilo", async (req) => {
    const u = conRuolo(req, "pilota");
    const Lista = z.array(z.string().trim().min(1).max(100)).max(50);
    const b = leggi(z.object({ categoria: z.string().max(50).nullable().optional(), vetture: Lista.optional(), obiettivi: Lista.optional(),
      fasce_orarie: Lista.optional(), nota_coach: z.string().max(2000).optional() }), req.body);
    const r = await d.db.query(
      `update profilo_pilota set categoria = coalesce($2, categoria), vetture = coalesce($3, vetture), obiettivi = coalesce($4, obiettivi),
              fasce_orarie = coalesce($5, fasce_orarie), nota_coach = coalesce($6, nota_coach) where utente_id = $1 returning *`,
      [u.id, b.categoria ?? null, b.vetture ?? null, b.obiettivi ?? null, b.fasce_orarie ?? null, b.nota_coach ?? null]);
    return r.rows[0];
  });
  /* iRating e licenza dichiarati: null cancella. Diventano "verificati" solo
     col collegamento iRacing (iracing_collegato_il). */
  /* Targa: numero di gara (1-2 cifre) e colore della banda; null = predefiniti. */
  app.put("/api/pilota/targa", async (req) => {
    const u = conRuolo(req, "pilota");
    const b = leggi(z.object({ numero: z.string().regex(/^[0-9]{1,2}$/).nullable(), banda: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable() }), req.body);
    return (await d.db.query("update profilo_pilota set numero = $2, banda = $3 where utente_id = $1 returning numero, banda",
      [u.id, b.numero, b.banda])).rows[0];
  });
  app.put("/api/pilota/irating", async (req) => {
    const u = conRuolo(req, "pilota");
    const b = leggi(z.object({ irating: z.number().int().min(1).max(15000).nullable(),
      licenza: z.enum(["R", "D", "C", "B", "A", "P"]).nullable() }), req.body);
    const r = await d.db.query(
      `update profilo_pilota set irating = $2, licenza = $3 where utente_id = $1 and iracing_collegato_il is null
       returning irating, licenza, iracing_collegato_il is not null as verificato`, [u.id, b.irating, b.licenza]);
    if (!r.rowCount) throw err.regola("irating_verificato", "Il tuo iRating arriva da iRacing e si aggiorna da solo.", "Non serve inserirlo a mano.");
    return r.rows[0];
  });
  app.get("/api/pilota/percorso", async (req) => {
    const u = conRuolo(req, "pilota");
    const [note, compiti] = await Promise.all([
      d.db.query("select n.*, u.nome as coach_nome from nota n join utente u on u.id = n.coach_id where n.pilota_id = $1 order by n.creata_il desc", [u.id]),
      d.db.query("select * from compito where pilota_id = $1 order by creato_il desc", [u.id]),
    ]);
    return { note: note.rows, compiti: compiti.rows };
  });

  /* ── Chat (per relazione pilota–coach) ───────────────────────────── */
  async function partecipante(req: FastifyRequest) {
    const u = io(req);
    const p = req.params as any;
    const coachId = Uuid.parse(p.coachId), pilotaId = Uuid.parse(p.pilotaId);
    if (u.id !== coachId && u.id !== pilotaId) throw err.vietato("Non fai parte di questa conversazione.");
    if (u.id === coachId) await verificaRelazione(coachId, pilotaId);
    else {
      const c = await d.db.query("select 1 from profilo_coach where utente_id = $1 and candidatura = 'approvata'", [coachId]);
      if (!c.rowCount) throw err.nonTrovato("Il coach");
    }
    return { u, coachId, pilotaId };
  }
  app.get("/api/chat/:coachId/:pilotaId", async (req) => {
    const { coachId, pilotaId } = await partecipante(req);
    const dopo = Number((req.query as any)?.dopo ?? 0) || 0;
    return (await d.db.query("select id, autore_id, testo, creato_il from messaggio where coach_id = $1 and pilota_id = $2 and id > $3 order by id limit 200",
      [coachId, pilotaId, dopo])).rows;
  });
  app.post("/api/chat/:coachId/:pilotaId", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req, rep) => {
    const { u, coachId, pilotaId } = await partecipante(req);
    const b = leggi(z.object({ testo: z.string().trim().min(1).max(4000) }), req.body);
    const r = await d.db.query("insert into messaggio (coach_id, pilota_id, autore_id, testo) values ($1,$2,$3,$4) returning id, creato_il",
      [coachId, pilotaId, u.id, b.testo]);
    return rep.status(201).send(r.rows[0]);
  });

  /* ── Area coach ─────────────────────────────────────────────────── */
  app.get("/api/coach-area/profilo", async (req) => {
    const u = conRuolo(req, "coach");
    const r = await d.db.query(
      `select bio, vetture, lingue, nazionalita, fascia_dichiarata, irating, irating_aggiornato_il, candidatura, nome_fiscale, codice_fiscale, partita_iva, indirizzo, paese,
              stripe_verifica, stripe_trasferimenti_attivi, link_sessione, numero, banda,
              length(trim(bio)) >= 20 as bio_pronta,
              exists (select 1 from offerta o where o.coach_id = utente_id and o.attiva) as offerta_attiva
         from profilo_coach where utente_id = $1`, [u.id]);
    return r.rows[0];
  });
  app.put("/api/coach-area/profilo", async (req) => {
    const u = conRuolo(req, "coach");
    const Lista = z.array(z.string().trim().min(1).max(100)).max(50);
    const b = leggi(z.object({ bio: z.string().max(4000).optional(), vetture: Lista.optional(), lingue: auth.LingueCoaching.optional(),
      nazionalita: auth.Nazionalita.optional(),
      irating: auth.IRatingCoach.optional(),
      fascia_dichiarata: z.string().max(10).nullable().optional(),
      // stringa vuota o null = nessun link
      link_sessione: z.string().trim().max(300).nullable().optional(),
      // targa: null = torna ai predefiniti; assente = invariata
      numero: z.string().regex(/^[0-9]{1,2}$/).nullable().optional(),
      banda: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable().optional() }), req.body);
    let link: string | null | undefined = undefined;
    if (b.link_sessione !== undefined) {
      link = b.link_sessione ? b.link_sessione : null;
      if (link && !piattaformaSessione(link))
        throw err.regola("link_non_valido", "Il link deve essere di Discord, Zoom o Google Meet e iniziare con https://.",
          "Copia il link d'invito dalla piattaforma, per esempio https://discord.gg/…, https://zoom.us/j/… o https://meet.google.com/….");
    }
    await d.db.query(
      `update profilo_coach set bio = coalesce($2, bio), vetture = coalesce($3, vetture), lingue = coalesce($4, lingue),
              fascia_dichiarata = coalesce($5, fascia_dichiarata),
              link_sessione = case when $6 then $7 else link_sessione end, nazionalita = coalesce($8, nazionalita),
              irating_aggiornato_il = case when $9::int is not null and $9 is distinct from irating then now() else irating_aggiornato_il end,
              irating = coalesce($9, irating),
              numero = case when $10 then $11 else numero end, banda = case when $12 then $13 else banda end where utente_id = $1`,
      [u.id, b.bio ?? null, b.vetture ?? null, b.lingue ?? null, b.fascia_dichiarata ?? null, link !== undefined, link ?? null, b.nazionalita ?? null,
        b.irating ?? null, b.numero !== undefined, b.numero ?? null, b.banda !== undefined, b.banda ?? null]);
    return { ok: true };
  });

  // disponibilità
  app.get("/api/coach-area/disponibilita", async (req) => {
    const u = conRuolo(req, "coach");
    const [regole, slot, sosp] = await Promise.all([
      d.db.query("select id, giorno, dalle, alle from disponibilita_regola where coach_id = $1 order by giorno, dalle", [u.id]),
      d.db.query("select inizio, aperto from disponibilita_slot where coach_id = $1 and inizio >= now() order by inizio", [u.id]),
      d.db.query("select id, dal, al from sospensione where coach_id = $1 and al >= now() order by dal", [u.id]),
    ]);
    return { regole: regole.rows, slot: slot.rows, sospensioni: sosp.rows };
  });
  app.put("/api/coach-area/disponibilita/regole", async (req) => {
    const u = conRuolo(req, "coach");
    const b = leggi(z.object({ regole: z.array(z.object({ giorno: z.number().int().min(1).max(7), dalle: z.number().int().min(0).max(23),
      alle: z.number().int().min(1).max(24) }).refine((r) => r.alle > r.dalle, "alle deve essere dopo dalle")).max(50) }), req.body);
    await inTx(d.db, async (tx) => {
      await tx.query("delete from disponibilita_regola where coach_id = $1", [u.id]);
      for (const r of b.regole) await tx.query("insert into disponibilita_regola (coach_id, giorno, dalle, alle) values ($1,$2,$3,$4)", [u.id, r.giorno, r.dalle, r.alle]);
    });
    return { ok: true };
  });
  app.put("/api/coach-area/disponibilita/slot", async (req) => {
    const u = conRuolo(req, "coach");
    const b = leggi(z.object({ inizio: Istante, aperto: z.boolean().nullable() }), req.body);
    if (b.inizio.getTime() % 3_600_000 !== 0) throw err.regola("slot_non_valido", "Gli slot cominciano a un'ora intera.", "Scegli un orario intero.");
    if (b.aperto === null) await d.db.query("delete from disponibilita_slot where coach_id = $1 and inizio = $2", [u.id, b.inizio]);
    else await d.db.query("insert into disponibilita_slot (coach_id, inizio, aperto) values ($1,$2,$3) on conflict (coach_id, inizio) do update set aperto = excluded.aperto", [u.id, b.inizio, b.aperto]);
    return { ok: true };
  });
  app.post("/api/coach-area/sospensioni", async (req, rep) => {
    const u = conRuolo(req, "coach");
    const b = leggi(z.object({ dal: Istante, al: Istante }), req.body);
    if (b.al <= b.dal) throw err.regola("intervallo_non_valido", "La fine della sospensione deve essere dopo l'inizio.", "Correggi le date.");
    const r = await d.db.query("insert into sospensione (coach_id, dal, al) values ($1,$2,$3) returning id", [u.id, b.dal, b.al]);
    return rep.status(201).send(r.rows[0]);
  });
  app.delete("/api/coach-area/sospensioni/:id", async (req, rep) => {
    const u = conRuolo(req, "coach");
    await d.db.query("delete from sospensione where id = $1 and coach_id = $2", [Uuid.parse((req.params as any).id), u.id]);
    return rep.status(204).send();
  });

  // offerte (storicizzate: modificare = nuova offerta che sostituisce)
  app.get("/api/coach-area/offerte", async (req) => {
    const u = conRuolo(req, "coach");
    return (await d.db.query("select * from offerta where coach_id = $1 order by attiva desc, ore", [u.id])).rows;
  });
  app.post("/api/coach-area/offerte", async (req, rep) => {
    const u = conRuolo(req, "coach");
    const b = leggi(z.object({ nome: z.string().trim().min(2).max(100), ore: z.number().int().min(1).max(d.regole.tettoOre),
      prezzo_cents: z.number().int().min(100).max(10_000_000), sostituisce: Uuid.optional() }), req.body);
    const r = await inTx(d.db, async (tx) => {
      if (b.sostituisce) {
        const v = await tx.query("update offerta set attiva = false where id = $1 and coach_id = $2 returning id", [b.sostituisce, u.id]);
        if (!v.rowCount) throw err.nonTrovato("L'offerta da sostituire");
      }
      return (await tx.query("insert into offerta (coach_id, nome, ore, prezzo_cents, sostituisce) values ($1,$2,$3,$4,$5) returning *",
        [u.id, b.nome, b.ore, b.prezzo_cents, b.sostituisce ?? null])).rows[0];
    });
    return rep.status(201).send(r);
  });
  for (const [azione, valore] of [["disattiva", false], ["attiva", true]] as const)
    app.post(`/api/coach-area/offerte/:id/${azione}`, async (req) => {
      const u = conRuolo(req, "coach");
      const r = await d.db.query("update offerta set attiva = $3 where id = $1 and coach_id = $2 returning id", [Uuid.parse((req.params as any).id), u.id, valore]);
      if (!r.rowCount) throw err.nonTrovato("L'offerta");
      return { ok: true };
    });

  // allievi, sessioni, note, compiti
  app.get("/api/coach-area/allievi", async (req) => {
    const u = conRuolo(req, "coach");
    const r = await d.db.query(
      `select p.id, p.nome, coalesce((select sum(ore) from movimento m where m.pilota_id = p.id and m.coach_id = $1),0)::int as ore_residue,
              (select max(inizio) from sessione s where s.pilota_id = p.id and s.coach_id = $1 and s.inizio < now() and s.stato <> 'cancellata') as ultima_sessione,
              (select min(inizio) from sessione s where s.pilota_id = p.id and s.coach_id = $1 and s.inizio >= now() and s.stato = 'allocata') as prossima_sessione,
              (select count(*) from movimento m where m.tipo = 'maturazione_compenso' and m.pilota_id = p.id and m.coach_id = $1)::int as ore_svolte,
              pp.irating, pp.licenza, pp.iracing_collegato_il is not null as verificato, pp.numero, pp.banda
         from utente p left join profilo_pilota pp on pp.utente_id = p.id
        where exists (select 1 from acquisto a where a.pilota_id = p.id and a.coach_id = $1 and a.stato = 'pagato')
           or exists (select 1 from sessione s where s.pilota_id = p.id and s.coach_id = $1)
        order by p.nome`, [u.id]);
    return r.rows.map((x) => ({ ...x, commissione_bp: bpCommissione(d.regole, x.ore_svolte) }));
  });
  app.get("/api/coach-area/allievi/:pilotaId", async (req) => {
    const u = conRuolo(req, "coach");
    const pilotaId = Uuid.parse((req.params as any).pilotaId);
    await verificaRelazione(u.id, pilotaId);
    const [p, note, compiti, sessioni] = await Promise.all([
      d.db.query(`select u.id, u.nome, u.fuso, pp.categoria, pp.vetture, pp.obiettivi, pp.fasce_orarie, pp.nota_coach,
              pp.irating, pp.licenza, pp.iracing_collegato_il is not null as verificato, pp.numero, pp.banda
         from utente u left join profilo_pilota pp on pp.utente_id = u.id where u.id = $1`, [pilotaId]),
      d.db.query("select * from nota where coach_id = $1 and pilota_id = $2 order by creata_il desc", [u.id, pilotaId]),
      d.db.query("select * from compito where coach_id = $1 and pilota_id = $2 order by creato_il desc", [u.id, pilotaId]),
      d.db.query("select id, inizio, fine, stato from sessione where coach_id = $1 and pilota_id = $2 order by inizio desc", [u.id, pilotaId]),
    ]);
    return { pilota: p.rows[0], note: note.rows, compiti: compiti.rows, sessioni: sessioni.rows };
  });
  app.get("/api/coach-area/sessioni", async (req) => {
    const u = conRuolo(req, "coach");
    return (await d.db.query(
      `select s.id, s.pilota_id, p.nome as pilota_nome, s.inizio, s.fine, s.stato from sessione s join utente p on p.id = s.pilota_id
        where s.coach_id = $1 order by s.inizio desc limit 300`, [u.id])).rows;
  });
  app.post("/api/coach-area/note", async (req, rep) => {
    const u = conRuolo(req, "coach");
    // la scheda di preparazione e il riepilogo post-sessione sono note
    // legate a una sessione, con argomento "preparazione" / "riepilogo"
    const b = leggi(z.object({ pilota_id: Uuid, sessione_id: Uuid.optional(), argomento: z.string().max(100).default(""),
      circuito: z.string().max(100).optional(), testo: z.string().trim().min(1).max(8000) }), req.body);
    await verificaRelazione(u.id, b.pilota_id);
    if (b.sessione_id) {
      const s = await d.db.query("select 1 from sessione where id = $1 and coach_id = $2 and pilota_id = $3", [b.sessione_id, u.id, b.pilota_id]);
      if (!s.rowCount) throw err.nonTrovato("La sessione");
    }
    const r = await d.db.query("insert into nota (coach_id, pilota_id, sessione_id, argomento, circuito, testo) values ($1,$2,$3,$4,$5,$6) returning *",
      [u.id, b.pilota_id, b.sessione_id ?? null, b.argomento, b.circuito ?? null, b.testo]);
    return rep.status(201).send(r.rows[0]);
  });
  app.post("/api/coach-area/compiti", async (req, rep) => {
    const u = conRuolo(req, "coach");
    // un compito può essere misurato con la telemetria (Coach AI): tipo, curva e soglia
    const b = leggi(z.object({
      pilota_id: Uuid, testo: z.string().trim().min(1).max(2000),
      misura: z.object({
        tipo: z.enum(["frenata", "minima", "gas", "costanza"]),
        soglia: z.number().finite().min(0).max(1000),
        curva: z.string().trim().min(1).max(20).nullable().default(null),
        pista_id: z.number().int().nullable().default(null), auto_id: z.number().int().nullable().default(null),
        pista: z.string().trim().max(120).nullable().default(null), auto: z.string().trim().max(120).nullable().default(null),
      }).refine((m) => m.tipo === "costanza" || (m.curva && m.pista_id != null && m.auto_id != null), "per frenata, minima e gas servono pista, auto e curva")
        .nullable().default(null),
    }), req.body);
    await verificaRelazione(u.id, b.pilota_id);
    const m = b.misura;
    const r = await d.db.query(
      `insert into compito (coach_id, pilota_id, testo, tipo, curva, soglia, pista_id, auto_id, pista, auto)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *`,
      [u.id, b.pilota_id, b.testo, m?.tipo ?? "libero", m?.tipo === "costanza" ? null : m?.curva ?? null, m?.soglia ?? null,
       m?.tipo === "costanza" ? null : m?.pista_id ?? null, m?.tipo === "costanza" ? null : m?.auto_id ?? null,
       m?.tipo === "costanza" ? null : m?.pista ?? null, m?.tipo === "costanza" ? null : m?.auto ?? null]);
    return rep.status(201).send(r.rows[0]);
  });
  app.patch("/api/compiti/:id", async (req) => {
    const u = io(req);
    const b = leggi(z.object({ fatto: z.boolean() }), req.body);
    const r = await d.db.query("update compito set fatto = $3 where id = $1 and (pilota_id = $2 or coach_id = $2) returning *",
      [Uuid.parse((req.params as any).id), u.id, b.fatto]);
    if (!r.rowCount) throw err.nonTrovato("Il compito");
    return r.rows[0];
  });

  // conversazioni: piloti con almeno un messaggio, ultimo in cima
  app.get("/api/coach-area/conversazioni", async (req) => {
    const u = conRuolo(req, "coach");
    return (await d.db.query(
      `select distinct on (m.pilota_id) m.pilota_id, p.nome as pilota_nome, m.testo as ultimo, m.creato_il, m.autore_id = m.pilota_id as dal_pilota
         from messaggio m join utente p on p.id = m.pilota_id where m.coach_id = $1
        order by m.pilota_id, m.id desc`, [u.id])).rows
      .sort((a: any, b: any) => +new Date(b.creato_il) - +new Date(a.creato_il));
  });

  // compensi e Stripe
  app.get("/api/coach-area/compensi", async (req) => estrattoCoach(d.db, conRuolo(req, "coach").id));
  app.get("/api/coach-area/stripe", async (req) => {
    const u = conRuolo(req, "coach");
    const r = (await d.db.query("select stripe_account_id, stripe_verifica, stripe_trasferimenti_attivi, stripe_aggiornato_il from profilo_coach where utente_id = $1", [u.id])).rows[0];
    return {
      account_creato: !!r.stripe_account_id, verifica: r.stripe_verifica, puo_essere_liquidato: r.stripe_trasferimenti_attivi,
      messaggio: r.stripe_trasferimenti_attivi ? "Verifica completa: i compensi ti vengono trasferiti entro 3 giorni lavorativi dalla conferma."
        : "Completa la verifica dei pagamenti: finché non è completa i compensi maturano ma non ti vengono trasferiti.",
    };
  });
  /* account Stripe del coach: lo crea al primo uso (una volta sola) */
  async function accountDelCoach(u: { id: string; email: string; nome: string }): Promise<string> {
    if (d.cfg.ACCESSO_ANTICIPATO)
      throw err.regola("accesso_anticipato", "La verifica dei pagamenti si apre al lancio.", "Intanto prepara profilo, agenda e offerte: ti avvisiamo noi.");
    const c = (await d.db.query("select stripe_account_id, paese, codice_fiscale from profilo_coach where utente_id = $1", [u.id])).rows[0];
    if (!c.codice_fiscale || !c.paese)
      throw err.regola("dati_fiscali_mancanti", "Prima della verifica dei pagamenti servono i tuoi dati fiscali.", "Compilali nell'area Compensi e riprova.");
    let accountId: string = c.stripe_account_id;
    if (!accountId) {
      accountId = (await d.gw.creaAccountCoach({ email: u.email, nome: u.nome, paese: c.paese, coachId: u.id })).id;
      const r = await d.db.query("update profilo_coach set stripe_account_id = $2, stripe_verifica = 'in_corso' where utente_id = $1 and stripe_account_id is null returning stripe_account_id", [u.id, accountId]);
      // due richieste insieme: vale quello salvato per primo
      if (!r.rowCount) accountId = (await d.db.query("select stripe_account_id from profilo_coach where utente_id = $1", [u.id])).rows[0].stripe_account_id;
    }
    return accountId;
  }
  /* modulo dei dati di pagamento dentro CORDA. Senza chiave pubblicabile
     risponde incorporato:false e il sito usa la pagina di Stripe. */
  app.post("/api/coach-area/stripe/sessione", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const u = conRuolo(req, "coach");
    const accountId = await accountDelCoach(u);
    if (!d.cfg.STRIPE_PUBLISHABLE_KEY) return { incorporato: false };
    const s = await d.gw.sessioneOnboarding(accountId);
    return { incorporato: true, client_secret: s.clientSecret, chiave_pubblica: d.cfg.STRIPE_PUBLISHABLE_KEY };
  });
  app.post("/api/coach-area/stripe/onboarding", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const u = conRuolo(req, "coach");
    const accountId = await accountDelCoach(u);
    // il link è monouso e va dato solo al coach autenticato, mai via email
    const l = await d.gw.linkOnboarding({ accountId, refreshUrl: `${d.cfg.APP_URL}/?stripe=rinnova`, returnUrl: `${d.cfg.APP_URL}/?stripe=ritorno` });
    return { url: l.url };
  });
  /* Dati fiscali dati dopo la registrazione (coach dell'accesso anticipato).
     Si possono correggere finché la verifica dei pagamenti non è partita. */
  app.put("/api/coach-area/fiscale", async (req) => {
    const u = conRuolo(req, "coach");
    const f = leggi(auth.DatiFiscali, req.body);
    const r = await d.db.query(
      `update profilo_coach set nome_fiscale = $2, codice_fiscale = $3, partita_iva = $4, indirizzo = $5, paese = $6
        where utente_id = $1 and stripe_account_id is null`,
      [u.id, f.nome_fiscale, f.codice_fiscale, f.partita_iva ?? null, f.indirizzo, f.paese]);
    if (!r.rowCount) throw err.regola("verifica_avviata", "La verifica dei pagamenti è già partita: i dati fiscali si cambiano da lì.", "Scrivi a info@cordaracingacademy.com se c'è un errore.");
    return { ok: true };
  });
  app.post("/api/coach-area/stripe/aggiorna", async (req) => {
    const u = conRuolo(req, "coach");
    const c = (await d.db.query("select stripe_account_id from profilo_coach where utente_id = $1", [u.id])).rows[0];
    if (!c.stripe_account_id) throw err.regola("account_non_creato", "Non hai ancora avviato la verifica dei pagamenti.", "Avvia la verifica dall'area Compensi.");
    const s = await d.gw.statoAccount(c.stripe_account_id);
    await d.db.query("update profilo_coach set stripe_verifica = $2, stripe_trasferimenti_attivi = $3, stripe_aggiornato_il = now() where utente_id = $1",
      [u.id, s.verifica, s.trasferimentiAttivi]);
    return s;
  });

  /* ── Admin ──────────────────────────────────────────────────────── */
  app.get("/api/admin/candidature", async (req) => {
    conRuolo(req, "admin");
    return (await d.db.query(`select u.id, u.nome, u.email, c.bio, c.vetture, c.candidatura, c.paese from profilo_coach c join utente u on u.id = c.utente_id
       where c.candidatura = 'in_attesa' order by u.creato_il`)).rows;
  });
  app.post("/api/admin/coach/:id/candidatura", async (req) => {
    conRuolo(req, "admin");
    const b = leggi(z.object({ esito: z.enum(["approvata", "respinta"]) }), req.body);
    const r = await d.db.query("update profilo_coach set candidatura = $2 where utente_id = $1 and candidatura <> 'chiusa' returning utente_id", [Uuid.parse((req.params as any).id), b.esito]);
    if (!r.rowCount) throw err.nonTrovato("Il coach");
    return { ok: true };
  });
  app.get("/api/admin/contestazioni", async (req) => {
    conRuolo(req, "admin");
    return (await d.db.query(`select c.*, s.pilota_id, s.coach_id, s.inizio, p.nome as pilota_nome, co.nome as coach_nome
       from contestazione c join sessione s on s.id = c.sessione_id join utente p on p.id = s.pilota_id join utente co on co.id = s.coach_id
       where c.esito is null order by c.aperta_il`)).rows;
  });
  // pagamenti e numeri essenziali, per tenere d'occhio il servizio
  app.get("/api/admin/riepilogo", async (req) => {
    conRuolo(req, "admin");
    const [acquisti, totali, utenti, trasf, attesa] = await Promise.all([
      d.db.query(`select a.id, a.ore, a.prezzo_cents, a.credito_cents, a.stato, a.creato_il, a.pagato_il, p.nome as pilota_nome, c.nome as coach_nome
                    from acquisto a join utente p on p.id = a.pilota_id join utente c on c.id = a.coach_id order by a.creato_il desc limit 50`),
      d.db.query(`select coalesce(sum(importo_cents) filter (where conto = 'incasso'),0)::bigint as incassato,
                         coalesce(sum(importo_cents) filter (where tipo = 'maturazione_compenso'),0)::bigint as maturato_coach,
                         coalesce(-sum(importo_cents) filter (where tipo = 'trasferimento_coach'),0)::bigint as trasferito_coach,
                         coalesce(-sum(importo_cents) filter (where tipo = 'rimborso_contanti'),0)::bigint as rimborsato_carta
                    from movimento`),
      d.db.query(`select count(*) filter (where 'pilota' = any(ruoli))::int as piloti, count(*) filter (where 'coach' = any(ruoli))::int as coach from utente where eliminato_il is null`),
      d.db.query(`select stato, count(*)::int as n, coalesce(sum(importo_cents),0)::bigint as importo from trasferimento group by stato`),
      // lista d'attesa: iscritti in totale, ancora da avvisare, nuovi negli ultimi 7 giorni
      d.db.query(`select count(*)::int as totale, count(*) filter (where avvisato_il is null)::int as da_avvisare,
                         count(*) filter (where creato_il > now() - interval '7 days')::int as settimana from lista_attesa`),
    ]);
    return { acquisti: acquisti.rows, utenti: utenti.rows[0], trasferimenti: trasf.rows, totali: totali.rows[0], lista_attesa: attesa.rows[0] };
  });
  /* Guadagni di CORDA. Realizzato = commissioni sulle sessioni svolte +
     trattenute sui rimborsi in contanti + costi di servizio (meno quelli
     restituiti nel recesso) + abbonamenti alla telemetria (meno i rimborsi),
     meno il costo Stripe dei pagamenti.
     In attesa = valore delle ore pagate e non ancora svolte (né rimborsate):
     non è ancora guadagno, perché il pilota può ancora usarle o farsele
     rimborsare. "Mese" = mese corrente, ora di Roma. */
  app.get("/api/admin/guadagni", async (req) => {
    conRuolo(req, "admin");
    const ora = adesso();
    // costi Stripe reali: si leggono da Stripe la prima volta, poi restano nel database
    if (d.gw.costoPagamento) {
      const da = await d.db.query(
        `select id, stripe_payment_intent from acquisto
          where stato = 'pagato' and stripe_fee_cents is null and stripe_payment_intent is not null
          order by pagato_il desc limit 20`);
      for (const a of da.rows) {
        try {
          const fee = await d.gw.costoPagamento(a.stripe_payment_intent);
          if (fee != null) await d.db.query("update acquisto set stripe_fee_cents = $2 where id = $1", [a.id, fee]);
        } catch (e) { req.log.warn({ acquisto: a.id }, "costo Stripe non leggibile"); }
      }
    }
    const MESE = "date_trunc('month', $1::timestamptz at time zone 'Europe/Rome') at time zone 'Europe/Rome'";
    const [mov, costi, abb, attesa] = await Promise.all([
      d.db.query(`select
          coalesce(sum((condizioni->>'commissione_cents')::bigint) filter (where tipo = 'maturazione_compenso'),0)::bigint as commissioni,
          coalesce(sum((condizioni->>'commissione_cents')::bigint) filter (where tipo = 'maturazione_compenso' and creato_il >= ${MESE}),0)::bigint as commissioni_mese,
          coalesce(sum((condizioni->>'trattenuta_cents')::bigint) filter (where tipo = 'rimborso_contanti'),0)::bigint as trattenute,
          coalesce(sum((condizioni->>'trattenuta_cents')::bigint) filter (where tipo = 'rimborso_contanti' and creato_il >= ${MESE}),0)::bigint as trattenute_mese,
          coalesce(sum(importo_cents) filter (where conto = 'incasso'),0)::bigint as incassato,
          coalesce(sum(importo_cents) filter (where conto = 'incasso' and creato_il >= ${MESE}),0)::bigint as incassato_mese,
          count(*) filter (where tipo = 'maturazione_compenso')::int as sessioni_pagate,
          -- costo di servizio restituito nel recesso: una volta per lotto (in modalità
          -- contanti la riga di credito ha ore = 0 e non si conta)
          coalesce(sum((condizioni->>'servizio_rimborsato_cents')::bigint) filter (where tipo = 'rimborso_contanti' or (tipo = 'rimborso_credito' and ore < 0)),0)::bigint as servizio_restituito,
          coalesce(sum((condizioni->>'servizio_rimborsato_cents')::bigint) filter (where (tipo = 'rimborso_contanti' or (tipo = 'rimborso_credito' and ore < 0)) and creato_il >= ${MESE}),0)::bigint as servizio_restituito_mese
        from movimento`, [ora]),
      // dove Stripe non ha ancora dato il costo: stima con la tariffa per carte europee (1,5% + 0,25 €)
      d.db.query(`select
          coalesce(sum(coalesce(stripe_fee_cents, round((prezzo_cents - credito_cents + servizio_cents) * 0.015) + 25)),0)::bigint as costi,
          coalesce(sum(coalesce(stripe_fee_cents, round((prezzo_cents - credito_cents + servizio_cents) * 0.015) + 25)) filter (where pagato_il >= ${MESE}),0)::bigint as costi_mese,
          count(*) filter (where stripe_fee_cents is null)::int as stimati,
          coalesce(sum(servizio_cents),0)::bigint as servizio,
          coalesce(sum(servizio_cents) filter (where pagato_il >= ${MESE}),0)::bigint as servizio_mese
        from acquisto where stato = 'pagato' and prezzo_cents > credito_cents`, [ora]),
      // abbonamenti alla telemetria: costo Stripe stimato con la stessa tariffa
      d.db.query(`select
          coalesce(sum(importo_cents - rimborsato_cents),0)::bigint as abbonamenti,
          coalesce(sum(importo_cents - rimborsato_cents) filter (where pagato_il >= ${MESE}),0)::bigint as abbonamenti_mese,
          coalesce(sum(round(importo_cents * 0.015) + 25) filter (where importo_cents > 0),0)::bigint as costi,
          coalesce(sum(round(importo_cents * 0.015) + 25) filter (where importo_cents > 0 and pagato_il >= ${MESE}),0)::bigint as costi_mese,
          count(*) filter (where importo_cents > 0)::int as pagamenti
        from tele_pagamento`, [ora]),
      d.db.query(`with l as (
          select a.pilota_id, a.coach_id, a.pagato_il, a.ore, a.prezzo_cents,
                 (select count(*) from movimento m join sessione s on s.id = m.sessione_id
                   where m.tipo = 'maturazione_compenso' and s.acquisto_id = a.id) as svolte,
                 (select coalesce(-sum(m.ore),0) from movimento m
                   where m.acquisto_id = a.id and m.tipo in ('rimborso_contanti','rimborso_credito')) as rimborsate
            from acquisto a where a.stato = 'pagato')
        select pilota_id, coach_id, ore, prezzo_cents, (ore - svolte - rimborsate)::int as restano,
               (select count(*) from movimento m where m.tipo = 'maturazione_compenso' and m.pilota_id = l.pilota_id and m.coach_id = l.coach_id)::int as maturate_coppia
          from l where ore - svolte - rimborsate > 0 order by pilota_id, coach_id, pagato_il`),
    ]);
    // ore in attesa: valore e commissione prevista, scaglione per scaglione
    let attesaValore = 0, attesaOre = 0, attesaCommissione = 0;
    const contatore = new Map<string, number>();
    for (const l of attesa.rows) {
      const k = `${l.pilota_id}:${l.coach_id}`;
      let n = contatore.get(k) ?? l.maturate_coppia;
      const valoreOra = Math.floor(Number(l.prezzo_cents) / l.ore);
      attesaValore += Math.floor((Number(l.prezzo_cents) * l.restano) / l.ore);
      attesaOre += l.restano;
      for (let i = 0; i < l.restano; i++) attesaCommissione += Math.round((valoreOra * bpCommissione(d.regole, n++)) / 10000);
      contatore.set(k, n);
    }
    const m = mov.rows[0], c = costi.rows[0], ab = abb.rows[0];
    const n = (x: unknown) => Number(x);
    const servizio = n(c.servizio) - n(m.servizio_restituito), servizioMese = n(c.servizio_mese) - n(m.servizio_restituito_mese);
    const ricavi = n(m.commissioni) + n(m.trattenute) + servizio + n(ab.abbonamenti);
    const ricaviMese = n(m.commissioni_mese) + n(m.trattenute_mese) + servizioMese + n(ab.abbonamenti_mese);
    const costiTot = n(c.costi) + n(ab.costi), costiMese = n(c.costi_mese) + n(ab.costi_mese);
    return {
      commissione_bp: d.regole.commissioneBp,
      commissione_scaglioni: d.regole.commissioneScaglioni.map((x) => ({ da_ore: x.daOre, bp: x.bp })),
      costo_servizio_bp: d.regole.costoServizioBp,
      totale: { incassato: n(m.incassato) + n(ab.abbonamenti), commissioni: n(m.commissioni), trattenute: n(m.trattenute), servizio,
                abbonamenti: n(ab.abbonamenti), ricavi, costi_stripe: costiTot, netto: ricavi - costiTot },
      mese: { incassato: n(m.incassato_mese) + n(ab.abbonamenti_mese), commissioni: n(m.commissioni_mese), trattenute: n(m.trattenute_mese),
              servizio: servizioMese, abbonamenti: n(ab.abbonamenti_mese), ricavi: ricaviMese, costi_stripe: costiMese, netto: ricaviMese - costiMese },
      costi_stimati_abbonamenti: ab.pagamenti,
      costi_stimati: c.stimati, sessioni_pagate: m.sessioni_pagate,
      in_attesa: { valore: attesaValore, ore: attesaOre, commissione_prevista: attesaCommissione },
    };
  });
  app.post("/api/admin/contestazioni/:sessioneId", async (req) => {
    const u = conRuolo(req, "admin");
    const b = leggi(z.object({ esito: z.enum(["favore_pilota", "favore_coach"]) }), req.body);
    const id = Uuid.parse((req.params as any).sessioneId);
    return inTx(d.db, (tx) => unaVolta(tx, u.id, chiave(req), `risoluzione:${id}`,
      () => risolvi(tx, { adminId: u.id, sessioneId: id, esito: b.esito, ora: adesso(), regole: d.regole })));
  });

  /* ── Webhook Stripe: corpo grezzo, firma verificata ──────────────── */
  await app.register(async (sub) => {
    sub.addContentTypeParser("application/json", { parseAs: "buffer" }, (_r, body, done) => done(null, body));
    sub.post("/api/webhooks/stripe", async (req: FastifyRequest, rep: FastifyReply) => {
      let ev;
      try {
        ev = verificaFirma(req.body as Buffer, req.headers["stripe-signature"] as string | undefined,
          { v1: d.cfg.STRIPE_WEBHOOK_SECRET, v2: d.cfg.STRIPE_WEBHOOK_SECRET_V2 });
      } catch (e) {
        if (e instanceof FirmaNonValida) return rep.status(400).send({ errore: { codice: "firma_non_valida", cosa: e.message, azione: "Nessuna." } });
        throw e;
      }
      const esito = await trattaEvento(d.db, d.gw, ev, adesso(), d.regole);
      return { ricevuto: true, esito };
    });
  });

  registraMateriali(app, { db: d.db, archivio: d.archivio ?? null, adesso, io, conRuolo });
  registraGuida(app, { db: d.db, io, accessoAnticipato: d.cfg.ACCESSO_ANTICIPATO });
  registraTelemetria(app, { db: d.db, telemetriaEmails: d.cfg.TELEMETRIA_EMAILS, appUrl: d.cfg.TELEMETRIA_APP_URL, archivio: d.archivio ?? null, adesso, io, conRuolo,
    gw: d.gw, sitoUrl: d.cfg.APP_URL, prezzoCents: d.cfg.TELEMETRIA_PREZZO_CENTS, recessoGiorni: d.regole.recessoGiorni, chiave,
    accessoAnticipato: d.cfg.ACCESSO_ANTICIPATO,
    coachAi: {
      emails: d.cfg.COACH_AI_EMAILS, domandeGiorno: d.cfg.COACH_AI_DOMANDE_GIORNO, domandeMese: d.cfg.COACH_AI_DOMANDE_MESE,
      spesaMeseUsd: d.cfg.COACH_AI_SPESA_MESE_USD,
      // la chiave Anthropic sta solo nelle variabili di Render; senza, niente AI
      scrittore: d.scrittore !== undefined ? d.scrittore
        : d.cfg.ANTHROPIC_API_KEY ? scrittoreAnthropic({ apiKey: d.cfg.ANTHROPIC_API_KEY, modello: d.cfg.COACH_AI_MODELLO }) : null,
    } });

  /* ── Cancellazione dell'account ─────────────────────────────────── */
  /* Dopo la cancellazione: file tolti dall'archivio ed email di conferma
     all'indirizzo di prima (diretta: nel database l'indirizzo non c'è più).
     Un errore qui non annulla la cancellazione, già registrata. */
  const dopoEliminazione = async (e: Esito) => {
    if (d.archivio) for (const k of e.file) await d.archivio.elimina(k).catch(() => {});
    if (e.email && d.invia) {
      const it = e.lingua === "it";
      await d.invia({ a: e.email, ...impagina(it
        ? { genere: "servizio", oggetto: "Il tuo account CORDA è stato eliminato", etichetta: "Il tuo account", titolo: "Account eliminato", saluto: `Ciao ${e.nome},`,
            paragrafi: ["il tuo account CORDA Racing Academy è stato eliminato e i tuoi dati personali sono stati cancellati. Conserviamo solo, in forma anonima, i dati di pagamento che la legge ci chiede di tenere per la contabilità.",
              `Se non sei stato tu, scrivi subito a ${EMAIL_INFO}.`] }
        : { genere: "servizio", oggetto: "Your CORDA account has been deleted", etichetta: "Your account", titolo: "Account deleted", saluto: `Hi ${e.nome},`,
            paragrafi: ["your CORDA Racing Academy account has been deleted and your personal data erased. We only keep, anonymised, the payment records the law requires for accounting.",
              `If this wasn't you, write to ${EMAIL_INFO} right away.`] }, e.lingua, d.cfg.APP_URL) })
        .catch((x: Error) => app.log.error({ err: { message: x.message } }, "email eliminazione"));
    }
  };
  // cosa manca prima di poter cancellare: il sito lo mostra prima di chiedere la password
  app.get("/api/io/eliminazione", async (req) => {
    const u = io(req);
    return inTx(d.db, (tx) => ostacoli(tx, u.id));
  });
  app.post("/api/io/elimina", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const u = io(req);
    const b = leggi(z.object({ password: z.string().min(1).max(200), rinuncia_credito: z.boolean().default(false) }), req.body);
    await auth.verificaPassword(d.db, u.id, b.password);
    await controllaEliminabile(d.db, u.id, b.rinuncia_credito);
    await chiudiPerEliminazione(d.db, d.gw, u.id, adesso());
    const e = await eliminaAccount(d.db, { utenteId: u.id, rinunciaCredito: b.rinuncia_credito, ora: adesso() });
    await dopoEliminazione(e);
    return { ok: true };
  });
  // l'amministratore cancella un account indicandone l'email (stesse regole)
  app.post("/api/admin/utenti/elimina", async (req) => {
    const a = conRuolo(req, "admin");
    const b = leggi(z.object({ email: z.string().trim().toLowerCase().email(), rinuncia_credito: z.boolean().default(false) }), req.body);
    const r = await d.db.query("select id, ruoli from utente where email = $1 and eliminato_il is null", [b.email]);
    const t = r.rows[0];
    if (!t) throw err.nonTrovato("L'account con questa email");
    if (t.id === a.id || t.ruoli.includes("admin"))
      throw err.regola("eliminazione_admin", "Un amministratore non si cancella da qui.", "Toglilo prima da ADMIN_EMAILS su Render, oppure lo cancella lui dal suo profilo.");
    await controllaEliminabile(d.db, t.id, b.rinuncia_credito);
    await chiudiPerEliminazione(d.db, d.gw, t.id, adesso());
    const e = await eliminaAccount(d.db, { utenteId: t.id, rinunciaCredito: b.rinuncia_credito, ora: adesso() });
    app.log.info({ eliminato: t.id, da: a.id }, "account eliminato dall'amministratore");
    await dopoEliminazione(e);
    return { ok: true };
  });

  /* Regole correnti, pubbliche: il front-end le mostra, non le decide. */
  app.get("/api/regole", async () => ({
    tetto_ore: d.regole.tettoOre, finestra_cancellazione_ore: d.regole.finestraCancellazioneOre,
    conferma_automatica_ore: d.regole.confermaAutomaticaOre, commissione_bp: d.regole.commissioneBp,
    commissione_scaglioni: d.regole.commissioneScaglioni.map((x) => ({ da_ore: x.daOre, bp: x.bp })),
    trattenuta_contanti_bp: d.regole.trattenutaContantiBp, recesso_giorni: d.regole.recessoGiorni,
    costo_servizio_bp: d.regole.costoServizioBp, telemetria_prezzo_cents: d.cfg.TELEMETRIA_PREZZO_CENTS,
    giorni_lavorativi_liquidazione: d.regole.giorniLavorativiLiquidazione, valuta: "EUR",
    accesso_anticipato: d.cfg.ACCESSO_ANTICIPATO,
  }));

  /* Lista d'attesa: pubblica, risponde sempre allo stesso modo (non rivela
     se l'indirizzo c'era già). Al lancio parte un'email sola. */
  app.post("/api/lista-attesa", { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async (req) => {
    const b = leggi(z.object({ email: z.string().trim().toLowerCase().email().max(254), lingua: z.enum(auth.LINGUE_SITO).default("it"),
      coach_id: Uuid.optional() }), req.body);
    const coach = b.coach_id ? (await d.db.query("select 1 from profilo_coach where utente_id = $1", [b.coach_id])).rowCount ? b.coach_id : null : null;
    await d.db.query(
      `insert into lista_attesa (email, lingua, coach_id) values ($1,$2,$3)
       on conflict (email) do update set lingua = excluded.lingua, coach_id = coalesce(excluded.coach_id, lista_attesa.coach_id)`,
      [b.email, b.lingua, coach]);
    return { ok: true, messaggio: "Fatto: ti scriviamo appena si può prenotare." };
  });

  /* Promemoria via email (inviti): si spengono o si riaccendono dal link in
     fondo all'email, senza accedere. Il token vale solo per questo. Le email
     di servizio (pagamenti, sicurezza, sessioni) arrivano comunque. */
  app.post("/api/promemoria", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const b = leggi(z.object({ token: z.string().regex(/^[0-9a-f]{32,80}$/), attivi: z.boolean() }), req.body);
    const r = await d.db.query(
      "update utente set inviti_spenti = $2 where token_promemoria = $1 and eliminato_il is null returning inviti_spenti",
      [b.token, !b.attivi]);
    if (!r.rowCount) throw err.nonTrovato("Il link");
    return { attivi: !r.rows[0].inviti_spenti };
  });

  app.get("/api/salute", async () => {
    await d.db.query("select 1");
    return { ok: true };
  });

  return app;
}
