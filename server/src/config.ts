import { z } from "zod";

/* Render passa gli indirizzi dei servizi senza schema ("corda.onrender.com"):
   qui si completa con https://. */
const conSchema = (v: unknown) => (typeof v === "string" && v && !/^https?:\/\//.test(v) ? `https://${v}` : v);
const listaConSchema = (v: unknown) => (typeof v === "string" ? v.split(",").map((x) => String(conSchema(x.trim()))).join(",") : v);

/* Tutta la configurazione arriva dall'ambiente. Nessun segreto nel codice. */
const Schema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().default(3000),
  APP_URL: z.preprocess(conSchema, z.string().url().default("http://localhost:5173")),
  CORS_ORIGINS: z.preprocess(listaConSchema, z.string().default("http://localhost:5173")),
  // SOLO PER LE PROVE: un coach che si registra è approvato subito, senza
  // revisione. Con una chiave Stripe non di sandbox non sarebbe comunque
  // possibile avviare il server (vedi STRIPE_SECRET_KEY).
  APPROVAZIONE_AUTOMATICA_COACH: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  // esegue i lavori pianificati dentro il server ogni 15 minuti (per hosting
  // senza scheduler); altrimenti si usa "npm run jobs" da uno scheduler
  LAVORI_INTERNI: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  // true solo dietro un proxy fidato (altrimenti X-Forwarded-For è
  // falsificabile e aggira il limite di tentativi di accesso)
  TRUST_PROXY: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  STRIPE_SECRET_KEY: z
    .string()
    .default("")
    // regola del progetto: solo sandbox. Una chiave live blocca l'avvio.
    .refine((k) => k === "" || k.startsWith("sk_test_") || k.startsWith("rk_test_"), {
      message: "STRIPE_SECRET_KEY deve essere una chiave di sandbox (sk_test_…)",
    }),
  STRIPE_WEBHOOK_SECRET: z.string().default(""),
  // email: senza chiave le notifiche restano in coda
  RESEND_API_KEY: z.string().default(""),
  EMAIL_MITTENTE: z.string().default("CORDA <onboarding@resend.dev>"),
  // indirizzi che ricevono il ruolo di amministratore (separati da virgola)
  ADMIN_EMAILS: z.string().default(""),
  STRIPE_WEBHOOK_SECRET_V2: z.string().default(""),
  COMMISSIONE_BP: z.coerce.number().int().min(0).max(10000).default(1200),
  TRATTENUTA_CONTANTI_BP: z.coerce.number().int().min(0).max(10000).default(600),
  TETTO_ORE: z.coerce.number().int().positive().default(100),
  FINESTRA_CANCELLAZIONE_ORE: z.coerce.number().int().positive().default(24),
  CONFERMA_AUTOMATICA_ORE: z.coerce.number().int().positive().default(72),
  AVVISO_CONFERMA_ORE_PRIMA: z.coerce.number().int().positive().default(24),
  GIORNI_LAVORATIVI_LIQUIDAZIONE: z.coerce.number().int().positive().default(3),
  RECESSO_GIORNI: z.coerce.number().int().min(0).default(14),
});

export type Config = z.infer<typeof Schema>;

export function leggiConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const r = Schema.safeParse(env);
  if (!r.success) {
    const righe = r.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Configurazione non valida:\n${righe}`);
  }
  return r.data;
}

/* Le regole economiche correnti. Ogni movimento ne salva una copia: chi
   legge un movimento vecchio legge le regole di allora, non queste. */
export type Regole = {
  commissioneBp: number;
  trattenutaContantiBp: number;
  tettoOre: number;
  finestraCancellazioneOre: number;
  confermaAutomaticaOre: number;
  avvisoConfermaOrePrima: number;
  giorniLavorativiLiquidazione: number;
  recessoGiorni: number;
};

export const regoleDa = (c: Config): Regole => ({
  commissioneBp: c.COMMISSIONE_BP,
  trattenutaContantiBp: c.TRATTENUTA_CONTANTI_BP,
  tettoOre: c.TETTO_ORE,
  finestraCancellazioneOre: c.FINESTRA_CANCELLAZIONE_ORE,
  confermaAutomaticaOre: c.CONFERMA_AUTOMATICA_ORE,
  avvisoConfermaOrePrima: c.AVVISO_CONFERMA_ORE_PRIMA,
  giorniLavorativiLiquidazione: c.GIORNI_LAVORATIVI_LIQUIDAZIONE,
  recessoGiorni: c.RECESSO_GIORNI,
});
