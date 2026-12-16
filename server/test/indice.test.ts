import { describe, expect, it } from "vitest";
import { indiceSessioni, livelloGommatura, secondiCondizioni } from "../src/telemetria/indice.js";

const MONZA = { pista: "Monza", pista_id: 8, auto: "Porsche 911 GT3 R", auto_id: 1, lunghezza_m: 5793 };
const c = (pista: number, aria: number, umidita: number, extra = {}): any => ({ pista, aria, umidita, ventoKmh: 10, ventoDa: 0, cielo: "Sereno", pioggia: 0, asfalto: "Asciutto", ...extra });

describe("indice della pista", () => {
  it("regole del titolare: pulita più veloce, Monza 0,6 s da pulita a massima; caldo e umidità rallentano", () => {
    const pulita = secondiCondizioni(c(25, 20, 50), "Pista pulita", 5793)!;
    const massima = secondiCondizioni(c(25, 20, 50), "Massima", 5793)!;
    expect(massima.totale - pulita.totale).toBeCloseTo(0.6, 3);
    expect(secondiCondizioni(c(35, 20, 50), "Media", 5793)!.totale).toBeGreaterThan(secondiCondizioni(c(25, 20, 50), "Media", 5793)!.totale);
    expect(secondiCondizioni(c(25, 30, 50), "Media", 5793)!.totale).toBeGreaterThan(secondiCondizioni(c(25, 20, 50), "Media", 5793)!.totale);
    expect(secondiCondizioni(c(25, 20, 100), "Media", 5793)!.totale).toBeGreaterThan(secondiCondizioni(c(25, 20, 15), "Media", 5793)!.totale);
    // il vento non conta
    expect(secondiCondizioni({ ...c(25, 20, 50), ventoKmh: 60 }, "Media", 5793)!.totale).toBe(secondiCondizioni(c(25, 20, 50), "Media", 5793)!.totale);
    // pista più corta: secondi in proporzione
    const corta = secondiCondizioni(c(25, 20, 50), "Massima", 2896.5)!.voci.gommatura;
    expect(corta).toBeCloseTo(0.3, 3);
    expect(livelloGommatura("Come la sessione prima").noto).toBe(false);
  });

  it("percentuale 100 alla più veloce e 0 alla più lenta, tempo corretto, gruppi per pista e auto", () => {
    const righe = [
      { ...MONZA, gommatura: "Pista pulita", condizioni: c(21, 16, 15), migliore: 107.412 },
      { ...MONZA, gommatura: "Bassa", condizioni: c(24, 18, 55), migliore: 107.698 },
      { ...MONZA, gommatura: "Massima", condizioni: c(34, 27, 70), migliore: 108.64 },
      { ...MONZA, auto: "Ferrari 296 GT3", auto_id: 2, gommatura: "Media", condizioni: c(30, 20, 50), migliore: 106 },
      { ...MONZA, gommatura: "Media", condizioni: c(20, 15, 90, { asfalto: "Bagnato" }), migliore: 120 },
    ];
    const r = indiceSessioni(righe).map((x) => x.indice as any);
    expect(r[0]).toMatchObject({ percentuale: 100, piu_veloce: true, piu_lenta: false, secondi: 0, corretto: 107.412, confrontate: 3 });
    expect(r[2]).toMatchObject({ percentuale: 0, piu_lenta: true });
    // 0,6 gommatura + 13 °C pista × 0,02 + 11 °C aria × 0,01 + 55 punti × 0,001
    expect(r[2].secondi).toBeCloseTo(0.6 + 0.26 + 0.11 + 0.055, 3);
    expect(r[2].corretto).toBeCloseTo(108.64 - r[2].secondi, 3);
    expect(r[2].voci.gommatura).toBeCloseTo(0.6, 3);
    expect(r[1].percentuale).toBeGreaterThan(0);
    expect(r[1].percentuale).toBeLessThan(100);
    // auto diversa: da sola, niente percentuale
    expect(r[3]).toMatchObject({ percentuale: null, piu_veloce: false, confrontate: 1, secondi: 0 });
    // bagnata: fuori dal confronto
    expect(r[4]).toEqual({ escluso: "bagnata" });
  });
});
