/* Indice della pista (deciso il 17/12/2026): quanto le condizioni rendono la
   pista lenta o veloce, in secondi al giro, per confrontare sessioni diverse.
   È un calcolo, non usa l'AI.

   Regole del titolare:
   - più la pista è pulita, più è veloce: la gommatura lascia detriti e porta
     sottosterzo. A Monza da pista pulita a gommatura massima ballano
     0,5–0,7 s al giro a parità di temperatura (qui 0,6);
   - pista più calda = più lenta;
   - aria più calda = più lenta (il motore respira peggio);
   - umidità più alta = più lenta;
   - il vento si mostra ma non entra nel calcolo.
   I secondi sono tarati su Monza e si scalano con la lunghezza della pista.
   I pesi di temperatura e umidità sono stime iniziali: si correggono qui
   (PESI) quando ci sono abbastanza giri veri per misurarli.
   Pista bagnata o pioggia: la sessione resta fuori dal confronto. */

export const MONZA_M = 5793;
export const PESI = {
  gommaturaMassima: 0.6,  // s al giro da pista pulita a gommatura massima
  pistaPerGrado: 0.02,    // s al giro per °C di pista
  ariaPerGrado: 0.01,     // s al giro per °C di aria
  umiditaPerPunto: 0.001, // s al giro per punto di umidità (0→100% = 0,1 s)
};

/* Livello di gommatura da 0 (pista pulita) a 1 (massima). "Alta" delle
   versioni dell'app fino alla 0.4 vale sia high sia maximum usage: 0,85.
   Sconosciuta o "come la sessione prima": metà, e la stima lo dice. */
export function livelloGommatura(g: string | null | undefined): { livello: number; noto: boolean } {
  const t = (g ?? "").toLowerCase();
  if (t.includes("pulita") || t.includes("clean")) return { livello: 0, noto: true };
  if (t.includes("bassa") || t.includes("light") || t.includes("slight") || t.includes("low")) return { livello: 0.25, noto: true };
  if (t.includes("media") || t.includes("moderate")) return { livello: 0.5, noto: true };
  if (t.includes("massima") || t.includes("maximum")) return { livello: 1, noto: true };
  if (t.includes("alta") || t.includes("high")) return { livello: 0.85, noto: true };
  return { livello: 0.5, noto: false };
}

type Cond = { aria: number; pista: number; umidita: number; asfalto?: string; pioggia?: number } | null | undefined;
export type Voci = { gommatura: number; pista: number; aria: number; umidita: number };

const asciutta = (c: NonNullable<Cond>) => !(c.pioggia && c.pioggia > 0) && (!c.asfalto || /asciutto|sconosciuto/i.test(c.asfalto) && !/quasi/i.test(c.asfalto));

/* Secondi al giro dovuti alle condizioni, rispetto a una pista ideale
   (pulita, 0 °C, umidità 0): conta solo la differenza tra due sessioni. */
export function secondiCondizioni(c: Cond, gommatura: string | null | undefined, lunghezzaM: number) {
  if (!c || !Number.isFinite(c.pista) || !Number.isFinite(c.aria) || !Number.isFinite(c.umidita)) return null;
  if (!asciutta(c)) return null;
  const scala = lunghezzaM > 0 ? lunghezzaM / MONZA_M : 1;
  const g = livelloGommatura(gommatura);
  const voci: Voci = {
    gommatura: g.livello * PESI.gommaturaMassima * scala,
    pista: c.pista * PESI.pistaPerGrado * scala,
    aria: c.aria * PESI.ariaPerGrado * scala,
    umidita: c.umidita * PESI.umiditaPerPunto * scala,
  };
  return { totale: voci.gommatura + voci.pista + voci.aria + voci.umidita, voci, gommaturaNota: g.noto };
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;

export type Indice = {
  /* 0–100: 100 la pista più veloce del gruppo, 0 la più lenta; null se è l'unica */
  percentuale: number | null;
  piu_veloce: boolean; piu_lenta: boolean;
  /* secondi al giro in più rispetto alla pista migliore del gruppo */
  secondi: number;
  /* il miglior giro come se fosse stato fatto sulla pista migliore */
  corretto: number | null;
  /* quanto pesa ogni condizione rispetto alla pista migliore (s al giro) */
  voci: Voci;
  /* sessioni confrontate: stessa pista e stessa auto, asciutte */
  confrontate: number;
  gommatura_nota: boolean;
} | { escluso: "bagnata" | "dati_mancanti" };

type Riga = { pista: string; pista_id: number | null; auto: string; auto_id: number | null; lunghezza_m: number; gommatura: string;
  condizioni: Cond; migliore: number | null };

/* Indice per ogni sessione dell'elenco, confrontando quelle con la stessa
   pista e la stessa auto. */
export function indiceSessioni<T extends Riga>(righe: T[]): Array<T & { indice: Indice }> {
  const calc = righe.map((r) => secondiCondizioni(r.condizioni, r.gommatura, r.lunghezza_m));
  const gruppo = (r: Riga) => `${r.pista_id ?? r.pista}|${r.auto_id ?? r.auto}`;
  const gruppi = new Map<string, number[]>();
  righe.forEach((r, i) => { if (calc[i]) gruppi.set(gruppo(r), [...(gruppi.get(gruppo(r)) ?? []), i]); });
  return righe.map((r, i) => {
    const c = calc[i];
    if (!c) {
      const bagnata = !!r.condizioni && Number.isFinite(r.condizioni.pista) && !asciutta(r.condizioni);
      return { ...r, indice: { escluso: bagnata ? "bagnata" : "dati_mancanti" } };
    }
    const membri = gruppi.get(gruppo(r))!;
    const tot = membri.map((j) => calc[j]!.totale);
    const min = Math.min(...tot), max = Math.max(...tot);
    const best = calc[membri[tot.indexOf(min)]!]!;
    const secondi = c.totale - min;
    const percentuale = membri.length < 2 ? null : max - min < 0.0005 ? 100 : Math.round((100 * (max - c.totale)) / (max - min));
    return { ...r, indice: {
      percentuale,
      piu_veloce: membri.length > 1 && max - min >= 0.0005 && c.totale === min,
      piu_lenta: membri.length > 1 && max - min >= 0.0005 && c.totale === max,
      secondi: r3(secondi),
      corretto: r.migliore == null ? null : r3(r.migliore - secondi),
      voci: { gommatura: r3(c.voci.gommatura - best.voci.gommatura), pista: r3(c.voci.pista - best.voci.pista),
        aria: r3(c.voci.aria - best.voci.aria), umidita: r3(c.voci.umidita - best.voci.umidita) },
      confrontate: membri.length,
      gommatura_nota: c.gommaturaNota,
    } };
  });
}
