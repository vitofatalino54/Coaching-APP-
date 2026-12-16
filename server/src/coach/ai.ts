/* Coach AI, passo 2: le parole.

   L'AI (un modello Claude di Anthropic, chiamato solo dal server) riceve
   le misure calcolate da coach/misure.ts, i compiti del coach e la lingua.
   Non riceve file, nomi completi, email o dati di pagamento.

   Regole fisse (nel prompt di sistema):
   - usa solo i numeri delle misure, non ne inventa;
   - non propone modifiche di assetto, non contraddice il coach;
   - non parla di soldi, prezzi o altri coach;
   - se non è sicuro lo dice e propone di chiedere al coach.

   Controllo: il server confronta ogni numero scritto dall'AI con le misure.
   Se uno non torna, si chiede di nuovo una volta; poi si usa il testo
   automatico (testoAutomatico), che non usa l'AI.

   Senza ANTHROPIC_API_KEY su Render non c'è nessuna chiamata: il debrief
   automatico funziona lo stesso, la chat resta spenta. */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { Misure } from "./misure.js";

export type Lingua = "it" | "en" | "es" | "fr";
export const Debrief = z.object({
  sintesi: z.string(),
  punti: z.array(z.object({ curva: z.string(), titolo: z.string(), spiegazione: z.string() })),
  esercizio: z.object({ titolo: z.string(), istruzioni: z.string() }),
});
export type Debrief = z.infer<typeof Debrief>;
export type Uso = { modello: string; input: number; output: number; cache_scritti: number; cache_letti: number };
export type Turno = { ruolo: "pilota" | "ai"; testo: string };

export interface Scrittore {
  readonly modello: string;
  debrief(m: Misure, lingua: Lingua, correzione?: string): Promise<{ dati: Debrief | null; uso: Uso }>;
  risposta(m: Misure, domanda: string, storico: Turno[], lingua: Lingua, correzione?: string): Promise<{ testo: string | null; uso: Uso }>;
}

/* Prezzi in dollari per milione di token (listino Anthropic): servono solo
   per il riepilogo dei costi. Un modello non in tabella conta come Opus. */
const PREZZI: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20], "claude-sonnet-5-5": [2, 10], "claude-haiku-5-5": [0.1, 0.5],
};
/* costo in milionesimi di dollaro (interi) */
export function costoMicro(u: Uso) {
  const [i, o] = PREZZI[u.modello] ?? PREZZI["claude-opus-5-5"]!;
  return Math.round(u.input * i + u.cache_scritti * i * 1.25 + u.cache_letti * i * 0.1 + u.output * o);
}

const NOMI_LINGUA: Record<Lingua, string> = { it: "italiano", en: "English", es: "español", fr: "français" };

const SISTEMA = `Sei il Coach AI di CORDA Racing Academy: aiuti un pilota di iRacing ad allenarsi tra una lezione e l'altra con il suo coach.

Ricevi le MISURE di una sessione, calcolate dal server confrontando il giro migliore del pilota con il giro di riferimento del suo coach (confronto "coach") oppure con il suo stesso giro migliore curva per curva (confronto "ideale").
Significato dei campi:
- perdita: secondi persi (+) o guadagnati (−) nella curva rispetto al riferimento;
- frenata: metri; positivo = il pilota frena dopo, negativo = frena prima;
- minima: km/h al punto più lento; negativo = più lento del riferimento;
- gas: metri; positivo = gas pieno dopo, negativo = prima;
- marcia / marcia_rif: marcia al punto più lento;
- correzione: secondi dovuti alle condizioni della pista (positivo = la pista del pilota era più lenta); distacco_corretto = distacco − correzione;
- compiti: i compiti dati dal coach, con quanti giri riusciti su quanti (riusciti / totale);
- principali: le curve dove si perde di più.
Le curve si chiamano con la loro etichetta: "C" seguito da et (es. C1, C8-10) e, se c'è, il nome.

Regole, sempre:
1. Usa solo numeri presenti nelle MISURE (puoi arrotondarli). Non inventare misure, tempi o distanze che non ci sono.
2. Non proporre modifiche di assetto. Se il pilota chiede dell'assetto, digli di chiederlo al suo coach.
3. Non contraddire i compiti del coach: aiutano a raggiungerli.
4. Non parlare di soldi, prezzi, abbonamenti o altri coach.
5. Se i dati non bastano per rispondere, dillo e proponi di chiedere al coach.
6. Parla al pilota con il tu, in modo semplice e concreto, frasi brevi. Niente elenchi lunghi.`;

const ISTR_DEBRIEF = `Scrivi il debrief di questa sessione:
- sintesi: 2 o 3 frasi su com'è andata (distacco, correzione per le condizioni se c'è, costanza);
- punti: al massimo 3, le curve più importanti tra le "principali", con cosa fa il pilota e cosa provare (curva = etichetta et);
- esercizio: uno solo, concreto, per la prossima uscita, legato al punto più importante o a un compito del coach.`;

/* ── Testo automatico, senza AI ────────────────────────────────────── */
const fmt = (x: number, d = 2, l: Lingua = "it") => (l === "en" ? x.toFixed(d) : x.toFixed(d).replace(".", ","));
export function testoAutomatico(m: Misure, l: Lingua): Debrief {
  const T = (it: string, en: string) => (l === "it" ? it : en);
  const et = (c: { et: string; nome: string }) => `C${c.et}${c.nome ? ` ${c.nome}` : ""}`;
  const rif = m.confronto === "coach" ? T(`il riferimento di ${m.coach}`, `${m.coach}'s reference`) : T("il tuo giro ideale", "your ideal lap");
  let sintesi = T(`Miglior giro contro ${rif}: +${fmt(m.distacco, 3, l)} s.`, `Best lap against ${rif}: +${fmt(m.distacco, 3, l)} s.`);
  if (m.correzione != null && Math.abs(m.correzione) >= 0.05)
    sintesi += " " + T(`Le condizioni della pista valgono ${fmt(m.correzione, 2, l)} s: corretto per le condizioni il distacco è ${fmt(m.distacco_corretto!, 3, l)} s.`,
      `Track conditions account for ${fmt(m.correzione, 2, l)} s: corrected for conditions the gap is ${fmt(m.distacco_corretto!, 3, l)} s.`);
  sintesi += " " + T(`${m.costanza.entro_3_decimi} giri su ${m.giri_validi} entro 3 decimi dal migliore.`, `${m.costanza.entro_3_decimi} of ${m.giri_validi} laps within 3 tenths of your best.`);
  const punti = m.principali.map((e) => {
    const c = m.curve.find((x) => x.et === e)!;
    const cose: string[] = [];
    if (c.frenata != null && Math.abs(c.frenata) >= 5) cose.push(c.frenata < 0 ? T(`freni ${-c.frenata} m prima`, `you brake ${-c.frenata} m earlier`) : T(`freni ${c.frenata} m dopo`, `you brake ${c.frenata} m later`));
    if (Math.abs(c.minima) >= 2) cose.push(c.minima < 0 ? T(`velocità minima ${-c.minima} km/h più bassa`, `minimum speed ${-c.minima} km/h lower`) : T(`velocità minima ${c.minima} km/h più alta`, `minimum speed ${c.minima} km/h higher`));
    if (c.gas != null && Math.abs(c.gas) >= 5) cose.push(c.gas > 0 ? T(`gas pieno ${c.gas} m dopo`, `full throttle ${c.gas} m later`) : T(`gas pieno ${-c.gas} m prima`, `full throttle ${-c.gas} m earlier`));
    if (c.marcia !== c.marcia_rif) cose.push(T(`marcia ${c.marcia} invece di ${c.marcia_rif}`, `gear ${c.marcia} instead of ${c.marcia_rif}`));
    return { curva: c.et, titolo: `${et(c)}: +${fmt(c.perdita, 2, l)} s`, spiegazione: cose.length ? cose.join(", ") + "." : T("Perdi tempo in tutta la curva.", "You lose time through the whole corner.") };
  });
  const p0 = m.curve.find((x) => x.et === m.principali[0]);
  const esercizio = p0
    ? { titolo: T(`${et(p0)}: 10 giri di lavoro`, `${et(p0)}: 10 focused laps`),
        istruzioni: T("Guarda solo questa curva, non il tempo sul giro. Cambia una cosa alla volta, poi confronta la sessione con questa.",
          "Focus only on this corner, not the lap time. Change one thing at a time, then compare the session with this one.") }
    : { titolo: T("Costanza", "Consistency"), istruzioni: T("10 giri cercando di stare entro 3 decimi dal tuo migliore.", "10 laps trying to stay within 3 tenths of your best.") };
  return { sintesi, punti, esercizio };
}

/* ── Controllo dei numeri ──────────────────────────────────────────── */
function numeriMisure(m: Misure): number[] {
  const out: number[] = [];
  const visita = (x: unknown) => {
    if (typeof x === "number" && Number.isFinite(x)) out.push(Math.abs(x));
    else if (typeof x === "string") for (const p of x.match(/\d+(?:[.,]\d+)?/g) ?? []) out.push(Number(p.replace(",", ".")));
    else if (Array.isArray(x)) x.forEach(visita);
    else if (x && typeof x === "object") Object.values(x).forEach(visita);
  };
  visita(m);
  // tempi in secondi scritti anche come m:ss
  for (const t of [m.migliore.tempo, m.riferimento_tempo, m.costanza.media]) out.push(t % 60);
  // differenze e somme semplici che l'AI può ragionevolmente scrivere
  out.push(Math.abs(m.migliore.tempo - m.riferimento_tempo));
  for (const c of m.compiti) if (c.totale != null && c.riusciti != null) out.push(c.totale - c.riusciti);
  return out;
}
/* Numeri del testo che non tornano con le misure. Si ammette l'arrotondamento
   alla cifra scritta (4 per 4,4; 0,2 per 0,24) e i numeri piccoli fino a 10
   (conteggi: "3 curve", "10 giri"). */
export function numeriNonTrovati(testo: string, m: Misure): string[] {
  const ammessi = numeriMisure(m);
  const fuori: string[] = [];
  const pulito = testo.replace(/\b(\d+):(\d{2}(?:[.,]\d+)?)\b/g, (_, mm, ss) => ` ${mm}:${ss} `);
  for (const p of pulito.match(/\d+(?::\d{2})?(?:[.,]\d+)?/g) ?? []) {
    let n: number, dec: number;
    if (p.includes(":")) { const [a, b] = p.split(":"); n = Number(a) * 60 + Number(b!.replace(",", ".")); dec = (b!.split(/[.,]/)[1] ?? "").length; }
    else { n = Number(p.replace(",", ".")); dec = (p.split(/[.,]/)[1] ?? "").length; }
    if (!p.includes(":") && !p.includes(".") && !p.includes(",") && n <= 10) continue;
    const tol = 0.5 * 10 ** -dec + 1e-9;
    const tutti = p.includes(":") ? [m.migliore.tempo, m.riferimento_tempo, m.costanza.media] : ammessi;
    if (!tutti.some((a) => Math.abs(a - n) <= tol)) fuori.push(p);
  }
  return fuori;
}
export const testoDebrief = (d: Debrief) => [d.sintesi, ...d.punti.flatMap((p) => [p.titolo, p.spiegazione]), d.esercizio.titolo, d.esercizio.istruzioni].join("\n");

/* ── Il modello vero (Anthropic) ───────────────────────────────────── */
export function scrittoreAnthropic(o: { apiKey: string; modello: string; timeoutMs?: number }): Scrittore {
  const client = new Anthropic({ apiKey: o.apiKey, timeout: o.timeoutMs ?? 60_000, maxRetries: 2 });
  const uso = (r: { usage: { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null } }): Uso => ({
    modello: o.modello, input: r.usage.input_tokens, output: r.usage.output_tokens,
    cache_scritti: r.usage.cache_creation_input_tokens ?? 0, cache_letti: r.usage.cache_read_input_tokens ?? 0,
  });
  // sistema fisso + misure: le domande successive sulla stessa sessione rileggono le misure dalla cache
  const sistema = (m: Misure, l: Lingua) => [
    { type: "text" as const, text: SISTEMA },
    { type: "text" as const, text: `MISURE:\n${JSON.stringify(m)}\n\nLingua delle risposte: ${NOMI_LINGUA[l]}.`, cache_control: { type: "ephemeral" as const } },
  ];
  return {
    modello: o.modello,
    async debrief(m, l, correzione) {
      const r = await client.beta.messages.parse({
        model: o.modello, max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
        output_config: { effort: "medium", format: betaZodOutputFormat(Debrief) },
        system: sistema(m, l),
        messages: [{ role: "user", content: ISTR_DEBRIEF + (correzione ? `\n\n${correzione}` : "") }],
      });
      if (r.stop_reason === "refusal") return { dati: null, uso: uso(r) };
      return { dati: r.parsed_output ?? null, uso: uso(r) };
    },
    async risposta(m, domanda, storico, l, correzione) {
      const messages: Anthropic.Beta.BetaMessageParam[] = [];
      for (const t of storico.slice(-6)) messages.push({ role: t.ruolo === "pilota" ? "user" : "assistant", content: t.testo });
      while (messages[0]?.role === "assistant") messages.shift();
      messages.push({ role: "user", content: domanda + (correzione ? `\n\n(${correzione})` : "") });
      const r = await client.beta.messages.create({
        model: o.modello, max_tokens: 2000,
        betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
        output_config: { effort: "low" },
        system: [...sistema(m, l), { type: "text", text: "Rispondi alla domanda del pilota in poche frasi (al massimo 120 parole), senza titoli." }],
        messages,
      });
      if (r.stop_reason === "refusal") return { testo: null, uso: uso(r) };
      const testo = r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
      return { testo: testo || null, uso: uso(r) };
    },
  };
}

/* Debrief con controllo dei numeri: un secondo tentativo, poi il testo automatico. */
export async function scriviDebrief(s: Scrittore | null, m: Misure, l: Lingua, registra: (u: Uso) => Promise<void>) {
  if (!s) return { dati: testoAutomatico(m, l), fonte: "automatico" as const };
  let correzione: string | undefined;
  for (let i = 0; i < 2; i++) {
    try {
      const r = await s.debrief(m, l, correzione);
      await registra(r.uso);
      if (!r.dati) break;
      const fuori = numeriNonTrovati(testoDebrief(r.dati), m);
      if (!fuori.length && r.dati.punti.length <= 3) return { dati: { ...r.dati, punti: r.dati.punti.slice(0, 3) }, fonte: "ai" as const };
      correzione = `Attenzione: questi numeri non sono nelle MISURE: ${fuori.join(", ")}. Riscrivi usando solo numeri delle MISURE, al massimo 3 punti.`;
    } catch (e) {
      console.error("coach ai, debrief:", (e as Error).message);
      break;
    }
  }
  return { dati: testoAutomatico(m, l), fonte: "automatico" as const };
}

export async function scriviRisposta(s: Scrittore, m: Misure, domanda: string, storico: Turno[], l: Lingua, registra: (u: Uso) => Promise<void>) {
  let correzione: string | undefined;
  for (let i = 0; i < 2; i++) {
    const r = await s.risposta(m, domanda, storico, l, correzione);
    await registra(r.uso);
    if (!r.testo) break;
    const fuori = numeriNonTrovati(r.testo, m);
    if (!fuori.length) return { testo: r.testo, verificata: true };
    correzione = `Nella risposta precedente c'erano numeri che non sono nelle MISURE (${fuori.join(", ")}): rispondi usando solo numeri delle MISURE.`;
  }
  return { testo: null, verificata: false };
}
