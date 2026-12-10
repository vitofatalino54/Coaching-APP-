import { hash, verify } from "@node-rs/argon2";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import type { Db, Q } from "../db.js";
import { inTx } from "../db.js";
import { err, ErroreCorda } from "../errori.js";

/* Password: argon2id (parametri raccomandati OWASP). Token di sessione e di
   recupero: 32 byte casuali consegnati una volta sola, nel database solo
   l'hash SHA-256, così una copia del database non apre nessun account. */
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
const DURATA_SESSIONE_GIORNI = 30;
const DURATA_RECUPERO_MIN = 60;

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
const nuovoToken = () => randomBytes(32).toString("base64url");

export type Ruolo = "pilota" | "coach" | "admin";
export type Utente = { id: string; email: string; nome: string; ruoli: Ruolo[]; lingua: "it" | "en" | "es" | "fr"; fuso: string };

const Password = z.string().min(10, "almeno 10 caratteri").max(200);
const Email = z.string().trim().toLowerCase().email().max(254);
const Fuso = z.string().refine((f) => {
  try { new Intl.DateTimeFormat("it", { timeZone: f }); return true; } catch { return false; }
}, "fuso orario non valido");

// dati fiscali del coach: chiesti alla registrazione, non dopo
export const DatiFiscali = z.object({
  nome_fiscale: z.string().trim().min(2).max(200),
  codice_fiscale: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{11,16}$/, "codice fiscale non valido"),
  partita_iva: z.string().trim().regex(/^[A-Z0-9]{8,14}$/, "partita IVA non valida").optional(),
  indirizzo: z.object({
    via: z.string().trim().min(2).max(200),
    citta: z.string().trim().min(1).max(100),
    cap: z.string().trim().min(3).max(12),
    provincia: z.string().trim().max(50).optional(),
  }),
  paese: z.string().trim().toUpperCase().length(2),
});

/* Lingue in cui un coach può fare coaching (ISO 639-1). La stessa lista è in
   src/App.tsx (LINGUE_COACH): se si aggiunge una lingua, va aggiunta lì. */
/* Lingue del sito (stessa lista di src/i18n.ts). */
export const LINGUE_SITO = ["it", "en", "es", "fr"] as const;

export const LINGUE_COACHING = ["it", "en", "es", "fr", "de", "pt", "nl", "pl", "hr", "sl", "cs", "hu", "ro", "el",
  "sv", "da", "no", "fi", "tr", "ja"] as const;
export const LingueCoaching = z.array(z.enum(LINGUE_COACHING)).min(1).max(10)
  .transform((l) => [...new Set(l)]);
export const Nazionalita = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "nazionalità non valida");
export const IRatingCoach = z.number().int().min(1, "iRating non valido").max(15000, "iRating non valido");

export const Registrazione = z.object({
  email: Email,
  password: Password,
  nome: z.string().trim().min(2).max(100),
  ruolo: z.enum(["pilota", "coach"]),
  lingua: z.enum(LINGUE_SITO).default("it"),
  fuso: Fuso.default("Europe/Rome"),
  fiscale: DatiFiscali.optional(),
  // solo coach, e per il coach obbligatori (lo controlla la rotta): si
  // mostrano ai piloti e servono al filtro per lingua
  nazionalita: Nazionalita.optional(),
  lingue: LingueCoaching.optional(),
  // solo coach, obbligatorio per il coach: il livello su cui i piloti scelgono
  irating: IRatingCoach.optional(),
  // obbligatorio: senza accettazione di Termini e Privacy non si crea l'account
  accetto_termini: z.literal(true, { message: "per registrarti devi accettare i Termini di servizio e aver letto l'Informativa privacy" }),
});
// i dati fiscali del coach sono obbligatori, salvo in accesso anticipato
// (si chiedono poi, prima della verifica dei pagamenti): lo controlla la rotta

async function creaSessione(q: Q, utenteId: string) {
  const token = nuovoToken();
  await q.query(
    `insert into sessione_auth (utente_id, token_hash, scade_il) values ($1, $2, now() + make_interval(days => $3))`,
    [utenteId, hashToken(token), DURATA_SESSIONE_GIORNI],
  );
  return token;
}

/* Versione corrente dei documenti legali (data di pubblicazione). Va
   aggiornata insieme a src/legale.tsx quando i testi cambiano davvero. */
export const TERMINI_VERSIONE = "2026-12-10";

export async function registra(db: Db, input: z.infer<typeof Registrazione>) {
  const password_hash = await hash(input.password, ARGON);
  return inTx(db, async (tx) => {
    const gia = await tx.query("select 1 from utente where email = $1", [input.email]);
    if (gia.rowCount) throw err.conflitto("email_in_uso", "Esiste già un account con questa email.", "Accedi, oppure recupera la password.");
    const u = await tx.query(
      `insert into utente (email, password_hash, nome, ruoli, lingua, fuso, termini_versione, termini_accettati_il)
       values ($1,$2,$3,$4,$5,$6,$7, now()) returning id`,
      [input.email, password_hash, input.nome, [input.ruolo], input.lingua, input.fuso, TERMINI_VERSIONE],
    );
    const id: string = u.rows[0].id;
    if (input.ruolo === "pilota") {
      await tx.query("insert into profilo_pilota (utente_id) values ($1)", [id]);
    } else {
      const f = input.fiscale;
      await tx.query(
        `insert into profilo_coach (utente_id, nome_fiscale, codice_fiscale, partita_iva, indirizzo, paese, nazionalita, lingue,
           irating, irating_aggiornato_il)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9, case when $9::int is null then null else now() end)`,
        [id, f?.nome_fiscale ?? null, f?.codice_fiscale ?? null, f?.partita_iva ?? null, f?.indirizzo ?? null, f?.paese ?? null,
          input.nazionalita ?? null, input.lingue ?? [], input.irating ?? null],
      );
    }
    return { utenteId: id, token: await creaSessione(tx, id) };
  });
}

/* Un utente già pilota può diventare anche coach (o viceversa). */
export async function aggiungiRuolo(db: Db, utenteId: string, ruolo: "pilota" | "coach", fiscale?: z.infer<typeof DatiFiscali>, fiscaleFacoltativo = false) {
  await inTx(db, async (tx) => {
    if (ruolo === "coach") {
      if (!fiscale && !fiscaleFacoltativo) throw err.regola("dati_fiscali_mancanti", "Per diventare coach servono i dati fiscali.", "Compila i dati fiscali e riprova.");
      await tx.query(
        `insert into profilo_coach (utente_id, nome_fiscale, codice_fiscale, partita_iva, indirizzo, paese)
         values ($1,$2,$3,$4,$5,$6) on conflict do nothing`,
        [utenteId, fiscale?.nome_fiscale ?? null, fiscale?.codice_fiscale ?? null, fiscale?.partita_iva ?? null, fiscale?.indirizzo ?? null, fiscale?.paese ?? null],
      );
    } else {
      await tx.query("insert into profilo_pilota (utente_id) values ($1) on conflict do nothing", [utenteId]);
    }
    await tx.query(
      `update utente set ruoli = array(select distinct unnest(ruoli || $2::text)) where id = $1`, [utenteId, ruolo]);
  });
}

// hash fittizio per rendere uguale il tempo di risposta con email inesistente
let hashFinto: Promise<string> | null = null;

export async function accedi(db: Db, email: string, password: string) {
  const r = await db.query("select id, password_hash from utente where email = $1", [email.trim().toLowerCase()]);
  const riga = r.rows[0];
  hashFinto ??= hash(randomBytes(16).toString("hex"), ARGON);
  const ok = await verify(riga?.password_hash ?? (await hashFinto), password).catch(() => false);
  if (!riga || !ok)
    throw new ErroreCorda(401, "credenziali_errate", "Email o password non corrette.", "Controlla i dati, oppure recupera la password.");
  return { utenteId: riga.id as string, token: await creaSessione(db, riga.id) };
}

/* Conferma con la password, per le operazioni che non si possono annullare. */
export async function verificaPassword(db: Db, utenteId: string, password: string) {
  const r = await db.query("select password_hash from utente where id = $1 and eliminato_il is null", [utenteId]);
  const ok = r.rowCount ? await verify(r.rows[0].password_hash, password).catch(() => false) : false;
  if (!ok) throw new ErroreCorda(422, "password_errata", "La password non è corretta.", "Scrivi la password con cui accedi a CORDA e riprova.");
}

export async function utenteDaToken(db: Db, token: string): Promise<Utente | null> {
  const r = await db.query(
    `select u.id, u.email, u.nome, u.ruoli, u.lingua, u.fuso
       from sessione_auth s join utente u on u.id = s.utente_id
      where s.token_hash = $1 and s.revocato_il is null and s.scade_il > now()`,
    [hashToken(token)],
  );
  return r.rows[0] ?? null;
}

export async function esci(db: Db, token: string) {
  await db.query("update sessione_auth set revocato_il = now() where token_hash = $1 and revocato_il is null", [hashToken(token)]);
}

export async function esciOvunque(db: Db, utenteId: string) {
  await db.query("update sessione_auth set revocato_il = now() where utente_id = $1 and revocato_il is null", [utenteId]);
}

/* Recupero: la risposta è identica che l'email esista o no. Il token parte
   per email (coda notifiche), non torna mai nella risposta HTTP. */
export async function chiediRecupero(db: Db, email: string) {
  const r = await db.query("select id from utente where email = $1", [email.trim().toLowerCase()]);
  const id = r.rows[0]?.id;
  if (!id) return null;
  const token = nuovoToken();
  await db.query(
    `insert into recupero_password (utente_id, token_hash, scade_il) values ($1,$2, now() + make_interval(mins => $3))`,
    [id, hashToken(token), DURATA_RECUPERO_MIN],
  );
  await db.query(
    `insert into notifica (utente_id, tipo, dati, chiave) values ($1, 'recupero_password', $2, $3)`,
    [id, { token }, `recupero:${hashToken(token)}`],
  );
  return token; // restituito solo per i test; la rotta HTTP non lo espone
}

export async function reimpostaPassword(db: Db, token: string, nuova: string) {
  Password.parse(nuova);
  const password_hash = await hash(nuova, ARGON);
  await inTx(db, async (tx) => {
    const r = await tx.query(
      `update recupero_password set usato_il = now()
        where token_hash = $1 and usato_il is null and scade_il > now() returning utente_id`,
      [hashToken(token)],
    );
    const id = r.rows[0]?.utente_id;
    if (!id) throw err.regola("link_non_valido", "Il link di recupero è scaduto o è già stato usato.", "Chiedi un nuovo link di recupero.");
    await tx.query("update utente set password_hash = $2 where id = $1", [id, password_hash]);
    // cambiare password chiude tutte le sessioni aperte
    await tx.query("update sessione_auth set revocato_il = now() where utente_id = $1 and revocato_il is null", [id]);
  });
}

/* Ruolo di amministratore agli indirizzi indicati in ADMIN_EMAILS. Si
   applica all'avvio e a ogni registrazione: chi non è nell'elenco non lo
   ottiene mai, e nessuna rotta HTTP lo concede. */
export async function concediAdmin(db: Db, elenco: string, soloEmail?: string) {
  const emails = elenco.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!emails.length) return;
  await db.query(
    `update utente set ruoli = array_append(ruoli, 'admin')
      where email = any($1::text[]) and not ('admin' = any(ruoli)) and ($2::text is null or email = $2)`,
    [emails, soloEmail ?? null]);
}
