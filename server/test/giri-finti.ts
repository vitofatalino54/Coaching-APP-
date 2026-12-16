/* Giri sintetici per i test del Coach AI: pista di 2 km con due curve. */
import type { CampioniGiro } from "../src/coach/misure.js";

export type Curva = { min: number; vmin: number; frena: number; gas: number };
export const CURVE: Curva[] = [{ min: 500, vmin: 90, frena: 380, gas: 620 }, { min: 1400, vmin: 120, frena: 1300, gas: 1500 }];

/* un giro: 220 km/h sui rettilinei, frenata lineare fino alla minima,
   gas parziale fino al punto del gas pieno, poi si riaccelera */
export function giro(curve: Curva[], lung = 2000, passo = 2): CampioniGiro {
  const c: CampioniGiro = { passo, m: [], t: [], v: [], gas: [], freno: [], marcia: [] };
  let t = 0;
  for (let m = 0; m <= lung; m += passo) {
    let v = 220, gas = 100, freno = 0;
    for (const k of curve) {
      if (m >= k.frena && m <= k.min) { v = 220 - (220 - k.vmin) * (m - k.frena) / (k.min - k.frena); gas = 0; freno = 80; }
      else if (m > k.min && m < k.min + 300) { v = Math.min(v, k.vmin + (220 - k.vmin) * (m - k.min) / 300); gas = m < k.gas ? 50 : 100; }
    }
    if (m > 0) t += passo / (((c.v[c.v.length - 1]! + v) / 2) / 3.6);
    c.m.push(m); c.t.push(t); c.v.push(v); c.gas.push(gas); c.freno.push(freno); c.marcia.push(v < 100 ? 2 : v < 150 ? 3 : 5);
  }
  return c;
}
