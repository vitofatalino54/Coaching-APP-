/* Lettore .ibt e analisi dei giri. Il file di prova si costruisce qui,
   byte per byte, nello stesso formato di iRacing: così il test non dipende
   da file con dati personali di un pilota. */
import { describe, expect, it } from "vitest";
import { FileNonValido, leggiIbt, leggiYaml } from "../src/telemetria/ibt.js";
import { campiona, dividiGiri, gommatura, punti, trovaCurve, ventoContro } from "../src/telemetria/analisi.js";
import { file } from "./ibt-finto.js";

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
    expect(s).toMatchObject({ pista: "Pista di prova", pistaId: 219, lunghezzaM: 3000, auto: "Auto GT3", autoId: 132, tipo: "Offline Testing", gommatura: "Media",
      settori: [0, .4, .75] });
    expect(gommatura("maximum usage")).toBe("Massima");
    expect(gommatura("high usage")).toBe("Alta");
    expect(gommatura("carry over")).toBe("Come la sessione prima");
  });

  it("divide giro di uscita, giri validi e giro con uscita di pista", () => {
    expect(s.giri.map((g) => g.tipo)).toEqual(["uscita", "valido", "valido", "nonvalido"]);
    const t = s.giri[1]!.tempo!;
    expect(t).toBeGreaterThan(53.3); expect(t).toBeLessThan(53.7); // 50 s a 60 m/s più circa 3,5 s persi in curva
    expect(s.giri[2]!.tempo).toBeCloseTo(t, 1);
    expect(s.giri[3]!.fuoriPista).toBeGreaterThan(0);
    expect(s.giri[3]!.incidenti).toBe(1);
    expect(s.giri[2]!.fuoriPista).toBeGreaterThan(0); // fuori senza incidente: resta valido
    expect(s.giri[2]!.incidenti).toBe(0);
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
    // altezza da terra in mm e gomme a fine giro: più calde a fine giro che all'inizio, la massima è quella finale
    expect(c.altezza![0]!.every((x) => x === 50)).toBe(true);
    const r0 = c.gomme!.ruote[0]!;
    expect(c.gomme!.ruote).toHaveLength(4);
    expect(r0.t[2]).toBeGreaterThan(r0.t[0]);
    expect(r0.tMax).toEqual(r0.t);
    expect(r0.p).toBeGreaterThan(160); expect(r0.p).toBeLessThan(180);
    // TC stimato: solo dove le posteriori slittano col gas aperto
    const tc = c.m.filter((_, i) => c.tc![i] === 1);
    expect(tc.length).toBeGreaterThan(10);
    expect(Math.min(...tc)).toBeGreaterThanOrEqual(1518); expect(Math.max(...tc)).toBeLessThanOrEqual(1562);
  });
});
