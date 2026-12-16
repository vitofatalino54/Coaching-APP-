/* Coach AI, misure: giri sintetici su una pista di 2 km con due curve. */
import { describe, expect, it } from "vitest";
import { calcolaMisure, type CampioniGiro, type Compito } from "../src/coach/misure.js";
import { CURVE, giro } from "./giri-finti.js";

const tempo = (c: CampioniGiro) => c.t[c.t.length - 1]!;
const coach = giro(CURVE);
const cond = (pista: number) => ({ aria: 20, pista, umidita: 50, pioggia: 0, asfalto: "Asciutto" });
const compito = (x: Partial<Compito>): Compito => ({ id: "c" + Math.random(), tipo: "frenata", curva: "1", soglia: 5, testo: "Frena più tardi alla 1", pista_id: null, auto_id: null, ...x });

/* il pilota frena `anticipo` m prima alla curva 1, con 5 km/h in meno di minima */
const pilota = (anticipo: number) => giro([{ ...CURVE[0]!, frena: CURVE[0]!.frena - anticipo, vmin: 85 }, CURVE[1]!]);

describe("misure del Coach AI", () => {
  it("contro il coach: perdita, frenata, minima e curva principale", () => {
    const g = [pilota(10), pilota(3), pilota(12)].map((c, i) => ({ numero: i + 2, tempo: tempo(c), c }));
    const m = calcolaMisure({ pistaId: null, lunghezzaM: 2000, giri: g, condizioni: cond(30), gommatura: "Media",
      riferimento: { nome: "Rocco", tempo: tempo(coach), c: coach, condizioni: cond(20), gommatura: "Media" },
      compiti: [compito({}), compito({ tipo: "costanza", curva: null, soglia: 0.05 }), compito({ tipo: "libero", curva: null, soglia: null })] })!;
    expect(m.confronto).toBe("coach");
    expect(m.coach).toBe("Rocco");
    expect(m.curve.map((c) => c.et)).toEqual(["1", "2"]);
    const c1 = m.curve[0]!;
    expect(m.migliore.numero).toBe(3);               // frena solo 3 m prima: il più veloce
    expect(c1.frenata).toBe(-2);                      // −3 m: la frenata cade sul campione dei 378 m
    expect(c1.minima).toBe(-5);
    expect(c1.perdita).toBeGreaterThan(0.05);
    expect(m.curve[1]!.perdita).toBeCloseTo(0, 2);
    expect(m.principali).toEqual(["1"]);
    expect(m.distacco).toBeCloseTo(m.migliore.tempo - tempo(coach), 3);
    // pista 10 °C più calda: 0,2 s di correzione a favore del pilota (pista lunga 2 km)
    expect(m.correzione).toBeCloseTo(0.2 * 2000 / 5793, 2);
    expect(m.distacco_corretto).toBeCloseTo(m.distacco - m.correzione!, 3);
    // compito frenata entro 5 m: riesce solo il giro con 3 m di anticipo
    expect(m.compiti[0]).toMatchObject({ misurabile: true, riusciti: 1, totale: 3, sul_migliore: -2, esito: "in_corso" });
    expect(m.compiti[1]).toMatchObject({ misurabile: true, totale: 3, riusciti: 1 });
    expect(m.compiti[2]).toMatchObject({ misurabile: false, motivo: "testo" });
  });

  it("senza coach: confronto con il proprio giro ideale; i compiti di curva non sono misurabili", () => {
    const a = giro([{ ...CURVE[0]!, vmin: 80 }, CURVE[1]!]);          // lento alla 1
    const b = giro([CURVE[0]!, { ...CURVE[1]!, vmin: 110 }]);         // lento alla 2
    const m = calcolaMisure({ pistaId: null, lunghezzaM: 2000, giri: [{ numero: 1, tempo: tempo(a), c: a }, { numero: 2, tempo: tempo(b), c: b }],
      condizioni: null, gommatura: "", riferimento: null, compiti: [compito({})] })!;
    expect(m.confronto).toBe("ideale");
    expect(m.correzione).toBeNull();
    expect(m.curve.every((c) => c.perdita >= 0)).toBe(true);
    const lenta = m.curve.find((c) => c.perdita > 0.01)!;
    expect(lenta.giro_rif).not.toBe(m.migliore.numero);
    expect(m.riferimento_tempo).toBeLessThan(m.migliore.tempo);
    expect(m.compiti[0]).toMatchObject({ misurabile: false, motivo: "senza_riferimento" });
  });

  it("nessun giro valido: niente misure", () => {
    expect(calcolaMisure({ pistaId: null, lunghezzaM: 2000, giri: [], condizioni: null, gommatura: "", riferimento: null, compiti: [] })).toBeNull();
  });
});

describe("controllo dei numeri scritti dall'AI", async () => {
  const { numeriNonTrovati, testoAutomatico, testoDebrief } = await import("../src/coach/ai.js");
  const c = pilota(10), r = giro(CURVE);
  const m = calcolaMisure({ pistaId: null, lunghezzaM: 2000, giri: [{ numero: 4, tempo: tempo(c), c }], condizioni: null, gommatura: "",
    riferimento: { nome: "Rocco", tempo: tempo(r), c: r, condizioni: null, gommatura: "" }, compiti: [] })!;
  it("accetta i numeri delle misure, anche arrotondati e come tempo sul giro", () => {
    const c1 = m.curve[0]!;
    const min = Math.floor(m.migliore.tempo / 60), sec = (m.migliore.tempo - min * 60).toFixed(3).replace(".", ",");
    expect(numeriNonTrovati(`Alla C1 freni ${-c1.frenata!} m prima, ${-c1.minima} km/h in meno: perdi ${String(c1.perdita).replace(".", ",")} s. Giro ${min}:${sec.padStart(6, "0")}, 3 cose da provare.`, m)).toEqual([]);
    expect(numeriNonTrovati("Perdi 7,35 s e freni 48 m prima.", m)).toEqual(["7,35", "48"]);
  });
  it("il testo automatico passa sempre il controllo", () => {
    for (const l of ["it", "en"] as const) expect(numeriNonTrovati(testoDebrief(testoAutomatico(m, l)), m)).toEqual([]);
  });
});
