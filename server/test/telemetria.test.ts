/* Lettore .ibt e analisi dei giri. Il file di prova si costruisce qui,
   byte per byte, nello stesso formato di iRacing: così il test non dipende
   da file con dati personali di un pilota. */
import { describe, expect, it } from "vitest";
import { FileNonValido, leggiIbt, leggiYaml } from "../src/telemetria/ibt.js";
import { campiona, dividiGiri, gommatura, punti, trovaCurve, ventoContro } from "../src/telemetria/analisi.js";

type Ch = { nome: string; tipo: 1 | 2 | 4 | 5; f: (r: number) => number };
function creaIbt(righe: number, canali: Ch[], yaml: string, dichiarate = righe): Uint8Array {
  const dim = { 1: 1, 2: 4, 4: 4, 5: 8 } as const;
  let pos = 0; const posC = canali.map((c) => { const p = pos; pos += dim[c.tipo]; return p; });
  const lungRiga = pos, info = new TextEncoder().encode(yaml);
  const posCanali = 144, posInfo = posCanali + canali.length * 144, posDati = posInfo + info.length + 1;
  const b = new Uint8Array(posDati + righe * lungRiga), v = new DataView(b.buffer);
  [2, 0, 60, 1, info.length, posInfo, canali.length, posCanali, 1, lungRiga].forEach((x, k) => v.setInt32(k * 4, x, true));
  v.setInt32(52, posDati, true);
  v.setBigInt64(112, BigInt(Date.UTC(2026, 1, 11, 19, 39, 49) / 1000), true);
  v.setInt32(140, dichiarate, true);
  canali.forEach((c, k) => {
    const o = posCanali + k * 144; v.setInt32(o, c.tipo, true); v.setInt32(o + 4, posC[k]!, true); v.setInt32(o + 8, 1, true);
    b.set(new TextEncoder().encode(c.nome), o + 16);
  });
  b.set(info, posInfo);
  for (let r = 0; r < righe; r++) canali.forEach((c, k) => {
    const o = posDati + r * lungRiga + posC[k]!, x = c.f(r);
    if (c.tipo === 1) v.setUint8(o, x); else if (c.tipo === 2) v.setInt32(o, x, true);
    else if (c.tipo === 4) v.setFloat32(o, x, true); else v.setFloat64(o, x, true);
  });
  return b;
}

const YAML = `---
WeekendInfo:
 TrackName: prova
 TrackID: 219
 TrackLength: 3.0000 km
 TrackDisplayName: Pista di prova
 TrackConfigName:
 TrackAirTemp: 20.00 C
 TimeOfDay: 12:00 pm
SessionInfo:
 CurrentSessionNum: 0
 Sessions:
 - SessionNum: 0
   SessionType: Offline Testing
   SessionTrackRubberState: moderate usage
   ResultsFastestLap:
   - CarIdx: 255
     FastestTime: -1.0000
DriverInfo:
 DriverCarIdx: 0
 Drivers:
 - CarIdx: 0
   UserName: Pilota Prova
   CarScreenName: "Auto GT3"
   CarID: 132
...
`;

/* Pista di 3 km percorsa così: 2 s fermo ai box, poi giro di uscita da
   300 m, poi giri completi. Una curva a 1500 m con frenata. Il giro 3 ha
   un'uscita di pista. Il vento arriva da est (90°). */
const L = 3000, HZ = 60;
function simula() {
  const st: { d: number; v: number; giro: number; box: boolean; fr: number; gas: number }[] = [];
  let d = 300, giro = 0, t = 0;
  for (let r = 0; r < 120; r++) st.push({ d, v: 0, giro, box: true, fr: 1, gas: 0 });
  let coda = 30; // dopo l'ultimo passaggio, ancora mezzo secondo di registrazione
  while (giro < 4 || coda-- > 0) {
    // profilo: 60 m/s, frenata da 1350 a 1480 fino a 25 m/s, poi riaccelera
    const x = d;
    let v = 60, fr = 0, gas = 1;
    if (x > 1350 && x < 1480) { v = 60 - (x - 1350) / 130 * 35; fr = .9; gas = 0; }
    else if (x >= 1480 && x < 1520) { v = 25; fr = 0; gas = .02; }
    else if (x >= 1520 && x < 1700) { v = 25 + (x - 1520) / 180 * 35; gas = x < 1560 ? .6 : 1; }
    if (giro === 0 && d < 400) v = Math.min(v, 20);
    st.push({ d, v, giro, box: giro === 0 && d < 330, fr, gas });
    d += v / HZ; t++;
    if (d >= L) { d -= L; giro++; }
  }
  return st;
}

function file(st = simula()) {
  const n = st.length;
  const ch: Ch[] = [
    { nome: "SessionTime", tipo: 5, f: (r) => 100 + r / HZ },
    { nome: "IsOnTrack", tipo: 1, f: () => 1 },
    { nome: "OnPitRoad", tipo: 1, f: (r) => +st[r]!.box },
    { nome: "PlayerTrackSurface", tipo: 2, f: (r) => st[r]!.box ? 1 : st[r]!.giro === 3 && st[r]!.d > 1490 && st[r]!.d < 1500 ? 0 : 3 },
    { nome: "PlayerCarMyIncidentCount", tipo: 2, f: () => 0 },
    { nome: "LapDist", tipo: 4, f: (r) => st[r]!.d },
    { nome: "LapDistPct", tipo: 4, f: (r) => st[r]!.d / L },
    { nome: "Speed", tipo: 4, f: (r) => st[r]!.v },
    { nome: "Throttle", tipo: 4, f: (r) => st[r]!.gas },
    { nome: "Brake", tipo: 4, f: (r) => st[r]!.fr },
    { nome: "Gear", tipo: 2, f: (r) => Math.max(1, Math.min(6, Math.round(st[r]!.v / 11))) },
    { nome: "YawNorth", tipo: 4, f: () => Math.PI / 2 }, // si va verso est
    { nome: "AirTemp", tipo: 4, f: (r) => 20 + r / n },
    { nome: "TrackTempCrew", tipo: 4, f: (r) => 30 + 4 * r / n },
    { nome: "RelativeHumidity", tipo: 4, f: () => .55 },
    { nome: "WindVel", tipo: 4, f: () => 10 / 3.6 },
    { nome: "WindDir", tipo: 4, f: () => Math.PI / 2 },
    { nome: "Skies", tipo: 2, f: () => 1 },
    { nome: "TrackWetness", tipo: 2, f: () => 1 },
    { nome: "Precipitation", tipo: 4, f: () => 0 },
  ];
  return creaIbt(n, ch, YAML);
}

describe("lettore .ibt", () => {
  it("legge intestazione, canali e informazioni della sessione", () => {
    const f = leggiIbt(file());
    expect(f.frequenza).toBe(60);
    expect(f.canali.has("Speed")).toBe(true);
    expect(f.inizio?.toISOString()).toBe("2026-02-11T19:39:49.000Z");
    expect(f.info.WeekendInfo.TrackDisplayName).toBe("Pista di prova");
    expect(f.info.WeekendInfo.TimeOfDay).toBe("12:00 pm");
    expect(f.info.SessionInfo.Sessions[0].SessionTrackRubberState).toBe("moderate usage");
    expect(f.info.SessionInfo.Sessions[0].ResultsFastestLap[0].FastestTime).toBe("-1.0000");
    expect(f.info.DriverInfo.Drivers[0].CarScreenName).toBe("Auto GT3");
    expect(f.serie("NonEsiste")).toBeNull();
  });

  it("rifiuta i file che non sono telemetrie, senza andare in errore", () => {
    expect(() => leggiIbt(new Uint8Array(10))).toThrow(FileNonValido);
    expect(() => leggiIbt(new Uint8Array(4000))).toThrow(FileNonValido);
    const rotto = file().slice(0, 600); // tagliato a metà dei canali
    expect(() => leggiIbt(rotto)).toThrow(FileNonValido);
  });

  it("se il file non è stato chiuso bene conta le righe dalla lunghezza", () => {
    const b = file(), f = leggiIbt(b.slice(0, b.length - 1000));
    expect(f.righe).toBeLessThan(leggiIbt(b).righe);
    expect(Number.isFinite(f.serie("Speed")![f.righe - 1]!)).toBe(true);
  });

  it("YAML: elenchi annidati e valori con i due punti", () => {
    const y = leggiYaml("A:\n B: 1\n L:\n - X: 2\n   Y: a: b\n - X: 3\nC: \"t\"\n");
    expect(y).toEqual({ A: { B: "1", L: [{ X: "2", Y: "a: b" }, { X: "3" }] }, C: "t" });
  });
});

describe("sessione e giri", () => {
  const f = leggiIbt(file()), s = dividiGiri(f);

  it("riconosce pista, auto e gommatura", () => {
    expect(s).toMatchObject({ pista: "Pista di prova", pistaId: 219, lunghezzaM: 3000, auto: "Auto GT3", autoId: 132, tipo: "Offline Testing", gommatura: "Media" });
    expect(gommatura("maximum usage")).toBe("Alta");
    expect(gommatura("carry over")).toBe("Come la sessione prima");
  });

  it("divide giro di uscita, giri validi e giro con uscita di pista", () => {
    expect(s.giri.map((g) => g.tipo)).toEqual(["uscita", "valido", "valido", "nonvalido"]);
    const t = s.giri[1]!.tempo!;
    expect(t).toBeGreaterThan(53.3); expect(t).toBeLessThan(53.7); // 50 s a 60 m/s più circa 3,5 s persi in curva
    expect(s.giri[2]!.tempo).toBeCloseTo(t, 1);
    expect(s.giri[3]!.fuoriPista).toBeGreaterThan(0);
    expect(s.giri[0]!.daM).toBe(300);
  });

  it("condizioni per ogni giro: la pista si scalda, vento da est", () => {
    const [a, b] = [s.giri[1]!.condizioni, s.giri[3]!.condizioni];
    expect(b.pista).toBeGreaterThan(a.pista);
    expect(a).toMatchObject({ umidita: 55, ventoKmh: 10, ventoDa: 90, cielo: "Poco nuvoloso", pioggia: 0, asfalto: "Asciutto" });
    // andando verso est con vento da est: tutto contro
    expect(ventoContro(90, a)).toBeCloseTo(10, 5);
    expect(ventoContro(270, a)).toBeCloseTo(-10, 5);
  });

  it("ricampiona ogni 2 metri e trova la curva con i suoi punti", () => {
    const c = campiona(f, s.giri[1]!);
    expect(c.m[0]).toBe(0); expect(c.m[1]).toBe(2);
    expect(c.m.at(-1)).toBeGreaterThan(2990);
    expect(c.t[0]).toBeLessThan(.05);
    const curve = trovaCurve(c);
    expect(curve).toHaveLength(1);
    const p = punti(c, curve[0]!), m = (i?: number) => c.m[i!]!;
    expect(m(p.frenata)).toBeGreaterThanOrEqual(1350); expect(m(p.frenata)).toBeLessThanOrEqual(1354);
    expect(p.piccoVal).toBeCloseTo(90, 0);
    expect(m(p.ingresso)).toBeGreaterThanOrEqual(1478); expect(m(p.ingresso)).toBeLessThanOrEqual(1482);
    expect(c.v[p.minima]).toBeCloseTo(90, 0);
    expect(m(p.uscita)).toBeGreaterThanOrEqual(1558); expect(m(p.uscita)).toBeLessThanOrEqual(1562);
  });
});
