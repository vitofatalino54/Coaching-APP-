/* Coach AI, passo 1: le misure. Solo codice, niente AI, costo zero.

   Per una sessione del pilota:
   - si prende il giro di riferimento del coach (stessa pista e auto); se
     non c'è, il pilota si confronta con se stesso: per ogni curva il suo
     giro migliore in quella curva ("giro ideale");
   - le curve si trovano sul riferimento e si misurano sugli stessi metri
     in ogni giro valido del pilota: tempo nella curva, punto di frenata,
     velocità minima, punto del gas pieno, marcia;
   - il distacco dal coach si corregge con l'indice della pista, così una
     pista più lenta non è colpa del pilota;
   - ogni compito del coach diventa un controllo che si conta giro per giro.

   L'AI (coach/ai.ts) riceve solo questo riassunto, mai i campioni. */
import { punti, trovaCurve, type Campioni } from "../telemetria/analisi.js";
import { secondiCondizioni } from "../telemetria/indice.js";
import { nomeCurva } from "./curve.js";

export type CampioniGiro = { passo: number; m: number[]; t: number[]; v: number[]; gas: number[]; freno: number[]; marcia: number[] };
export type GiroPilota = { numero: number; tempo: number; c: CampioniGiro };
export type Cond = { aria: number; pista: number; umidita: number; pioggia?: number; asfalto?: string };

export type TipoCompito = "frenata" | "minima" | "gas" | "costanza" | "libero";
export type Compito = { id: string; tipo: TipoCompito; curva: string | null; soglia: number | null; testo: string; pista_id: number | null; auto_id: number | null };

export type Ingresso = {
  pistaId: number | null; lunghezzaM: number;
  giri: GiroPilota[];                 // solo giri validi
  condizioni: Cond | null;            // del giro migliore
  gommatura: string;
  riferimento: { nome: string; tempo: number; c: CampioniGiro; condizioni: Cond | null; gommatura: string } | null;
  compiti: Compito[];
};

export type MisuraCurva = {
  et: string; nome: string;
  perdita: number;                    // s persi (+) o guadagnati (−) sul miglior giro rispetto al riferimento
  frenata: number | null;             // m: + il pilota frena dopo, − prima
  minima: number;                     // km/h: + più veloce, − più lento al punto più lento
  gas: number | null;                 // m: + gas pieno dopo, − prima
  marcia: number; marcia_rif: number;
  giro_rif: number | null;            // senza coach: il giro del pilota migliore in questa curva
};
export type EsitoCompito = {
  id: string; tipo: TipoCompito; curva: string | null; soglia: number | null; testo: string;
  misurabile: boolean; motivo?: string;
  riusciti?: number; totale?: number; sul_migliore?: number | null;
  esito?: "fatto" | "in_corso" | "da_lavorare";
};
export type Misure = {
  versione: 1;
  confronto: "coach" | "ideale";
  coach: string | null;
  giri_validi: number;
  migliore: { numero: number; tempo: number };
  riferimento_tempo: number;          // tempo del coach, o somma ideale del pilota
  distacco: number;                   // s
  correzione: number | null;          // s dovuti alle condizioni (+ = la pista del pilota era più lenta)
  distacco_corretto: number | null;
  costanza: { media: number; entro_3_decimi: number; scarto_medio: number };
  curve: MisuraCurva[];               // nell'ordine della pista
  principali: string[];               // etichette delle curve dove si perde di più (max 3)
  compiti: EsitoCompito[];
};

const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/* indice del campione più vicino ai metri dati */
function indice(c: CampioniGiro, metri: number) {
  const m = c.m; let a = 0, b = m.length - 1;
  if (metri <= m[0]!) return 0;
  if (metri >= m[b]!) return b;
  while (b - a > 1) { const k = (a + b) >> 1; if (m[k]! <= metri) a = k; else b = k; }
  return metri - m[a]! <= m[b]! - metri ? a : b;
}
/* tempo trascorso al metro dato, interpolato */
function tempoA(c: CampioniGiro, metri: number) {
  const m = c.m; let a = 0, b = m.length - 1;
  if (metri <= m[0]!) return c.t[0]!;
  if (metri >= m[b]!) return c.t[b]!;
  while (b - a > 1) { const k = (a + b) >> 1; if (m[k]! <= metri) a = k; else b = k; }
  const q = (metri - m[a]!) / (m[b]! - m[a]!);
  return c.t[a]! + q * (c.t[b]! - c.t[a]!);
}

type Zona = { et: string; nome: string; daM: number; aM: number; minM: number };

/* Curve del riferimento in metri; due curve vicine con la stessa etichetta
   ufficiale (es. la chicane "1-2") diventano una sola. */
function zone(base: CampioniGiro, pistaId: number | null, lunghezzaM: number): Zona[] {
  const out: Zona[] = [];
  for (const c of trovaCurve(base as unknown as Campioni)) {
    const minM = base.m[c.minimo]!, n = nomeCurva(pistaId, lunghezzaM, minM, c.numero);
    const z = { et: n.et, nome: n.nome, daM: base.m[c.da]!, aM: base.m[c.a]!, minM };
    const u = out[out.length - 1];
    if (u && n.nome && u.et === z.et) {
      if (base.v[indice(base, z.minM)]! < base.v[indice(base, u.minM)]!) u.minM = z.minM;
      u.aM = z.aM;
    } else out.push(z);
  }
  // senza nomi ufficiali le curve si rinumerano dopo le fusioni
  return out;
}

type Punto = { tempo: number; frenataM: number | null; minimaV: number; gasM: number | null; marcia: number };
function misura(c: CampioniGiro, z: Zona): Punto {
  const da = indice(c, z.daM), a = indice(c, z.aM), mi = indice(c, z.minM);
  const p = punti(c as unknown as Campioni, { numero: 0, minimo: mi, da, a });
  return {
    tempo: tempoA(c, z.aM) - tempoA(c, z.daM),
    frenataM: p.frenata == null ? null : c.m[p.frenata]!,
    minimaV: c.v[p.minima]!,
    gasM: p.uscita == null ? null : c.m[p.uscita]!,
    marcia: c.marcia[p.minima]!,
  };
}

export function calcolaMisure(x: Ingresso): Misure | null {
  const giri = x.giri.filter((g) => g.c.m.length > 10 && g.tempo > 0);
  if (!giri.length) return null;
  const best = giri.reduce((a, b) => (b.tempo < a.tempo ? b : a));
  const rif = x.riferimento && x.riferimento.c.m.length > 10 ? x.riferimento : null;
  const base = rif ? rif.c : best.c;
  const zz = zone(base, x.pistaId, x.lunghezzaM);

  // ogni giro, ogni curva
  const tabella = giri.map((g) => ({ g, p: zz.map((z) => misura(g.c, z)) }));
  const iBest = tabella.findIndex((r) => r.g === best);
  const rifPunti = rif ? zz.map((z) => misura(rif.c, z)) : zz.map((_, k) => {
    let m = tabella[0]!; for (const r of tabella) if (r.p[k]!.tempo < m.p[k]!.tempo) m = r;
    return { ...m.p[k]!, giro: m.g.numero };
  });

  const curve: MisuraCurva[] = zz.map((z, k) => {
    const p = tabella[iBest]!.p[k]!, q = rifPunti[k]! as Punto & { giro?: number };
    return {
      et: z.et, nome: z.nome,
      perdita: r2(p.tempo - q.tempo),
      frenata: p.frenataM != null && q.frenataM != null ? Math.round(p.frenataM - q.frenataM) : null,
      minima: Math.round(p.minimaV - q.minimaV),
      gas: p.gasM != null && q.gasM != null ? Math.round(p.gasM - q.gasM) : null,
      marcia: p.marcia, marcia_rif: q.marcia,
      giro_rif: rif ? null : q.giro ?? null,
    };
  });

  const rifTempo = rif ? rif.tempo : best.tempo - curve.reduce((s, c) => s + Math.max(0, c.perdita), 0);
  const distacco = r3(best.tempo - rifTempo);
  let correzione: number | null = null;
  if (rif && x.condizioni && rif.condizioni) {
    const a = secondiCondizioni(x.condizioni as any, x.gommatura, x.lunghezzaM), b = secondiCondizioni(rif.condizioni as any, rif.gommatura, x.lunghezzaM);
    if (a && b) correzione = r2(a.totale - b.totale);
  }

  const tempi = giri.map((g) => g.tempo);
  const costanza = {
    media: r3(tempi.reduce((s, t) => s + t, 0) / tempi.length),
    entro_3_decimi: tempi.filter((t) => t - best.tempo <= 0.3 + 1e-9).length,
    scarto_medio: r2(tempi.reduce((s, t) => s + (t - best.tempo), 0) / tempi.length),
  };

  const principali = [...curve].filter((c) => c.perdita >= 0.03).sort((a, b) => b.perdita - a.perdita).slice(0, 3).map((c) => c.et);

  const compiti = x.compiti.map((t): EsitoCompito => {
    const base0 = { id: t.id, tipo: t.tipo, curva: t.curva, soglia: t.soglia, testo: t.testo };
    if (t.tipo === "libero") return { ...base0, misurabile: false, motivo: "testo" };
    if (t.tipo === "costanza") {
      const s = t.soglia ?? 0.3, ok = tempi.filter((v) => v - best.tempo <= s + 1e-9).length;
      return { ...base0, misurabile: true, riusciti: ok, totale: tempi.length, sul_migliore: null, esito: esito(ok, tempi.length) };
    }
    if (!rif) return { ...base0, misurabile: false, motivo: "senza_riferimento" };
    const k = zz.findIndex((z) => z.et === t.curva);
    if (k < 0) return { ...base0, misurabile: false, motivo: "curva_non_trovata" };
    const q = rifPunti[k]!, s = t.soglia ?? 0;
    const diff = (p: Punto) => t.tipo === "frenata" ? (p.frenataM != null && q.frenataM != null ? p.frenataM - q.frenataM : null)
      : t.tipo === "minima" ? p.minimaV - q.minimaV : (p.gasM != null && q.gasM != null ? p.gasM - q.gasM : null);
    const riesce = (d: number | null) => d != null && (t.tipo === "frenata" ? Math.abs(d) <= s : t.tipo === "minima" ? d >= -s : d <= s);
    const ok = tabella.filter((r) => riesce(diff(r.p[k]!))).length;
    const dm = diff(tabella[iBest]!.p[k]!);
    return { ...base0, misurabile: true, riusciti: ok, totale: tabella.length, sul_migliore: dm == null ? null : Math.round(dm), esito: esito(ok, tabella.length) };
  });

  return {
    versione: 1, confronto: rif ? "coach" : "ideale", coach: rif?.nome ?? null,
    giri_validi: giri.length, migliore: { numero: best.numero, tempo: best.tempo },
    riferimento_tempo: r3(rifTempo), distacco, correzione,
    distacco_corretto: correzione == null ? null : r3(distacco - correzione),
    costanza, curve, principali, compiti,
  };
}

const esito = (ok: number, n: number): "fatto" | "in_corso" | "da_lavorare" =>
  n > 0 && ok / n >= 0.7 ? "fatto" : n > 0 && ok / n >= 0.3 ? "in_corso" : "da_lavorare";

/* Le curve di un giro, con etichetta e nome: il coach le sceglie per i compiti. */
export const curveDelGiro = (c: CampioniGiro, pistaId: number | null, lunghezzaM: number) =>
  zone(c, pistaId, lunghezzaM).map((z) => ({ et: z.et, nome: z.nome }));
