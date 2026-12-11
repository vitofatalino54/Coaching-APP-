/* Il lavoro dell'app, senza finestre: si può provare su qualsiasi sistema.

   Ogni 15 secondi:
   1. se iRacing è aperto, chiede di registrare i giri (come Alt+L);
   2. guarda la cartella della telemetria di iRacing;
   3. un file che non cresce da 20 secondi è finito: lo divide in giri e lo
      invia. Se l'invio non riesce riprova più tardi (1, 5, 30 minuti, poi
      ogni 2 ore), anche dopo un riavvio del PC.
   Si inviano solo i file registrati dopo il collegamento dell'app: le
   vecchie sessioni restano sul PC. */
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { ErroreApi, type Api } from "./api.js";
import { FileNonValido, preparaSessione } from "./sessione.js";

export type EsitoFile = "inviato" | "vuoto" | "scartato" | "in_attesa";
export type VoceFile = {
  nome: string; dimensione: number; modificato: number;
  esito: EsitoFile; tentativi: number; prossimo?: number; errore?: string;
  sessione?: string; pista?: string; auto?: string; giri?: number; inviatoIl?: number;
};
export type Stato = {
  token: string | null; nome: string | null; collegatoIl: number | null;
  file: Record<string, VoceFile>;
};
export const statoVuoto = (): Stato => ({ token: null, nome: null, collegatoIl: null, file: {} });

export type Ambiente = {
  cartella: string;
  api: Api;
  stato: Stato;
  salva: () => Promise<void>;
  adesso?: () => number;
  iracing?: { attivo: () => boolean; registra: () => boolean };
  log?: (s: string) => void;
  cambiato?: () => void;     // per aggiornare la finestra
};

export const FERMO_MS = 20_000;
const ATTESE_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 3_600_000];

export function creaMotore(a: Ambiente) {
  const adesso = a.adesso ?? Date.now;
  const log = a.log ?? (() => {});
  const visti = new Map<string, { dimensione: number; modificato: number }>();
  let occupato = false;
  let ultimoAvviso = "";

  const avviso = (s: string) => { if (s !== ultimoAvviso) { ultimoAvviso = s; a.cambiato?.(); } };

  async function inviaFile(nome: string, v: VoceFile) {
    const dati = await readFile(path.join(a.cartella, nome));
    let p;
    try { p = preparaSessione(dati); } catch (e) {
      if (e instanceof FileNonValido) { v.esito = "scartato"; v.errore = e.message; return; }
      throw e;
    }
    if (!p) { v.esito = "vuoto"; return; }
    v.pista = p.corpo.pista; v.auto = p.corpo.auto; v.giri = p.corpo.giri.length;
    const r = await a.api.inviaSessione(p.corpo);
    v.sessione = r.id;
    for (const c of r.caricamenti) {
      const z = p.file.get(c.numero);
      if (z) await a.api.carica(c.url, z, r.tipo);
    }
    const f = await a.api.fatto(r.id);
    if (!f.pronta) throw new ErroreApi(0, "incompleto", `Mancano i giri ${f.mancanti.join(", ")}.`, "L'app riprova da sola.");
    v.esito = "inviato"; v.inviatoIl = adesso(); delete v.errore;
  }

  /* un giro di controllo; restituisce cosa ha fatto (per i test) */
  async function giro(): Promise<string[]> {
    if (occupato) return [];
    occupato = true;
    const fatti: string[] = [];
    try {
      const s = a.stato;
      if (!s.token || !s.collegatoIl) return fatti;
      if (a.iracing?.attivo()) { if (a.iracing.registra()) fatti.push("registrazione"); }

      let nomi: string[];
      try { nomi = (await readdir(a.cartella)).filter((n) => n.toLowerCase().endsWith(".ibt")); }
      catch { avviso("cartella"); return fatti; }
      avviso("");
      for (const nome of nomi.sort()) {
        let st; try { st = await stat(path.join(a.cartella, nome)); } catch { continue; }
        const mod = st.mtimeMs;
        if (mod < s.collegatoIl - 60_000) continue;                 // registrato prima del collegamento
        const v = s.file[nome];
        if (v && v.dimensione === st.size && v.modificato === mod && v.esito !== "in_attesa") continue; // già fatto
        // finito: dimensione ferma tra due controlli e nessuna scrittura da 20 secondi
        const prima = visti.get(nome); visti.set(nome, { dimensione: st.size, modificato: mod });
        if (!prima || prima.dimensione !== st.size || prima.modificato !== mod || adesso() - mod < FERMO_MS) continue;
        const voce: VoceFile = v && v.dimensione === st.size && v.modificato === mod ? v
          : { nome, dimensione: st.size, modificato: mod, esito: "in_attesa", tentativi: 0 };
        s.file[nome] = voce;
        if (voce.prossimo && voce.prossimo > adesso()) continue;
        try {
          await inviaFile(nome, voce);
          delete voce.prossimo;
          fatti.push(`${voce.esito}:${nome}`);
          log(`${nome}: ${voce.esito}`);
        } catch (e) {
          if (e instanceof ErroreApi && e.scollegata) {
            s.token = null; s.nome = null; s.collegatoIl = null;
            voce.esito = "in_attesa"; voce.errore = e.cosa;
            fatti.push("scollegata"); await a.salva(); a.cambiato?.();
            return fatti;
          }
          voce.tentativi++;
          voce.errore = e instanceof ErroreApi ? e.cosa : String((e as Error).message);
          if (e instanceof ErroreApi && e.definitivo) { voce.esito = "scartato"; }
          else { voce.esito = "in_attesa"; voce.prossimo = adesso() + ATTESE_MS[Math.min(voce.tentativi - 1, ATTESE_MS.length - 1)]!; }
          fatti.push(`errore:${nome}`);
          log(`${nome}: ${voce.errore}`);
        }
        await a.salva(); a.cambiato?.();
      }
    } finally {
      occupato = false;
    }
    return fatti;
  }

  async function collega(codice: string, nomePc: string, versione: string) {
    const r = await a.api.collega(codice, nomePc, versione);
    Object.assign(a.stato, { token: r.token, nome: r.nome, collegatoIl: adesso() });
    await a.salva(); a.cambiato?.();
    return r.nome;
  }
  async function scollega() {
    Object.assign(a.stato, { token: null, nome: null, collegatoIl: null });
    await a.salva(); a.cambiato?.();
  }
  /* ritenta subito i file in attesa (pulsante "Riprova ora") */
  function riprovaOra() { for (const v of Object.values(a.stato.file)) if (v.esito === "in_attesa") delete v.prossimo; }

  return { giro, collega, scollega, riprovaOra, cartellaMancante: () => ultimoAvviso === "cartella" };
}
