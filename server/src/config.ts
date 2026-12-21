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
  // accesso anticipato: i coach si registrano e preparano il profilo, i piloti
  // non possono ancora comprare ore (lasciano l'email per l'apertura)
  // email agli amministratori (ADMIN_EMAILS) a ogni nuovo pilota o coach
  AVVISO_REGISTRAZIONI: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
  ACCESSO_ANTICIPATO: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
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
  // chiave pubblicabile (non segreta) per il modulo dei dati di pagamento
  // dentro CORDA. Vuota = il coach va sulla pagina di Stripe come prima.
  STRIPE_PUBLISHABLE_KEY: z
    .string()
    .default("")
    .refine((k) => k === "" || k.startsWith("pk_test_"), { message: "STRIPE_PUBLISHABLE_KEY deve essere una chiave di sandbox (pk_test_…)" }),
  // email: senza chiave le notifiche restano in coda
  RESEND_API_KEY: z.string().default(""),
  EMAIL_MITTENTE: z.string().default("CORDA Racing Academy <onboarding@resend.dev>"),
  // indirizzi che ricevono il ruolo di amministratore (separati da virgola)
  ADMIN_EMAILS: z.string().default(""),
  // telemetria in prova: email che la vedono (separate da virgola), "*" = tutti.
  // Gli amministratori la vedono sempre. Diventerà l'abbonamento del pilota.
  TELEMETRIA_EMAILS: z.string().default(""),
  // Coach AI: chiave Anthropic (solo qui, mai nel sito). Vuota = debrief
  // automatico senza AI e chat spenta.
  ANTHROPIC_API_KEY: z.string().default(""),
  COACH_AI_MODELLO: z.string().default("claude-opus-5-5"),
  // chi ha il Coach AI mentre il piano non è deciso: email separate da
  // virgola, "*" = tutti quelli con la telemetria. Gli admin sempre.
  COACH_AI_EMAILS: z.string().default(""),
  COACH_AI_DOMANDE_GIORNO: z.coerce.number().int().min(0).max(1000).default(20),
  COACH_AI_DOMANDE_MESE: z.coerce.number().int().min(0).max(10000).default(100),
  // tetto di spesa del mese in dollari: superato, l'AI si ferma da sola fino al mese dopo
  COACH_AI_SPESA_MESE_USD: z.coerce.number().min(0).max(100000).default(50),
  // indirizzo da cui scaricare l'app per Windows (vuoto = non ancora pubblica)
  TELEMETRIA_APP_URL: z.string().default(""),
  STRIPE_WEBHOOK_SECRET_V2: z.string().default(""),
  COMMISSIONE_BP: z.coerce.number().int().min(0).max(10000).default(1200),
  // commissione a scaglioni per coppia pilota–coach: "ore_da:bp,…", es.
  // "0:1500,10:1200,40:800" = 15% le prime 10 ore, 12% fino a 40, poi 8%.
  // Vuoto = commissione fissa COMMISSIONE_BP.
  COMMISSIONE_SCAGLIONI: z.string().default("").transform((v, ctx) => {
    if (!v.trim()) return [] as Scaglione[];
    const out: Scaglione[] = [];
    for (const parte of v.split(",")) {
      const m = parte.trim().match(/^(\d+):(\d+)$/);
      if (!m) { ctx.addIssue({ code: "custom", message: `scaglione non valido: "${parte}" (formato ore:bp)` }); return z.NEVER; }
      out.push({ daOre: Number(m[1]), bp: Number(m[2]) });
    }
    if (out[0]!.daOre !== 0 || out.some((x, i) => x.bp > 10000 || (i > 0 && x.daOre <= out[i - 1]!.daOre))) {
      ctx.addIssue({ code: "custom", message: "gli scaglioni partono da 0 ore, crescono e non superano 10000 bp" }); return z.NEVER;
    }
    return out;
  }),
  TRATTENUTA_CONTANTI_BP: z.coerce.number().int().min(0).max(10000).default(300),
  // costo di servizio a carico del pilota su ogni acquisto di ore (punti base,
  // 300 = 3%), sopra il prezzo del coach: copre il costo del pagamento
  COSTO_SERVIZIO_BP: z.coerce.number().int().min(0).max(2000).default(300),
  // abbonamento mensile del pilota alla telemetria, in centesimi
  TELEMETRIA_PREZZO_CENTS: z.coerce.number().int().min(100).max(100_000).default(690),
  TETTO_ORE: z.coerce.number().int().positive().default(100),
  FINESTRA_CANCELLAZIONE_ORE: z.coerce.number().int().positive().default(24),
  CONFERMA_AUTOMATICA_ORE: z.coerce.number().int().positive().default(72),
  AVVISO_CONFERMA_ORE_PRIMA: z.coerce.number().int().positive().default(24),
  GIORNI_LAVORATIVI_LIQUIDAZIONE: z.coerce.number().int().positive().default(3),
  RECESSO_GIORNI: z.coerce.number().int().min(0).default(14),
  // archivio file (Cloudflare R2): senza queste variabili l'archivio è spento
  // accetta anche l'endpoint intero incollato da Cloudflare
  R2_ACCOUNT_ID: z.string().default("").transform((v) => v.trim().replace(/^https?:\/\//i, "").replace(/\.r2\.cloudflarestorage\.com.*$/i, "").replace(/\/.*$/, "").trim()),
  R2_ACCESS_KEY_ID: z.string().default("").transform((v) => v.trim()),
  R2_SECRET_ACCESS_KEY: z.string().default("").transform((v) => v.trim()),
  R2_BUCKET: z.string().default("").transform((v) => v.trim()),
});

export type Config = z.infer<typeof Schema>;
export type Scaglione = { daOre: number; bp: number };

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
  // commissione del primo scaglione (quella di un pilota nuovo)
  commissioneBp: number;
  commissioneScaglioni: Scaglione[];
  trattenutaContantiBp: number;
  costoServizioBp: number;
  tettoOre: number;
  finestraCancellazioneOre: number;
  confermaAutomaticaOre: number;
  avvisoConfermaOrePrima: number;
  giorniLavorativiLiquidazione: number;
  recessoGiorni: number;
};

export const regoleDa = (c: Config): Regole => ({
  commissioneBp: c.COMMISSIONE_SCAGLIONI.length ? c.COMMISSIONE_SCAGLIONI[0]!.bp : c.COMMISSIONE_BP,
  commissioneScaglioni: c.COMMISSIONE_SCAGLIONI.length ? c.COMMISSIONE_SCAGLIONI : [{ daOre: 0, bp: c.COMMISSIONE_BP }],
  trattenutaContantiBp: c.TRATTENUTA_CONTANTI_BP,
  costoServizioBp: c.COSTO_SERVIZIO_BP,
  tettoOre: c.TETTO_ORE,
  finestraCancellazioneOre: c.FINESTRA_CANCELLAZIONE_ORE,
  confermaAutomaticaOre: c.CONFERMA_AUTOMATICA_ORE,
  avvisoConfermaOrePrima: c.AVVISO_CONFERMA_ORE_PRIMA,
  giorniLavorativiLiquidazione: c.GIORNI_LAVORATIVI_LIQUIDAZIONE,
  recessoGiorni: c.RECESSO_GIORNI,
});

/* Commissione per la prossima ora, date le ore già maturate con quel pilota. */
export function bpCommissione(r: Regole, orePrecedenti: number): number {
  let bp = r.commissioneScaglioni[0]?.bp ?? r.commissioneBp;
  for (const x of r.commissioneScaglioni) if (orePrecedenti >= x.daOre) bp = x.bp;
  return bp;
}
