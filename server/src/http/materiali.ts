/* Materiali del coach: archivio file (setup, giri, replay, telemetria,
   documenti) e pagina della settimana (post con testo, immagini e video).

   Chi vede cosa lo decide solo il server:
   - un file d'archivio lo vedono gli allievi del coach, o un solo allievo;
   - un post "pubblico" lo vede chiunque abbia fatto l'accesso, un post
     "allievi" solo gli allievi;
   - allievo = ha ore attive con il coach, oppure una sessione non cancellata
     negli ultimi 60 giorni (o in programma).
   I file vanno e vengono da R2 con indirizzi firmati a scadenza breve. */
import type { FastifyInstance, FastifyRequest } from "fastify";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Db, Q } from "../db.js";
import { inTx } from "../db.js";
import { err } from "../errori.js";
import type { Archivio } from "../archivio/archivio.js";
import type { Utente, Ruolo } from "../auth/auth.js";

export const MB = 1024 * 1024;
export const LIMITE_FILE = 500 * MB;
export const LIMITE_IMMAGINE = 10 * MB;
export const LIMITE_COACH = 5 * 1024 * MB;
export const IMMAGINI_PER_POST = 6;
export const GIORNI_ALLIEVO = 60;

export const CARTELLE = ["setup", "giri", "replay", "telemetria", "documenti"] as const;
const IMMAGINI = ["png", "jpg", "jpeg", "webp"];
/* estensioni ammesse per cartella: niente eseguibili né pagine web */
export const ESTENSIONI: Record<(typeof CARTELLE)[number], string[]> = {
  setup: ["sto", "json", "ini", "zip"],
  giri: ["olap", "blap", "csv", "json", "zip"],
  replay: ["rpy", "acreplay", "zip"],
  telemetria: ["ibt", "csv", "ld", "ldx", "zip"],
  documenti: ["pdf", "txt", "zip", ...IMMAGINI],
};

const estensione = (nome: string) => (nome.match(/\.([A-Za-z0-9]{1,10})$/)?.[1] ?? "").toLowerCase();
/* il tipo lo decide il server dall'estensione: il browser non può far
   servire un file come pagina HTML */
export function tipoDa(ext: string): string {
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  if (ext === "pdf") return "application/pdf";
  return "application/octet-stream";
}
/* iOS rinomina le copie "giro.sto" in "giro.sto 2": l'estensione torna in fondo */
const nomePulito = (n: string) => n.replace(/[\u0000-\u001f\u007f/\\]/g, "_").trim()
  .replace(/\.([A-Za-z0-9]{1,10}) (\d{1,3})$/, " $2.$1").slice(-200);

/* Identificativo YouTube da un indirizzo o dall'identificativo stesso. */
export function idYoutube(v: string): string | null {
  const s = v.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  let u: URL;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const h = u.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, "");
  let id: string | null = null;
  if (h === "youtu.be") id = u.pathname.slice(1).split("/")[0] ?? null;
  else if (h === "youtube.com" || h === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else { const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/); id = m?.[1] ?? null; }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/* È un allievo del coach? */
export async function eAllievo(q: Q, coachId: string, pilotaId: string, ora: Date): Promise<boolean> {
  if (coachId === pilotaId) return false;
  const r = await q.query(
    `select (select coalesce(sum(ore),0) from movimento where coach_id = $1 and pilota_id = $2) > 0
         or exists (select 1 from sessione where coach_id = $1 and pilota_id = $2 and stato <> 'cancellata'
                     and fine > $3::timestamptz - make_interval(days => $4)) as si`,
    [coachId, pilotaId, ora, GIORNI_ALLIEVO]);
  return !!r.rows[0]?.si;
}

type Aiuti = {
  db: Db;
  archivio: Archivio | null;
  adesso: () => Date;
  io: (req: FastifyRequest) => Utente;
  conRuolo: (req: FastifyRequest, r: Ruolo) => Utente;
};

const Uuid = z.string().uuid();
const leggi = <T extends z.ZodTypeAny>(s: T, v: unknown): z.infer<T> => s.parse(v ?? {});
const testoBreve = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));

export function registraMateriali(app: FastifyInstance, a: Aiuti) {
  const { db } = a;
  const archivio = () => {
    if (!a.archivio) throw err.servizio("L'archivio dei file non è ancora attivo.");
    return a.archivio;
  };
  const idDa = (req: FastifyRequest, k = "id") => Uuid.parse((req.params as any)[k]);

  /* spazio occupato: file pronti e caricamenti iniziati nelle ultime 24 ore */
  const spazioUsato = async (q: Q, coachId: string) => (await q.query(
    `select coalesce(sum(dimensione),0)::bigint as b from file_coach
      where coach_id = $1 and eliminato_il is null and (stato = 'pronto' or creato_il > $2::timestamptz - interval '1 day')`,
    [coachId, a.adesso()])).rows[0].b as number;

  /* Prenota un caricamento: controlla tipo, dimensione e spazio, poi firma
     un indirizzo valido 15 minuti per quel file e quella dimensione. */
  async function prenota(coachId: string, f: {
    nomeFile: string; dimensione: number; uso: "archivio" | "post"; cartella?: string | null; postId?: string | null;
    titolo?: string | null; auto?: string | null; pista?: string | null; visibilita?: "allievi" | "allievo"; pilotaId?: string | null;
  }) {
    const arch = archivio();
    const nome = nomePulito(f.nomeFile);
    const ext = estensione(nome);
    const ammesse = f.uso === "post" ? IMMAGINI : ESTENSIONI[f.cartella as keyof typeof ESTENSIONI] ?? [];
    if (!ammesse.includes(ext))
      throw err.regola("tipo_file_non_ammesso", `I file .${ext || "?"} non sono ammessi qui.`, `Formati ammessi: ${ammesse.map((x) => "." + x).join(", ")}.`, { ammesse });
    const limite = f.uso === "post" ? LIMITE_IMMAGINE : LIMITE_FILE;
    if (f.dimensione > limite)
      throw err.regola("file_troppo_grande", `Il file supera il limite di ${limite / MB} MB.`, "Comprimi il file (per esempio in .zip) o dividilo.", { limite });
    const id = randomUUID();
    const chiave = `coach/${coachId}/${f.uso}/${id}.${ext}`;
    const tipo = tipoDa(ext);
    await inTx(db, async (tx) => {
      const usato = await spazioUsato(tx, coachId);
      if (usato + f.dimensione > LIMITE_COACH)
        throw err.regola("spazio_esaurito", "Hai finito lo spazio a disposizione (5 GB).", "Elimina qualche file vecchio e riprova.", { usato, limite: LIMITE_COACH });
      if (f.uso === "post") {
        const n = await tx.query("select count(*)::int as n from file_coach where post_id = $1 and eliminato_il is null", [f.postId]);
        if (n.rows[0].n >= IMMAGINI_PER_POST)
          throw err.regola("troppe_immagini", `Un post può avere al massimo ${IMMAGINI_PER_POST} immagini.`, "Togli un'immagine prima di aggiungerne un'altra.");
      }
      await tx.query(
        `insert into file_coach (id, coach_id, chiave, nome_file, titolo, uso, cartella, post_id, auto, pista, visibilita, pilota_id, tipo, dimensione)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [id, coachId, chiave, nome, f.titolo ?? "", f.uso, f.cartella ?? null, f.postId ?? null, f.auto ?? null, f.pista ?? null,
          f.visibilita ?? "allievi", f.pilotaId ?? null, tipo, f.dimensione]);
    });
    return { id, tipo, url_caricamento: await arch.urlCaricamento({ chiave, tipo, dimensione: f.dimensione }) };
  }

  const fileDelCoach = async (coachId: string, id: string) => {
    const r = await db.query("select * from file_coach where id = $1 and coach_id = $2 and eliminato_il is null", [id, coachId]);
    if (!r.rows[0]) throw err.nonTrovato("Il file");
    return r.rows[0];
  };
  const eliminaFile = async (f: { id: string; chiave: string }) => {
    await db.query("update file_coach set eliminato_il = $2 where id = $1 and eliminato_il is null", [f.id, a.adesso()]);
    // l'oggetto si toglie da R2; se R2 non risponde resta il record eliminato
    if (a.archivio) await a.archivio.elimina(f.chiave).catch(() => {});
  };
  const verificaAllievoDelCoach = async (coachId: string, pilotaId: string) => {
    if (!(await eAllievo(db, coachId, pilotaId, a.adesso()))) throw err.regola("non_allievo", "Questo pilota non è (più) un tuo allievo.", "Scegli un allievo con ore attive o una sessione recente.");
  };

  const vistaFile = (f: any) => ({
    id: f.id, nome_file: f.nome_file, titolo: f.titolo, cartella: f.cartella, auto: f.auto, pista: f.pista,
    visibilita: f.visibilita, pilota_id: f.pilota_id, pilota_nome: f.pilota_nome ?? null, dimensione: f.dimensione,
    tipo: f.tipo, creato_il: f.creato_il, coach_id: f.coach_id, coach_nome: f.coach_nome ?? null,
  });

  /* ── Archivio: lato coach ─────────────────────────────────────────── */
  app.get("/api/coach-area/file", async (req) => {
    const u = a.conRuolo(req, "coach");
    const r = await db.query(
      `select f.*, p.nome as pilota_nome from file_coach f left join utente p on p.id = f.pilota_id
        where f.coach_id = $1 and f.uso = 'archivio' and f.stato = 'pronto' and f.eliminato_il is null
        order by f.creato_il desc`, [u.id]);
    return { attivo: !!a.archivio, usato: await spazioUsato(db, u.id), limite: LIMITE_COACH, limite_file: LIMITE_FILE,
      estensioni: ESTENSIONI, file: r.rows.map(vistaFile) };
  });

  const DatiFile = z.object({
    titolo: testoBreve(120), auto: testoBreve(80), pista: testoBreve(80),
    visibilita: z.enum(["allievi", "allievo"]).default("allievi"), pilota_id: Uuid.nullish(),
  });
  app.post("/api/coach-area/file", async (req, rep) => {
    const u = a.conRuolo(req, "coach");
    const b = leggi(DatiFile.extend({
      nome_file: z.string().trim().min(1).max(200), dimensione: z.number().int().positive(), cartella: z.enum(CARTELLE),
    }), req.body);
    const pilotaId = b.visibilita === "allievo" ? b.pilota_id ?? null : null;
    if (b.visibilita === "allievo") {
      if (!pilotaId) throw err.regola("allievo_mancante", "Non hai scelto l'allievo.", "Scegli a chi è destinato il file.");
      await verificaAllievoDelCoach(u.id, pilotaId);
    }
    const r = await prenota(u.id, { nomeFile: b.nome_file, dimensione: b.dimensione, uso: "archivio", cartella: b.cartella,
      titolo: b.titolo, auto: b.auto, pista: b.pista, visibilita: b.visibilita, pilotaId });
    return rep.status(201).send(r);
  });

  /* Il browser ha finito il PUT: si controlla che l'oggetto ci sia e abbia
     la dimensione dichiarata, poi il file diventa visibile. */
  app.post("/api/coach-area/file/:id/completa", async (req) => {
    const u = a.conRuolo(req, "coach");
    const f = await fileDelCoach(u.id, idDa(req));
    if (f.stato === "pronto") return { id: f.id, stato: "pronto" };
    const dim = await archivio().dimensione(f.chiave);
    if (dim === null) throw err.conflitto("caricamento_incompleto", "Il file non è arrivato all'archivio.", "Riprova a caricarlo.");
    if (dim !== Number(f.dimensione)) {
      await eliminaFile(f);
      throw err.conflitto("caricamento_diverso", "Il file arrivato è diverso da quello dichiarato.", "Riprova a caricarlo.");
    }
    await db.query("update file_coach set stato = 'pronto' where id = $1", [f.id]);
    return { id: f.id, stato: "pronto" };
  });

  app.patch("/api/coach-area/file/:id", async (req) => {
    const u = a.conRuolo(req, "coach");
    const f = await fileDelCoach(u.id, idDa(req));
    if (f.uso !== "archivio") throw err.nonTrovato("Il file");
    const b = leggi(DatiFile.extend({ cartella: z.enum(CARTELLE).optional() }), req.body);
    const pilotaId = b.visibilita === "allievo" ? b.pilota_id ?? null : null;
    if (b.visibilita === "allievo") {
      if (!pilotaId) throw err.regola("allievo_mancante", "Non hai scelto l'allievo.", "Scegli a chi è destinato il file.");
      await verificaAllievoDelCoach(u.id, pilotaId);
    }
    if (b.cartella && !ESTENSIONI[b.cartella].includes(estensione(f.nome_file)))
      throw err.regola("tipo_file_non_ammesso", "Questo tipo di file non va in quella cartella.", "Scegli un'altra cartella.");
    await db.query("update file_coach set titolo = coalesce($2, ''), auto = $3, pista = $4, visibilita = $5, pilota_id = $6, cartella = coalesce($7, cartella) where id = $1",
      [f.id, b.titolo, b.auto, b.pista, b.visibilita, pilotaId, b.cartella ?? null]);
    return { ok: true };
  });

  app.delete("/api/coach-area/file/:id", async (req, rep) => {
    const u = a.conRuolo(req, "coach");
    await eliminaFile(await fileDelCoach(u.id, idDa(req)));
    return rep.status(204).send();
  });

  app.get("/api/coach-area/file/:id/scarica", async (req) => {
    const u = a.conRuolo(req, "coach");
    const f = await fileDelCoach(u.id, idDa(req));
    return { url: await archivio().urlScaricamento({ chiave: f.chiave, nomeFile: f.nome_file }) };
  });

  /* ── Archivio: lato pilota ────────────────────────────────────────── */
  /* file di tutti i coach di cui è allievo, più quelli destinati a lui */
  const fileVisibili = async (pilotaId: string, soloId?: string) => (await db.query(
    `select f.*, c.nome as coach_nome from file_coach f join utente c on c.id = f.coach_id
      where f.uso = 'archivio' and f.stato = 'pronto' and f.eliminato_il is null and ($3::uuid is null or f.id = $3)
        and (f.pilota_id = $1 or f.visibilita = 'allievi')
        and ((select coalesce(sum(ore),0) from movimento m where m.coach_id = f.coach_id and m.pilota_id = $1) > 0
          or exists (select 1 from sessione s where s.coach_id = f.coach_id and s.pilota_id = $1 and s.stato <> 'cancellata'
                      and s.fine > $2::timestamptz - make_interval(days => ${GIORNI_ALLIEVO})))
      order by f.creato_il desc`, [pilotaId, a.adesso(), soloId ?? null])).rows;

  app.get("/api/pilota/materiali", async (req) => {
    const u = a.conRuolo(req, "pilota");
    return { attivo: !!a.archivio, file: (await fileVisibili(u.id)).map(vistaFile) };
  });
  app.get("/api/pilota/materiali/:id/scarica", async (req) => {
    const u = a.conRuolo(req, "pilota");
    const [f] = await fileVisibili(u.id, idDa(req));
    if (!f) throw err.nonTrovato("Il file");
    return { url: await archivio().urlScaricamento({ chiave: f.chiave, nomeFile: f.nome_file }) };
  });

  /* ── Pagina della settimana ───────────────────────────────────────── */
  const DatiPost = z.object({
    titolo: z.string().trim().min(1).max(120),
    testo: z.string().max(8000).default(""),
    serie: testoBreve(120), pista: testoBreve(120), settimana: testoBreve(40),
    video: z.string().trim().max(300).optional(),
    visibilita: z.enum(["pubblico", "allievi"]),
  });
  const videoDa = (v?: string) => {
    if (!v) return null;
    const id = idYoutube(v);
    if (!id) throw err.regola("video_non_valido", "Il link del video non è un video YouTube.", "Incolla l'indirizzo del video da YouTube (youtube.com o youtu.be).");
    return id;
  };

  /* post con le loro immagini (indirizzi firmati, da mostrare nella pagina) */
  async function conImmagini(posts: any[]) {
    if (!posts.length) return [];
    const imm = await db.query(
      `select id, post_id, chiave, nome_file from file_coach where post_id = any($1) and uso = 'post' and stato = 'pronto' and eliminato_il is null order by creato_il`,
      [posts.map((p) => p.id)]);
    const urls = await Promise.all(imm.rows.map(async (i) => ({ ...i,
      url: a.archivio ? await a.archivio.urlScaricamento({ chiave: i.chiave, nomeFile: i.nome_file, inLinea: true }) : null })));
    return posts.map((p) => ({
      id: p.id, coach_id: p.coach_id, coach_nome: p.coach_nome ?? undefined, titolo: p.titolo, testo: p.testo, serie: p.serie, pista: p.pista,
      settimana: p.settimana, video_yt: p.video_yt, visibilita: p.visibilita, creato_il: p.creato_il, modificato_il: p.modificato_il,
      immagini: urls.filter((i) => i.post_id === p.id).map((i) => ({ id: i.id, url: i.url, nome_file: i.nome_file })),
    }));
  }
  const postDelCoach = async (coachId: string, id: string) => {
    const r = await db.query("select * from post_coach where id = $1 and coach_id = $2 and eliminato_il is null", [id, coachId]);
    if (!r.rows[0]) throw err.nonTrovato("Il post");
    return r.rows[0];
  };

  app.get("/api/coach-area/post", async (req) => {
    const u = a.conRuolo(req, "coach");
    const r = await db.query("select * from post_coach where coach_id = $1 and eliminato_il is null order by creato_il desc limit 50", [u.id]);
    return { archivio_attivo: !!a.archivio, post: await conImmagini(r.rows) };
  });
  app.post("/api/coach-area/post", async (req, rep) => {
    const u = a.conRuolo(req, "coach");
    const b = leggi(DatiPost, req.body);
    const r = await db.query(
      `insert into post_coach (coach_id, titolo, testo, serie, pista, settimana, video_yt, visibilita) values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
      [u.id, b.titolo, b.testo, b.serie, b.pista, b.settimana, videoDa(b.video), b.visibilita]);
    return rep.status(201).send((await conImmagini(r.rows))[0]);
  });
  app.put("/api/coach-area/post/:id", async (req) => {
    const u = a.conRuolo(req, "coach");
    const p = await postDelCoach(u.id, idDa(req));
    const b = leggi(DatiPost, req.body);
    const r = await db.query(
      `update post_coach set titolo = $2, testo = $3, serie = $4, pista = $5, settimana = $6, video_yt = $7, visibilita = $8, modificato_il = $9
        where id = $1 returning *`,
      [p.id, b.titolo, b.testo, b.serie, b.pista, b.settimana, videoDa(b.video), b.visibilita, a.adesso()]);
    return (await conImmagini(r.rows))[0];
  });
  app.delete("/api/coach-area/post/:id", async (req, rep) => {
    const u = a.conRuolo(req, "coach");
    const p = await postDelCoach(u.id, idDa(req));
    await db.query("update post_coach set eliminato_il = $2 where id = $1", [p.id, a.adesso()]);
    const imm = await db.query("select id, chiave from file_coach where post_id = $1 and eliminato_il is null", [p.id]);
    for (const f of imm.rows) await eliminaFile(f);
    return rep.status(204).send();
  });
  app.post("/api/coach-area/post/:id/immagini", async (req, rep) => {
    const u = a.conRuolo(req, "coach");
    const p = await postDelCoach(u.id, idDa(req));
    const b = leggi(z.object({ nome_file: z.string().trim().min(1).max(200), dimensione: z.number().int().positive() }), req.body);
    return rep.status(201).send(await prenota(u.id, { nomeFile: b.nome_file, dimensione: b.dimensione, uso: "post", postId: p.id }));
  });

  /* Pagina pubblica del coach: post pubblici a tutti, post "allievi" solo
     ai suoi allievi (e al coach stesso). */
  app.get("/api/coach/:id/post", async (req) => {
    const u = a.io(req);
    const coachId = idDa(req);
    const c = await db.query("select 1 from profilo_coach where utente_id = $1 and (candidatura = 'approvata' or utente_id = $2)", [coachId, u.id]);
    if (!c.rowCount) throw err.nonTrovato("Il coach");
    const vedeTutto = u.id === coachId || (await eAllievo(db, coachId, u.id, a.adesso()));
    const r = await db.query(
      `select * from post_coach where coach_id = $1 and eliminato_il is null and ($2 or visibilita = 'pubblico')
        order by creato_il desc limit 20`, [coachId, vedeTutto]);
    return { allievo: vedeTutto, post: await conImmagini(r.rows) };
  });

  /* ── Segnalazioni ─────────────────────────────────────────────────── */
  app.post("/api/segnalazioni", { config: { rateLimit: { max: 10, timeWindow: "1 hour" } } }, async (req, rep) => {
    const u = a.io(req);
    const b = leggi(z.object({ post_id: Uuid.optional(), file_id: Uuid.optional(), motivo: z.string().trim().min(3).max(1000) })
      .refine((x) => !!x.post_id !== !!x.file_id, "indica un post o un file"), req.body);
    // si segnala solo ciò che si può vedere
    if (b.post_id) {
      const p = await db.query("select coach_id, visibilita from post_coach where id = $1 and eliminato_il is null", [b.post_id]);
      const x = p.rows[0];
      if (!x || (x.visibilita !== "pubblico" && !(await eAllievo(db, x.coach_id, u.id, a.adesso())))) throw err.nonTrovato("Il post");
    } else {
      const [f] = await fileVisibili(u.id, b.file_id);
      if (!f) throw err.nonTrovato("Il file");
    }
    await db.query("insert into segnalazione (autore_id, post_id, file_id, motivo) values ($1,$2,$3,$4)",
      [u.id, b.post_id ?? null, b.file_id ?? null, b.motivo]);
    return rep.status(201).send({ ok: true });
  });

  app.get("/api/admin/archivio/verifica", async (req) => {
    a.conRuolo(req, "admin");
    if (!a.archivio) return { attivo: false, passi: [{ passo: "configurazione", ok: false, dettaglio: "mancano una o più variabili R2_* su Render" }] };
    const origine = String(req.headers.origin || "");
    return { attivo: true, passi: a.archivio.diagnosi ? await a.archivio.diagnosi(origine) : [] };
  });

  app.get("/api/admin/segnalazioni", async (req) => {
    a.conRuolo(req, "admin");
    const r = await db.query(
      `select s.id, s.motivo, s.creata_il, s.post_id, s.file_id, a.nome as autore_nome,
              coalesce(p.titolo, f.nome_file) as oggetto, coalesce(p.testo, f.titolo) as dettaglio,
              cu.id as coach_id, cu.nome as coach_nome
         from segnalazione s join utente a on a.id = s.autore_id
         left join post_coach p on p.id = s.post_id left join file_coach f on f.id = s.file_id
         join utente cu on cu.id = coalesce(p.coach_id, f.coach_id)
        where s.stato = 'aperta' order by s.creata_il`);
    return r.rows;
  });
  app.post("/api/admin/segnalazioni/:id", async (req) => {
    a.conRuolo(req, "admin");
    const b = leggi(z.object({ azione: z.enum(["chiudi", "rimuovi"]) }), req.body);
    const s = (await db.query("select * from segnalazione where id = $1 and stato = 'aperta'", [idDa(req)])).rows[0];
    if (!s) throw err.nonTrovato("La segnalazione");
    if (b.azione === "rimuovi") {
      if (s.post_id) {
        await db.query("update post_coach set eliminato_il = coalesce(eliminato_il, $2) where id = $1", [s.post_id, a.adesso()]);
        const imm = await db.query("select id, chiave from file_coach where post_id = $1 and eliminato_il is null", [s.post_id]);
        for (const f of imm.rows) await eliminaFile(f);
      } else {
        const f = (await db.query("select id, chiave from file_coach where id = $1", [s.file_id])).rows[0];
        if (f) await eliminaFile(f);
      }
    }
    // chiude tutte le segnalazioni aperte sullo stesso contenuto
    await db.query(
      `update segnalazione set stato = $3, chiusa_il = $4 where stato = 'aperta' and (post_id = $1 or file_id = $2)`,
      [s.post_id, s.file_id, b.azione === "rimuovi" ? "rimosso" : "chiusa", a.adesso()]);
    return { ok: true };
  });
}
