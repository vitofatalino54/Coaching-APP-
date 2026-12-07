/* Traduzioni del sito. Il testo italiano nel codice è la chiave: t("Trova il
   tuo coach") restituisce l'inglese quando la lingua è "en" e l'italiano
   altrimenti. Se manca una traduzione resta l'italiano, così niente si rompe.
   - t(chiave, ...valori): i segnaposto {0}, {1}... vengono sostituiti dai valori
   - tr(valore): traduce un valore che arriva dai dati (etichette, nomi di
     fasce...) se è una stringa con traduzione; tutto il resto passa invariato
   La lingua è uno stato del modulo: App la cambia con impostaLingua() e poi
   si ridisegna, quindi tutti i componenti rileggono i testi. */
import { EN } from "./i18n-en";

export type Lingua = "it" | "en";
const CHIAVE = "corda-lingua";

function linguaIniziale(): Lingua {
  try {
    const salvata = localStorage.getItem(CHIAVE);
    if (salvata === "it" || salvata === "en") return salvata;
  } catch (e) { /* storage non disponibile */ }
  const nav = typeof navigator !== "undefined" ? navigator.language || "" : "";
  return nav.toLowerCase().startsWith("it") ? "it" : "en";
}

let lingua: Lingua = linguaIniziale();
if (typeof document !== "undefined") document.documentElement.lang = lingua;

export const linguaCorrente = () => lingua;

export function impostaLingua(l: Lingua) {
  lingua = l;
  try { localStorage.setItem(CHIAVE, l); } catch (e) { /* storage non disponibile */ }
  if (typeof document !== "undefined") document.documentElement.lang = l;
}

const DIZ: Record<string, string> = EN;

export function t(chiave: string, ...valori: any[]): string {
  const testo = lingua === "en" ? DIZ[chiave] ?? chiave : chiave;
  return valori.length ? testo.replace(/\{(\d+)\}/g, (m, i) => String(valori[Number(i)] ?? "")) : testo;
}

export function tr(valore: any): any {
  return lingua === "en" && typeof valore === "string" && DIZ[valore] !== undefined ? DIZ[valore] : valore;
}

export const locale = () => (lingua === "en" ? "en-GB" : "it-IT");
