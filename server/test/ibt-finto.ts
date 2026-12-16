/* File .ibt costruito byte per byte nello stesso formato di iRacing: i test
   (server e app) non dipendono da file con dati personali di un pilota. */
type Ch = { nome: string; tipo: 1 | 2 | 4 | 5; f: (r: number) => number };
export function creaIbt(righe: number, canali: Ch[], yaml: string, dichiarate = righe): Uint8Array {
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
SplitTimeInfo:
 Sectors:
 - SectorNum: 0
   SectorStartPct: 0.000000
 - SectorNum: 1
   SectorStartPct: 0.400000
 - SectorNum: 2
   SectorStartPct: 0.750000
...
`;

/* Pista di 3 km percorsa così: 2 s fermo ai box, poi giro di uscita da
   300 m, poi giri completi. Una curva a 1500 m con frenata. Il giro 3 ha
   un'uscita di pista. Il vento arriva da est (90°). */
const L = 3000, HZ = 60;
export function simula() {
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

export function file(st = simula()) {
  const n = st.length;
  const ch: Ch[] = [
    { nome: "SessionTime", tipo: 5, f: (r) => 100 + r / HZ },
    { nome: "IsOnTrack", tipo: 1, f: () => 1 },
    { nome: "OnPitRoad", tipo: 1, f: (r) => +st[r]!.box },
    // giro 2: ruote sul cordolo esterno senza incidente (resta valido); giro 3: fuori pista con 1x
    { nome: "PlayerTrackSurface", tipo: 2, f: (r) => st[r]!.box ? 1 : (st[r]!.giro === 3 || st[r]!.giro === 2) && st[r]!.d > 1490 && st[r]!.d < 1500 ? 0 : 3 },
    { nome: "PlayerCarMyIncidentCount", tipo: 2, f: (r) => st[r]!.giro > 3 || (st[r]!.giro === 3 && st[r]!.d >= 1500) ? 1 : 0 },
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
    // gomme che si scaldano nel tempo (l'esterno più dell'interno) e altezza da terra fissa a 50 mm
    ...["LF", "RF", "LR", "RR"].flatMap((w): Ch[] => [
      { nome: `${w}tempL`, tipo: 4, f: (r: number) => 30 + 50 * r / n },
      { nome: `${w}tempM`, tipo: 4, f: (r: number) => 31 + 50 * r / n },
      { nome: `${w}tempR`, tipo: 4, f: (r: number) => 32 + 50 * r / n },
      { nome: `${w}pressure`, tipo: 4, f: (r: number) => 160 + 20 * r / n },
      { nome: `${w}rideHeight`, tipo: 4, f: () => .05 },
      // in uscita di curva (1520-1560 m, gas al 60%) le posteriori slittano del 10%: lì interviene il TC
      { nome: `${w}speed`, tipo: 4, f: (r: number) => st[r]!.v * (w[1] === "R" && st[r]!.d >= 1520 && st[r]!.d < 1560 ? 1.1 : 1) },
    ]),
  ];
  return creaIbt(n, ch, YAML);
}

