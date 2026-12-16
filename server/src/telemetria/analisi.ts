/* Dalla registrazione grezza alla sessione divisa in giri, con le
   condizioni della pista e i punti di ogni curva. Le regole sono quelle
   concordate (vedi docs/mockup-telemetria):

   - Punto di frenata: freno sopra il 3%
   - Picco: primo punto al 95% della pressione massima della frenata
   - Tempo di attacco: dal punto di frenata al picco
   - Ingresso: freno di nuovo sotto il 3%
   - Percorrenza: velocità minima
   - Riapertura: gas sopra il 3%, all'inizio della spinta che porta al gas
     pieno (i colpi di gas automatici in scalata non contano)
   - Uscita: gas al 100% (99% per tollerare il rumore del pedale)
   - Rettilineo: 100 m dopo l'uscita del riferimento
   Curva senza frenata: l'ingresso è quando il gas scende sotto il 90%. */
import type { Ibt } from "./ibt.js";

export const SOGLIA_FRENO = 3, PICCO = .95, SOGLIA_GAS = 3, GAS_PIENO = 99, ALZATA = 90, RETTILINEO_M = 100;

export type Condizioni = {
  aria: number; pista: number; umidita: number;
  ventoKmh: number; ventoDa: number;      // gradi da nord, senso orario: da dove arriva il vento
  cielo: string; pioggia: number; asfalto: string;
};
export type TipoGiro = "uscita" | "valido" | "nonvalido" | "rientro" | "incompleto";
export type Giro = {
  numero: number; tipo: TipoGiro;
  tempo: number | null;                   // secondi, solo per i giri completi
  da: number; a: number;                  // righe del file
  daM: number; aM: number;                // metri dalla linea del traguardo
  incidenti: number; fuoriPista: number;  // righe con l'auto fuori pista
  condizioni: Condizioni;
};
export type Sessione = {
  pista: string; pistaId: number | null; lunghezzaM: number; settori: number[];
  auto: string; autoId: number | null;
  tipo: string; gommatura: string; gommaturaOriginale: string;
  inizio: string | null;
  giri: Giro[];
};

const CIELO = ["Sereno", "Poco nuvoloso", "Nuvoloso", "Coperto"];
const ASFALTO = ["Sconosciuto", "Asciutto", "Quasi asciutto", "Appena umido", "Umido", "Bagnato", "Molto bagnato", "Allagato"];
const SUPERFICIE_FUORI = 0; // irsdk_TrkLoc: -1 non in pista, 0 fuori pista, 1 box, 2 corsia box, 3 in pista

export function gommatura(s: string): string {
  const t = s.toLowerCase();
  if (t.includes("carry")) return "Come la sessione prima";
  if (t.includes("maximum")) return "Massima";
  if (t.includes("high")) return "Alta";
  if (t.includes("moderate")) return "Media";
  if (t.includes("light") || t.includes("slight") || t.includes("low")) return "Bassa";
  if (t.includes("clean") || t.includes("no rubber")) return "Pista pulita";
  return s || "Non indicata";
}

const num = (x: unknown) => { const n = parseFloat(String(x ?? "")); return Number.isFinite(n) ? n : NaN; };
const media = (a: Float64Array | null, da: number, fino: number, d = NaN) => {
  if (!a || fino <= da) return d; let s = 0; for (let i = da; i < fino; i++) s += a[i]!; return s / (fino - da);
};
const gradi = (r: number) => ((r * 180 / Math.PI) % 360 + 360) % 360;

/* media delle condizioni tra due righe */
export function condizioni(f: Ibt, da: number, fino: number): Condizioni {
  const w = f.info.WeekendInfo ?? {};
  // la direzione del vento è un angolo: si fa la media dei vettori, non dei numeri
  const dir = f.serie("WindDir"); let sx = 0, cy = 0;
  if (dir) for (let i = da; i < fino; i++) { sx += Math.sin(dir[i]!); cy += Math.cos(dir[i]!); }
  const umid = media(f.serie("RelativeHumidity"), da, fino, num(w.TrackRelativeHumidity) / 100);
  const cielo = Math.round(media(f.serie("Skies"), da, fino, -1));
  const asf = Math.round(media(f.serie("TrackWetness"), da, fino, 0));
  return {
    aria: arr(media(f.serie("AirTemp"), da, fino, num(w.TrackAirTemp)), 1),
    pista: arr(media(f.serie("TrackTempCrew"), da, fino, num(w.TrackSurfaceTempCrew)), 1),
    umidita: Math.round(umid * 100),
    ventoKmh: arr(media(f.serie("WindVel"), da, fino, num(w.TrackWindVel)) * 3.6, 1),
    ventoDa: Math.round(dir && fino > da ? gradi(Math.atan2(sx, cy)) : gradi(num(w.TrackWindDir))) % 360,
    cielo: CIELO[cielo] ?? String(w.TrackSkies ?? "Non indicato"),
    pioggia: Math.round(media(f.serie("Precipitation"), da, fino, 0) * 100),
    asfalto: ASFALTO[asf] ?? "Sconosciuto",
  };
}
const arr = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;

/* Divide la registrazione in giri. Un giro finisce quando l'auto passa sul
   traguardo (la percentuale di giro torna da ~100% a ~0%). */
/* Pista, auto e tipo di sessione dal testo della sessione (anche in diretta). */
export function metaSessione(info: Record<string, any>, numeroSessione?: number) {
  const w = info.WeekendInfo ?? {}, s = info.SessionInfo ?? {};
  const cerca = numeroSessione ?? s.CurrentSessionNum;
  const sess = (s.Sessions ?? []).find((x: any) => String(x.SessionNum) === String(cerca)) ?? (s.Sessions ?? [])[0] ?? {};
  const di = info.DriverInfo ?? {}, io = (di.Drivers ?? []).find((x: any) => String(x.CarIdx) === String(di.DriverCarIdx)) ?? {};
  return {
    pista: [w.TrackDisplayName, w.TrackConfigName].filter(Boolean).join(" · ") || "Pista sconosciuta",
    pistaId: Number.isFinite(num(w.TrackID)) ? num(w.TrackID) : null,
    lunghezzaM: Math.round(num(String(w.TrackLength ?? "").replace("km", "")) * 1000) || 0,
    auto: String(io.CarScreenName ?? "Auto sconosciuta"), autoId: Number.isFinite(num(io.CarID)) ? num(io.CarID) : null,
    tipo: String(sess.SessionType ?? w.EventType ?? ""),
    gommatura: gommatura(String(sess.SessionTrackRubberState ?? "")), gommaturaOriginale: String(sess.SessionTrackRubberState ?? ""),
    settori: settoriPista(info),
  };
}

/* Settori ufficiali della pista (SplitTimeInfo di iRacing): inizio di ogni
   settore in frazione di giro, in ordine, il primo sempre 0. Vuoto se mancano. */
export function settoriPista(info: Record<string, any>): number[] {
  const l = info.SplitTimeInfo?.Sectors;
  if (!Array.isArray(l)) return [];
  const p = [...new Set(l.map((x: any) => num(x?.SectorStartPct)).filter((x) => Number.isFinite(x) && x >= 0 && x < 1)
    .map((x) => Math.round(x * 1e6) / 1e6))].sort((a, b) => a - b);
  if (!p.length || p[0] !== 0) p.unshift(0);
  return p.length >= 2 ? p.slice(0, 50) : [];
}

export function dividiGiri(f: Ibt): Sessione {
  const meta = metaSessione(f.info), lunghezzaM = meta.lunghezzaM;

  const t = f.serie("SessionTime"), pct = f.serie("LapDistPct"), dist = f.serie("LapDist");
  if (!t || !pct || !dist) throw new Error("Nel file mancano i canali del tempo e della posizione in pista.");
  const inPista = f.serie("IsOnTrack"), box = f.serie("OnPitRoad"), sup = f.serie("PlayerTrackSurface"), inc = f.serie("PlayerCarMyIncidentCount");
  const n = f.righe;

  // tratti di guida: righe consecutive con l'auto in pista
  // (le prime righe dopo l'uscita dal garage possono avere l'auto "non nel mondo")
  const guida = (i: number) => (!inPista || !!inPista[i]) && (!sup || sup[i]! >= 0);
  const tratti: [number, number][] = [];
  for (let i = 0; i < n;) {
    while (i < n && !guida(i)) i++;
    const a = i; while (i < n && guida(i)) i++;
    if (i - a > f.frequenza) tratti.push([a, i - 1]);
  }

  const giri: Giro[] = [];
  for (const [a, b] of tratti) {
    // passaggi sul traguardo, con l'istante esatto ricavato per interpolazione
    const passaggi: { r: number; t: number }[] = [];
    for (let i = a + 1; i <= b; i++) if (pct[i - 1]! > .9 && pct[i]! < .1) {
      const p0 = pct[i - 1]!, p1 = pct[i]! + 1, q = (1 - p0) / (p1 - p0 || 1);
      passaggi.push({ r: i, t: t[i - 1]! + q * (t[i]! - t[i - 1]!) });
    }
    const tagli = [{ r: a, t: t[a]!, traguardo: false }, ...passaggi.map((p) => ({ ...p, traguardo: true })), { r: b + 1, t: t[b]!, traguardo: false }];
    for (let k = 0; k + 1 < tagli.length; k++) {
      const x = tagli[k]!, y = tagli[k + 1]!;
      if (y.r - x.r < f.frequenza) continue; // meno di un secondo: scarto
      const completo = x.traguardo && y.traguardo, fino = Math.min(y.r, n);
      let fuori = 0; if (sup) for (let i = x.r; i < fino; i++) if (sup[i] === SUPERFICIE_FUORI) fuori++;
      const incidenti = inc ? Math.max(0, inc[fino - 1]! - inc[x.r]!) : 0;
      const aiBox = (i: number) => !!box?.[i] || (!!sup && (sup[i] === 1 || sup[i] === 2));
      let partitoBox = false; if (!x.traguardo) for (let i = x.r; i < Math.min(fino, x.r + 5 * f.frequenza); i++) if (aiBox(i)) { partitoBox = true; break; }
      const finitoBox = !!box?.[fino - 1] && !y.traguardo;
      // non valido solo con un incidente, come fa iRacing in qualifica: le ruote
      // sull'erba sintetica in uscita di curva (per esempio alle Lesmo) non contano
      let tipo: TipoGiro = completo ? (incidenti > 0 ? "nonvalido" : "valido") : "incompleto";
      if (partitoBox && y.traguardo) tipo = "uscita";
      else if (x.traguardo && finitoBox) tipo = "rientro";
      else if (completo && box) { for (let i = x.r; i < fino; i++) if (box[i]) { tipo = "rientro"; break; } }
      giri.push({
        numero: giri.length + 1, tipo, tempo: completo ? arr(y.t - x.t, 3) : null,
        da: x.r, a: fino - 1, daM: Math.round(dist[x.r]!), aM: Math.round(dist[fino - 1]!),
        incidenti, fuoriPista: fuori, condizioni: condizioni(f, x.r, fino),
      });
    }
  }
  return { ...meta, inizio: f.inizio ? f.inizio.toISOString() : null, giri };
}

/* Un giro ricampionato ogni `passo` metri: è il formato che si salva e che
   la dashboard disegna. Pochi canali, valori arrotondati: un giro di 6 km
   pesa qualche centinaio di kB prima della compressione. */
export type Campioni = {
  passo: number; m: number[];              // metri dal traguardo
  t: number[];                             // secondi dall'inizio del giro
  v: number[]; gas: number[]; freno: number[]; marcia: number[]; rpm: number[]; sterzo: number[];
  lat: number[]; lon: number[]; rotta: number[];
  gLat: number[]; gLon: number[]; imbardata: number[];
  sosp: [number[], number[], number[], number[]]; // mm: ant. sx, ant. dx, post. sx, post. dx
  altezza?: [number[], number[], number[], number[]]; // altezza da terra in mm, stesso ordine (app 0.4.0)
  gomme?: Gomme;                                       // riassunto delle gomme nel giro (app 0.4.0)
  abs: number[]; fuori: number[];
  tc?: number[];                           // 1 dove il controllo di trazione probabilmente interviene (stima, app 0.5.0)
};

/* Gomme nel giro, ruota per ruota (ant. sx, ant. dx, post. sx, post. dx):
   temperatura della superficie interno/centro/esterno a fine giro e la
   massima nel giro (°C), pressione a fine giro e massima (kPa). Nel file
   .ibt iRacing le scrive in continuo; nella diretta non ci sono. */
export type Gomme = { ruote: { t: [number, number, number]; tMax: [number, number, number]; p: number; pMax: number }[] };
const RUOTE = ["LF", "RF", "LR", "RR"] as const;

export function campiona(f: Ibt, g: Giro, passo = 2): Campioni {
  const dist = f.serie("LapDist")!, t = f.serie("SessionTime")!;
  const c = (n: string) => f.serie(n);
  const S = { v: c("Speed"), gas: c("Throttle"), freno: c("Brake"), marcia: c("Gear"), rpm: c("RPM"), sterzo: c("SteeringWheelAngle"),
    lat: c("Lat"), lon: c("Lon"), rotta: c("YawNorth"), gLat: c("LatAccel"), gLon: c("LongAccel"), imb: c("YawRate"),
    s0: c("LFshockDefl"), s1: c("RFshockDefl"), s2: c("LRshockDefl"), s3: c("RRshockDefl"), abs: c("BrakeABSactive"), sup: c("PlayerTrackSurface"),
    h: RUOTE.map((r) => c(`${r}rideHeight`)), ruote: RUOTE.map((r) => c(`${r}speed`)) };
  // distanza progressiva nel giro: LapDist riparte da 0 al traguardo e può oscillare di poco
  const righe: number[] = [], metri: number[] = [];
  let ult = -Infinity;
  // un giro che parte dal traguardo comincia dalla riga prima del passaggio, a metri negativi
  const pct = f.serie("LapDistPct");
  if (g.tipo !== "uscita" && g.da > 0 && pct && pct[g.da - 1]! > .9 && pct[g.da - 1]! < 1) {
    const lung = dist[g.da - 1]! / pct[g.da - 1]!;
    righe.push(g.da - 1); metri.push(dist[g.da]! - (pct[g.da]! + 1 - pct[g.da - 1]!) * lung); ult = metri[0]!;
  }
  for (let i = g.da; i <= g.a; i++) {
    let d = dist[i]!; if (g.tipo !== "uscita" && i - g.da < 30 && d > 1000) continue; // a cavallo del traguardo
    if (d > ult) { righe.push(i); metri.push(d); ult = d; }
  }
  const o: Campioni = { passo, m: [], t: [], v: [], gas: [], freno: [], marcia: [], rpm: [], sterzo: [], lat: [], lon: [], rotta: [],
    gLat: [], gLon: [], imbardata: [], sosp: [[], [], [], []], abs: [], fuori: [] };
  if (righe.length < 2) return o;
  const conAltezza = S.h.every(Boolean);
  if (conAltezza) o.altezza = [[], [], [], []];
  // TC: iRacing non registra quando interviene, solo il livello impostato.
  // Si stima dallo slittamento: col gas aperto, ruote posteriori più veloci
  // delle anteriori di oltre il 4% (sopra 30 km/h).
  const conRuote = S.ruote.every(Boolean);
  if (conRuote) o.tc = [];
  const gm = gommeNelGiro(f, g);
  if (gm) o.gomme = gm;
  let t0 = t[g.da]!;
  if (metri[0]! < 0) { const q = -metri[0]! / (metri[1]! - metri[0]!); t0 = t[righe[0]!]! + q * (t[righe[1]!]! - t[righe[0]!]!); }
  let j = 0;
  const inizio = Math.max(0, Math.ceil(metri[0]! / passo) * passo);
  for (let m = inizio; m <= metri[metri.length - 1]!; m += passo) {
    while (j + 2 < metri.length && metri[j + 1]! < m) j++;
    const m0 = metri[j]!, m1 = metri[j + 1]!, q = m1 > m0 ? Math.min(1, Math.max(0, (m - m0) / (m1 - m0))) : 0;
    const r0 = righe[j]!, r1 = righe[j + 1]!;
    const li = (a: Float64Array | null) => a ? a[r0]! + (a[r1]! - a[r0]!) * q : 0;
    const vi = (a: Float64Array | null) => a ? a[q < .5 ? r0 : r1]! : 0; // valori interi: il più vicino
    const ang = (a: Float64Array | null) => { if (!a) return 0; let d = a[r1]! - a[r0]!; d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a[r0]! + d * q; };
    o.m.push(m); o.t.push(arr(li(t) - t0, 3));
    o.v.push(arr(li(S.v) * 3.6, 1)); o.gas.push(arr(li(S.gas) * 100, 1)); o.freno.push(arr(li(S.freno) * 100, 1));
    o.marcia.push(vi(S.marcia)); o.rpm.push(Math.round(li(S.rpm))); o.sterzo.push(arr(li(S.sterzo) * 180 / Math.PI, 1));
    o.lat.push(arr(li(S.lat), 7)); o.lon.push(arr(li(S.lon), 7)); o.rotta.push(arr(gradi(ang(S.rotta)), 1));
    o.gLat.push(arr(li(S.gLat) / 9.81, 2)); o.gLon.push(arr(li(S.gLon) / 9.81, 2)); o.imbardata.push(arr(li(S.imb) * 180 / Math.PI, 1));
    [S.s0, S.s1, S.s2, S.s3].forEach((s, k) => o.sosp[k as 0]!.push(arr(li(s) * 1000, 1)));
    if (o.altezza) S.h.forEach((s, k) => o.altezza![k as 0]!.push(arr(li(s) * 1000, 1)));
    o.abs.push(vi(S.abs) ? 1 : 0); o.fuori.push(vi(S.sup) === SUPERFICIE_FUORI ? 1 : 0);
    if (o.tc) {
      const r = (k: number) => li(S.ruote[k]!), ant = (r(0) + r(1)) / 2, post = (r(2) + r(3)) / 2;
      o.tc.push(li(S.gas) > .3 && ant > 8 && post / ant - 1 > .04 ? 1 : 0);
    }
  }
  return o;
}

/* Gomme: valori a fine giro e massimi nel giro. null se il file non le ha. */
export function gommeNelGiro(f: Ibt, g: Giro): Gomme | null {
  const ruote: Gomme["ruote"] = [];
  for (const r of RUOTE) {
    const tl = f.serie(`${r}tempL`), tm = f.serie(`${r}tempM`), tr = f.serie(`${r}tempR`), p = f.serie(`${r}pressure`);
    if (!tl || !tm || !tr || !p) return null;
    const tMax: [number, number, number] = [-Infinity, -Infinity, -Infinity]; let pMax = -Infinity;
    for (let i = g.da; i <= g.a; i++) {
      tMax[0] = Math.max(tMax[0], tl[i]!); tMax[1] = Math.max(tMax[1], tm[i]!); tMax[2] = Math.max(tMax[2], tr[i]!); pMax = Math.max(pMax, p[i]!);
    }
    const u = g.a;
    ruote.push({ t: [arr(tl[u]!, 1), arr(tm[u]!, 1), arr(tr[u]!, 1)], tMax: [arr(tMax[0], 1), arr(tMax[1], 1), arr(tMax[2], 1)], p: arr(p[u]!, 1), pMax: arr(pMax, 1) });
  }
  return ruote.every((x) => [...x.t, ...x.tMax, x.p, x.pMax].every(Number.isFinite)) ? { ruote } : null;
}

/* Vento nel tratto: positivo = contro, negativo = a favore (km/h). */
export function ventoContro(rottaGradi: number, c: Condizioni): number {
  return c.ventoKmh * Math.cos((c.ventoDa - rottaGradi) * Math.PI / 180);
}

/* Curve: dove la velocità scende di almeno 10 km/h rispetto al massimo
   precedente. Le zone vanno da un massimo di velocità al successivo. */
export type Curva = { numero: number; minimo: number; da: number; a: number }; // indici dei campioni
export function trovaCurve(r: Campioni, calo = 10, distanzaMin = 150): Curva[] {
  const v = r.v, n = v.length, minimi: number[] = [];
  const fin = Math.max(1, Math.round(distanzaMin / r.passo));
  for (let i = 1; i < n - 1; i++) {
    let minimo = true;
    for (let k = Math.max(0, i - fin); k <= Math.min(n - 1, i + fin); k++) if (v[k]! < v[i]! || (v[k] === v[i] && k < i)) { minimo = false; break; }
    if (!minimo) continue;
    let mxP = 0; for (let k = Math.max(0, i - 4 * fin); k < i; k++) mxP = Math.max(mxP, v[k]!);
    let mxD = 0; for (let k = i + 1; k <= Math.min(n - 1, i + 4 * fin); k++) mxD = Math.max(mxD, v[k]!);
    if (mxP - v[i]! >= calo && mxD - v[i]! >= calo / 2) minimi.push(i);
  }
  const curve: Curva[] = [];
  minimi.forEach((m, k) => {
    const prec = minimi[k - 1], succ = minimi[k + 1];
    const massimo = (a: number, b: number) => { let x = a; for (let i = a; i <= b; i++) if (v[i]! > v[x]!) x = i; return x; };
    curve.push({ numero: k + 1, minimo: m, da: prec === undefined ? 0 : massimo(prec, m), a: succ === undefined ? n - 1 : massimo(m, succ) });
  });
  return curve;
}

export type Punti = {
  frenata?: number; picco?: number; piccoVal?: number; attacco?: number; ingresso?: number; alzata?: boolean;
  minima: number; riapertura?: number; uscita?: number;
};
const primo = (a: number[], da: number, fino: number, f: (x: number, i: number) => boolean) => {
  for (let i = Math.max(0, da); i <= Math.min(a.length - 1, fino); i++) if (f(a[i]!, i)) return i; return -1;
};
/* I punti di una curva su un giro (indici nei campioni del giro). La zona
   viene dal riferimento, quindi i due giri si confrontano sugli stessi metri. */
export function punti(g: Campioni, c: Curva): Punti {
  const { da, a } = c, ia = c.minimo;
  let m = da; for (let i = da; i <= a; i++) if (g.v[i]! < g.v[m]!) m = i;
  const o: Punti = { minima: m };
  const f = primo(g.freno, da, ia, (x, i) => x > SOGLIA_FRENO && (i === 0 || g.freno[i - 1]! <= SOGLIA_FRENO));
  if (f >= 0) {
    let e = f; while (e < a && g.freno[e]! >= SOGLIA_FRENO) e++;
    let mx = 0; for (let i = f; i < e; i++) mx = Math.max(mx, g.freno[i]!);
    const p = primo(g.freno, f, e, (x) => x >= PICCO * mx);
    Object.assign(o, { frenata: f, picco: p, piccoVal: mx, attacco: arr(g.t[p]! - g.t[f]!, 2), ingresso: e });
  } else {
    const l = primo(g.gas, da, ia, (x) => x < ALZATA); if (l >= 0) { o.ingresso = l; o.alzata = true; }
  }
  const da0 = o.ingresso ?? m;
  const u = primo(g.gas, da0, a, (x) => x >= GAS_PIENO);
  if (u >= 0) {
    o.uscita = u;
    let rp = u; while (rp > da0 && g.gas[rp - 1]! > SOGLIA_GAS) rp--;
    o.riapertura = rp;
  } else {
    const rp = primo(g.gas, da0, a, (x) => x > SOGLIA_GAS); if (rp >= 0) o.riapertura = rp;
  }
  return o;
}
