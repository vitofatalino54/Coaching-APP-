/* Traduzioni del sito. Il testo italiano nel codice è la chiave: t("Trova il
   tuo coach") restituisce la traduzione della lingua scelta (en, es, fr)
   e l'italiano quando la lingua è "it". Se manca una traduzione resta l'italiano, così niente si rompe.
   - t(chiave, ...valori): i segnaposto {0}, {1}... vengono sostituiti dai valori
   - tr(valore): traduce un valore che arriva dai dati (etichette, nomi di
     fasce...) se è una stringa con traduzione; tutto il resto passa invariato
   La lingua è uno stato del modulo: App la cambia con impostaLingua() e poi
   si ridisegna, quindi tutti i componenti rileggono i testi. */
import { EN } from "./i18n-en";
import { ES } from "./i18n-es";
import { FR } from "./i18n-fr";

export type Lingua = "it" | "en" | "es" | "fr";
export const LINGUE: { codice: Lingua; nome: string }[] = [
  { codice: "it", nome: "Italiano" },
  { codice: "en", nome: "English" },
  { codice: "es", nome: "Español" },
  { codice: "fr", nome: "Français" },
];
const valida = (x: any): x is Lingua => x === "it" || x === "en" || x === "es" || x === "fr";
const CHIAVE = "corda-lingua";

function linguaIniziale(): Lingua {
  try {
    const salvata = localStorage.getItem(CHIAVE);
    if (valida(salvata)) return salvata;
  } catch (e) { /* storage non disponibile */ }
  const nav = typeof navigator !== "undefined" ? navigator.language || "" : "";
  const due = nav.toLowerCase().slice(0, 2);
  return valida(due) ? due : "en";
}

let lingua: Lingua = linguaIniziale();
if (typeof document !== "undefined") document.documentElement.lang = lingua;

export const linguaCorrente = () => lingua;

export function impostaLingua(l: Lingua) {
  lingua = l;
  try { localStorage.setItem(CHIAVE, l); } catch (e) { /* storage non disponibile */ }
  if (typeof document !== "undefined") document.documentElement.lang = l;
}

/* Spagnolo e francese: se manca una frase si usa l'inglese, poi l'italiano. */
const DIZ: Record<Lingua, Record<string, string> | null> = { it: null, en: EN, es: ES, fr: FR };

function cerca(chiave: string): string | undefined {
  const d = DIZ[lingua];
  if (!d) return undefined;
  return d[chiave] ?? EN[chiave];
}

export function t(chiave: string, ...valori: any[]): string {
  const testo = cerca(chiave) ?? chiave;
  return valori.length ? testo.replace(/\{(\d+)\}/g, (m, i) => String(valori[Number(i)] ?? "")) : testo;
}

export function tr(valore: any): any {
  if (typeof valore !== "string") return valore;
  return cerca(valore) ?? valore;
}

const LOCALE: Record<Lingua, string> = { it: "it-IT", en: "en-GB", es: "es-ES", fr: "fr-FR" };
export const locale = () => LOCALE[lingua];
