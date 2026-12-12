/* Telemetria in diretta: l'app manda ogni secondo i campioni letti dalla
   memoria di iRacing (20 al secondo); qui si dividono in giri, come fa
   l'analisi dei file a fine sessione, e si tiene in memoria solo quello che
   serve a chi guarda: il giro in corso, il migliore della sessione e
   l'elenco dei tempi. Niente database: la diretta è di passaggio, i giri
   veri arrivano comunque a fine sessione dal file .ibt.

   Regole, le stesse dell'analisi dei file:
   - un giro comincia quando l'auto passa sul traguardo (LapDistPct da
     oltre 0,9 a sotto 0,1); il tempo è l'istante del passaggio, ricavato
     per interpolazione, e poi corretto con il tempo ufficiale di iRacing
     (LapLastLapTime) appena arriva;
   - il primo giro dopo i box è "uscita", senza tempo;
   - un giro con un incidente è "nonvalido", uno passato dalla corsia box è
     "rientro". */

export type InfoDiretta = {
  pista: string; pistaId: number | null; auto: string; autoId: number | null;
  lunghezzaM: number; tipo: string; settori?: number[];
  condizioni?: { aria: number; pista: number; umidita: number; ventoKmh: number; ventoDa: number; cielo: string; asfalto: string };
};
/* Un pacchetto dall'app: canali in colonne, stesso numero di valori. */
export type Pacchetto = {
  t: number[];     // SessionTime, s
  d: number[];     // LapDist, m
  p: number[];     // LapDistPct, 0–1
  v: number[];     // km/h
  gas: number[]; freno: number[]; // %
  marcia: number[]; sterzo: number[]; // marcia, gradi
  lat: number[]; lon: number[];
  ok: number[];    // 1 = auto in pista (IsOnTrack e superficie nota)
  box: number[];   // 1 = corsia box o piazzola
  inc: number[];   // incidenti della sessione (PlayerCarMyIncidentCount)
  ll: number[];    // LapLastLapTime, s
};
export const CANALI_LIVE = ["t", "d", "p", "v", "gas", "freno", "marcia", "sterzo", "lat", "lon", "ok", "box", "inc", "ll"] as const;
/* I campioni di un giro per chi guarda: t dall'inizio del giro, m dal traguardo. */
export const CANALI_GIRO = ["t", "m", "v", "gas", "freno", "marcia", "sterzo", "lat", "lon"] as const;
export type CampioniGiro = Record<(typeof CANALI_GIRO)[number], number[]>;
export type GiroDiretta = { numero: number; tipo: "uscita" | "valido" | "nonvalido" | "rientro"; tempo: number | null; incidenti: number };

const MAX_CAMPIONI = 40_000;   // più di 30 minuti a 20 Hz: un giro così non si tiene
const MAX_GIRI = 300;
const vuoti = (): CampioniGiro => ({ t: [], m: [], v: [], gas: [], freno: [], marcia: [], sterzo: [], lat: [], lon: [] });

type Corrente = { numero: number; daTraguardo: boolean; t0: number; inc0: number; box: boolean; c: CampioniGiro };

export class Diretta {
  info: InfoDiretta | null = null;
  giri: GiroDiretta[] = [];
  migliore: { numero: number; tempo: number; c: CampioniGiro } | null = null;
  corrente: Corrente | null = null;
  aggiornato = 0;           // ms dell'ultimo pacchetto
  inizio = 0;               // ms del primo pacchetto
  ultimo: { v: number; gas: number; freno: number; marcia: number; m: number; inPista: boolean; box: boolean } | null = null;
  private prec: { t: number; d: number; p: number; ok: boolean } | null = null;
  private chiusoIl = -Infinity;  // SessionTime dell'ultimo passaggio sul traguardo
  private llVisto = 0;
  private numero = 0;

  constructor(ora: number) { this.inizio = ora; this.aggiornato = ora; }

  aggiungi(k: Pacchetto, ora: number, info?: InfoDiretta | null) {
    if (info) this.info = info;
    this.aggiornato = ora;
    const n = k.t.length;
    for (let i = 0; i < n; i++) this.campione(k, i);
  }

  private campione(k: Pacchetto, i: number) {
    const t = k.t[i]!, d = k.d[i]!, p = k.p[i]!, ok = k.ok[i] === 1, box = k.box[i] === 1;
    const pr = this.prec;
    // la sessione è ripartita (SessionTime torna indietro): si ricomincia
    if (pr && t < pr.t - 1) { this.corrente = null; this.prec = null; }
    this.ultimo = { v: k.v[i]!, gas: k.gas[i]!, freno: k.freno[i]!, marcia: k.marcia[i]!, m: d, inPista: ok, box };

    // tempo ufficiale di iRacing per il giro appena chiuso
    const ll = k.ll[i]!;
    if (ll > 0 && ll !== this.llVisto) {
      this.llVisto = ll;
      const g = this.giri[this.giri.length - 1];
      if (g && g.tempo != null && t - this.chiusoIl < 10 && Math.abs(ll - g.tempo) < .5) {
        g.tempo = Math.round(ll * 1000) / 1000;
        if (this.migliore?.numero === g.numero) this.migliore.tempo = g.tempo;
      }
    }

    if (!ok) { this.corrente = null; this.prec = { t, d, p, ok }; return; }
    if (!this.corrente) this.corrente = this.nuovo(false, t, k.inc[i]!);

    const passaggio = pr && pr.ok && pr.p > .9 && p < .1;
    if (passaggio) {
      const q = (1 - pr.p) / ((p + 1 - pr.p) || 1), tc = pr.t + q * (t - pr.t);
      this.chiudi(tc, k.inc[i]!);
      this.chiusoIl = tc;
      this.corrente = this.nuovo(true, tc, k.inc[i]!);
      // primo punto sul traguardo
      this.aggiungiPunto(this.corrente, 0, 0, k, i);
    }
    const c = this.corrente;
    if (box) c.box = true;
    const ultimoM = c.c.m.length ? c.c.m[c.c.m.length - 1]! : -Infinity;
    // subito dopo il traguardo LapDist può valere ancora la lunghezza della pista
    const salto = c.daTraguardo && c.c.m.length < 10 && d > 1000 && this.info && d > this.info.lunghezzaM * .5;
    if (d > ultimoM && !salto) {
      if (c.c.m.length >= MAX_CAMPIONI) { this.corrente = null; }
      else this.aggiungiPunto(c, t - c.t0, d, k, i);
    }
    this.prec = { t, d, p, ok };
  }

  private nuovo(daTraguardo: boolean, t0: number, inc: number): Corrente {
    this.numero++;
    return { numero: this.numero, daTraguardo, t0, inc0: inc, box: false, c: vuoti() };
  }

  private aggiungiPunto(c: Corrente, t: number, m: number, k: Pacchetto, i: number) {
    const x = c.c;
    x.t.push(Math.round(t * 1000) / 1000); x.m.push(Math.round(m * 10) / 10);
    x.v.push(k.v[i]!); x.gas.push(k.gas[i]!); x.freno.push(k.freno[i]!); x.marcia.push(k.marcia[i]!);
    x.sterzo.push(k.sterzo[i]!); x.lat.push(k.lat[i]!); x.lon.push(k.lon[i]!);
  }

  private chiudi(tc: number, inc: number) {
    const c = this.corrente; if (!c) return;
    const incidenti = Math.max(0, inc - c.inc0);
    const tempo = c.daTraguardo ? Math.round((tc - c.t0) * 1000) / 1000 : null;
    const tipo = !c.daTraguardo ? "uscita" : c.box ? "rientro" : incidenti > 0 ? "nonvalido" : "valido";
    this.giri.push({ numero: c.numero, tipo, tempo, incidenti });
    if (this.giri.length > MAX_GIRI) this.giri.shift();
    if (tipo === "valido" && tempo != null && (!this.migliore || tempo < this.migliore.tempo)) {
      // ultimo punto sul traguardo, così il giro arriva fino alla lunghezza della pista
      const lung = this.info?.lunghezzaM || c.c.m[c.c.m.length - 1]!;
      if (lung > c.c.m[c.c.m.length - 1]!) {
        for (const k of CANALI_GIRO) c.c[k].push(c.c[k][c.c[k].length - 1]!);
        c.c.t[c.c.t.length - 1] = tempo; c.c.m[c.c.m.length - 1] = lung;
      }
      this.migliore = { numero: c.numero, tempo, c: c.c };
    }
  }

  /* lo stato per chi guarda; `da` = quanti campioni del giro in corso ha già */
  vista(ora: number, giro?: number, da = 0) {
    const c = this.corrente;
    const stessa = c && giro === c.numero;
    const inizio = stessa ? Math.max(0, Math.min(da, c.c.m.length)) : 0;
    const nuovi: Partial<CampioniGiro> = {};
    if (c) for (const k of CANALI_GIRO) nuovi[k] = c.c[k].slice(inizio);
    return {
      attiva: ora - this.aggiornato < ATTIVA_MS,
      aggiornato: new Date(this.aggiornato).toISOString(),
      info: this.info, giri: this.giri, ultimo: this.ultimo,
      migliore: this.migliore ? { numero: this.migliore.numero, tempo: this.migliore.tempo } : null,
      corrente: c ? { numero: c.numero, daTraguardo: c.daTraguardo, da: inizio, campioni: nuovi } : null,
    };
  }
}

export const ATTIVA_MS = 20_000;          // senza dati da 20 s la diretta è ferma
export const DIMENTICA_MS = 30 * 60_000;  // dopo 30 minuti si libera la memoria
