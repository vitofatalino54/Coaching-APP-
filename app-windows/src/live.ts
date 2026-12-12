/* Telemetria in diretta: mentre si guida, l'app legge la memoria condivisa
   di iRacing (lo stesso formato dei file .ibt, descritto nell'SDK ufficiale)
   20 volte al secondo e ogni secondo manda al server un pacchetto con gli
   ultimi campioni. Il server li divide in giri e il sito li disegna.

   La diretta è "di passaggio": se un invio non riesce, quei dati si perdono
   e basta. I giri completi arrivano comunque a fine sessione dal file .ibt.
   Qui niente Windows: la memoria arriva da una "sorgente", che nei test è
   un file .ibt finto. */
import { leggiYaml, type Canale, type Ibt } from "../../server/src/telemetria/ibt.js";
import { condizioni, metaSessione } from "../../server/src/telemetria/analisi.js";
import type { InfoDiretta, Pacchetto } from "../../server/src/telemetria/diretta.js";

export type Sorgente = {
  /* copia di `lung` byte dalla posizione `pos`; null se non si può leggere */
  leggi(pos: number, lung: number): Uint8Array | null;
  chiudi(): void;
};

const TIPI = { 0: 1, 1: 1, 2: 4, 3: 4, 4: 4, 5: 8 } as const;
const STATO_CONNESSO = 1;     // irsdk_stConnected

type Testata = { stato: number; aggInfo: number; lungInfo: number; posInfo: number; numCanali: number; posCanali: number; numBuf: number; lungRiga: number; buf: { tick: number; pos: number }[] };

function testata(b: Uint8Array): Testata {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), i = (o: number) => v.getInt32(o, true);
  const numBuf = Math.max(0, Math.min(4, i(32)));
  return {
    stato: i(4), aggInfo: i(12), lungInfo: i(16), posInfo: i(20), numCanali: i(24), posCanali: i(28), numBuf, lungRiga: i(36),
    buf: Array.from({ length: numBuf }, (_, k) => ({ tick: i(48 + k * 16), pos: i(52 + k * 16) })),
  };
}

const testo = (b: Uint8Array, o: number, n: number) => {
  let f = o; while (f < o + n && b[f] !== 0) f++;
  return new TextDecoder("latin1").decode(b.subarray(o, f));
};

/* Legge una riga alla volta dalla memoria di iRacing. */
export class LettoreLive {
  private canali = new Map<string, Canale>();
  private chiaveCanali = "";
  private aggInfo = -1;
  private yaml: Record<string, any> = {};
  private ultimoTick = -1;

  constructor(private s: Sorgente) {}

  /* null se iRacing non è in una sessione o la riga è la stessa di prima */
  riga(): { valore: (nome: string) => number; nuovaInfo: boolean; ibt: () => Ibt } | null {
    const t0 = this.s.leggi(0, 112); if (!t0) return null;
    const h = testata(t0);
    if (!(h.stato & STATO_CONNESSO) || h.lungRiga <= 0 || h.lungRiga > 1 << 20 || !h.buf.length) return null;
    const chiave = `${h.numCanali}:${h.posCanali}:${h.lungRiga}`;
    if (chiave !== this.chiaveCanali) {
      if (h.numCanali < 1 || h.numCanali > 2000) return null;
      const b = this.s.leggi(h.posCanali, h.numCanali * 144); if (!b) return null;
      const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
      this.canali.clear();
      for (let k = 0; k < h.numCanali; k++) {
        const o = k * 144, tipo = dv.getInt32(o, true) as keyof typeof TIPI, posizione = dv.getInt32(o + 4, true), quanti = dv.getInt32(o + 8, true);
        if (!(tipo in TIPI) || quanti < 1 || posizione < 0 || posizione + TIPI[tipo] * quanti > h.lungRiga) continue;
        const nome = testo(b, o + 16, 32);
        if (nome) this.canali.set(nome, { nome, tipo, posizione, quanti, descrizione: "", unita: testo(b, o + 112, 32) });
      }
      this.chiaveCanali = chiave;
    }
    let nuovaInfo = false;
    if (h.aggInfo !== this.aggInfo && h.lungInfo > 0 && h.lungInfo < 4 << 20) {
      const b = this.s.leggi(h.posInfo, h.lungInfo);
      if (b) { this.yaml = leggiYaml(testo(b, 0, h.lungInfo)); this.aggInfo = h.aggInfo; nuovaInfo = true; }
    }
    // il buffer più recente; se iRacing lo riscrive mentre lo copiamo, si riprova
    for (let tentativo = 0; tentativo < 2; tentativo++) {
      const ultimo = h.buf.reduce((a, b) => (b.tick > a.tick ? b : a));
      if (ultimo.tick === this.ultimoTick) return null;
      const r = this.s.leggi(ultimo.pos, h.lungRiga); if (!r) return null;
      const t1 = this.s.leggi(0, 112); if (!t1) return null;
      const h1 = testata(t1);
      const ancora = h1.buf.find((x) => x.pos === ultimo.pos);
      if (ancora && ancora.tick !== ultimo.tick) { h.buf = h1.buf; continue; }
      this.ultimoTick = ultimo.tick;
      const dv = new DataView(r.buffer, r.byteOffset, r.byteLength);
      const valore = (nome: string) => {
        const c = this.canali.get(nome); if (!c) return NaN;
        const o = c.posizione;
        return c.tipo === 0 || c.tipo === 1 ? dv.getUint8(o) : c.tipo === 2 ? dv.getInt32(o, true) : c.tipo === 3 ? dv.getUint32(o, true)
          : c.tipo === 4 ? dv.getFloat32(o, true) : dv.getFloat64(o, true);
      };
      const yaml = this.yaml, canali = this.canali;
      // la riga vista come un file .ibt di una riga: così si riusa l'analisi dei file
      const ibt = (): Ibt => ({ frequenza: 60, righe: 1, inizio: null, canali, info: yaml, serie: (n) => canali.has(n) ? Float64Array.of(valore(n)) : null });
      return { valore, nuovaInfo, ibt };
    }
    return null;
  }

  info(numeroSessione: number, r: { ibt: () => Ibt }): InfoDiretta | null {
    if (!this.yaml.WeekendInfo) return null;
    const m = metaSessione(this.yaml, Number.isFinite(numeroSessione) ? numeroSessione : undefined);
    const c = condizioni(r.ibt(), 0, 1);
    return {
      pista: m.pista.slice(0, 120), pistaId: m.pistaId, auto: m.auto.slice(0, 120), autoId: m.autoId,
      lunghezzaM: Math.min(50000, m.lunghezzaM), tipo: m.tipo.slice(0, 60), settori: m.settori,
      condizioni: { aria: c.aria, pista: c.pista, umidita: c.umidita, ventoKmh: c.ventoKmh, ventoDa: c.ventoDa, cielo: c.cielo.slice(0, 40), asfalto: c.asfalto.slice(0, 40) },
    };
  }
}

const r1 = (x: number, d = 1) => Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : 0;
const vuoto = (): Pacchetto => ({ t: [], d: [], p: [], v: [], gas: [], freno: [], marcia: [], sterzo: [], lat: [], lon: [], ok: [], box: [], inc: [], ll: [] });

export type AmbienteLive = {
  apri: () => Sorgente | null;                       // memoria di iRacing, se è aperto
  invia: (p: { info?: InfoDiretta | null; c: Pacchetto }) => Promise<unknown>;
  collegata: () => boolean;
  adesso?: () => number;
  log?: (s: string) => void;
  cambiato?: () => void;
};

export const OGNI_LETTURA_MS = 50;      // 20 campioni al secondo
export const OGNI_INVIO_MS = 1000;
const INFO_OGNI_MS = 10_000;            // le condizioni cambiano piano; il server le riceve comunque ogni 10 s
const MAX_ARRETRATI = 600;              // 30 s: oltre si butta il più vecchio
const DOPO_BOX_MS = 5000;               // si manda ancora qualche secondo dopo essere tornati ai box

/* Il ciclo della diretta: `passo()` ogni 50 ms, `invia()` ogni secondo. */
export function creaLive(a: AmbienteLive) {
  const adesso = a.adesso ?? Date.now;
  let sorgente: Sorgente | null = null, lettore: LettoreLive | null = null;
  let prossimoTentativo = 0, k = vuoto(), inVolo = false, pausaFino = 0;
  let info: InfoDiretta | null = null, infoInviataIl = 0, infoCambiata = false;
  let ultimoInPista = 0, inviatoIl = 0, attiva = false;

  function chiudi() { try { sorgente?.chiudi(); } catch { /* già chiusa */ } sorgente = null; lettore = null; }

  function passo() {
    const ora = adesso();
    if (!a.collegata()) { if (sorgente) chiudi(); return; }
    if (!sorgente) {
      if (ora < prossimoTentativo) return;
      prossimoTentativo = ora + 2000;
      sorgente = a.apri(); if (!sorgente) return;
      lettore = new LettoreLive(sorgente);
    }
    let r;
    try { r = lettore!.riga(); } catch (e) { a.log?.(`diretta: ${(e as Error).message}`); chiudi(); return; }
    if (!r) return;
    const v = r.valore;
    const sup = v("PlayerTrackSurface"), ok = v("IsOnTrack") === 1 && sup >= 0;
    if (ok) ultimoInPista = ora;
    if (r.nuovaInfo || !info || ora - infoInviataIl > INFO_OGNI_MS) {
      const nuova = lettore!.info(v("SessionNum"), r);
      if (nuova && JSON.stringify(nuova) !== JSON.stringify(info)) { info = nuova; infoCambiata = true; }
    }
    // in garage o al menu non si manda niente
    if (!ok && ora - ultimoInPista > DOPO_BOX_MS) return;
    const box = v("OnPitRoad") === 1 || sup === 1 || sup === 2;
    k.t.push(r1(v("SessionTime"), 3)); k.d.push(r1(v("LapDist"), 1)); k.p.push(r1(v("LapDistPct"), 5));
    k.v.push(r1(v("Speed") * 3.6)); k.gas.push(r1(v("Throttle") * 100)); k.freno.push(r1(v("Brake") * 100));
    k.marcia.push(r1(v("Gear"), 0)); k.sterzo.push(r1(v("SteeringWheelAngle") * 180 / Math.PI));
    k.lat.push(r1(v("Lat"), 6)); k.lon.push(r1(v("Lon"), 6));
    k.ok.push(ok ? 1 : 0); k.box.push(box ? 1 : 0); k.inc.push(r1(v("PlayerCarMyIncidentCount"), 0)); k.ll.push(r1(v("LapLastLapTime"), 3));
    if (k.t.length > MAX_ARRETRATI) for (const c of Object.keys(k) as (keyof Pacchetto)[]) k[c].shift();
  }

  async function invia() {
    const ora = adesso();
    const prima = attiva;
    attiva = ora - inviatoIl < 5000;
    if (attiva !== prima) a.cambiato?.();
    if (inVolo || ora < pausaFino || !k.t.length || !a.collegata()) return;
    const pacchetto = k; k = vuoto();
    const conInfo = infoCambiata || ora - infoInviataIl > INFO_OGNI_MS;
    inVolo = true;
    try {
      await a.invia({ info: conInfo ? info : undefined, c: pacchetto });
      if (conInfo && info) { infoInviataIl = ora; infoCambiata = false; }
      inviatoIl = adesso();
      if (!attiva) { attiva = true; a.cambiato?.(); }
    } catch (e) {
      // la diretta non insiste: si riprova tra 5 secondi con i dati nuovi
      pausaFino = adesso() + 5000;
      a.log?.(`diretta: ${(e as Error).message}`);
    } finally { inVolo = false; }
  }

  return { passo, invia, chiudi, attiva: () => attiva };
}
