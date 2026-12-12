/* Il server CORDA visto dall'app. Il server gratuito di Render si addormenta:
   la prima richiesta può metterci un minuto, quindi tempi d'attesa larghi. */

export const API_PREDEFINITA = "https://corda-api.onrender.com";

export class ErroreApi extends Error {
  constructor(public stato: number, public codice: string, public cosa: string, public azione: string) { super(cosa); }
  /* l'app è stata scollegata dal sito: serve un nuovo codice */
  get scollegata() { return this.stato === 401; }
  /* rifiuto definitivo (dati non validi, limiti): ritentare non serve */
  get definitivo() { return this.stato >= 400 && this.stato < 500 && this.stato !== 401 && this.stato !== 408 && this.stato !== 429; }
}

export type Caricamento = { numero: number; url: string };

export function creaApi(base: string, token: () => string | null, attesaMs = 90_000) {
  async function chiama<T>(metodo: string, percorso: string, corpo?: unknown): Promise<T> {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), attesaMs);
    try {
      const tk = token();
      const r = await fetch(base + percorso, {
        method: metodo, signal: ctl.signal,
        headers: { ...(corpo !== undefined ? { "content-type": "application/json" } : {}), ...(tk ? { authorization: `Bearer ${tk}` } : {}) },
        body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) {
        const e = j?.errore ?? {};
        throw new ErroreApi(r.status, e.codice ?? "errore", e.cosa ?? `Il server ha risposto ${r.status}.`, e.azione ?? "Riprova più tardi.");
      }
      return j as T;
    } catch (e) {
      if (e instanceof ErroreApi) throw e;
      throw new ErroreApi(0, "rete", "Il server CORDA non risponde.", "Controlla la connessione: l'app riprova da sola.");
    } finally {
      clearTimeout(t);
    }
  }
  const chiamaBreve = async (metodo: string, percorso: string, corpo: unknown) => {
    const breve = creaApi(base, token, 8000);
    return breve.chiama<{ ok: boolean }>(metodo, percorso, corpo);
  };
  return {
    chiama,
    collega: (codice: string, nome: string, versione: string) =>
      chiama<{ token: string; nome: string }>("POST", "/api/tele/app/collega", { codice, nome, versione }),
    io: () => chiama<{ nome: string }>("GET", "/api/tele/app/io"),
    inviaSessione: (s: unknown) => chiama<{ id: string; stato: string; caricamenti: Caricamento[]; tipo: string }>("POST", "/api/tele/app/sessioni", s),
    /* diretta: un pacchetto al secondo, attesa breve */
    live: (p: unknown) => chiamaBreve("POST", "/api/tele/app/live", p),
    fatto: (id: string) => chiama<{ pronta: boolean; mancanti: number[] }>("POST", `/api/tele/app/sessioni/${id}/fatto`),
    /* caricamento diretto sull'archivio, con l'indirizzo firmato dal server */
    async carica(url: string, dati: Uint8Array, tipo: string) {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), attesaMs);
      try {
        const r = await fetch(url, { method: "PUT", body: dati as unknown as BodyInit, signal: ctl.signal, headers: { "content-type": tipo } });
        if (!r.ok) throw new ErroreApi(r.status >= 500 ? r.status : 0, "caricamento", `Caricamento non riuscito (${r.status}).`, "L'app riprova da sola.");
      } catch (e) {
        if (e instanceof ErroreApi) throw e;
        throw new ErroreApi(0, "rete", "Caricamento interrotto.", "L'app riprova da sola.");
      } finally {
        clearTimeout(t);
      }
    },
  };
}
export type Api = ReturnType<typeof creaApi>;
