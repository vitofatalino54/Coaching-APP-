/* Client del backend CORDA.
   Modalità live: attiva solo se il sito è costruito con VITE_API_URL
   (es. VITE_API_URL=https://api.corda.app). Senza, il sito resta la demo con
   dati finti — è il caso del link pubblico di anteprima.
   Il browser non calcola niente che riguardi soldi o ore: chiede e mostra. */

const GREZZO: string = ((import.meta as any).env?.VITE_API_URL || "").replace(/\/$/, "");
// Render passa solo l'host ("corda-api.onrender.com"): si completa con https://
const BASE: string = GREZZO && !/^https?:\/\//.test(GREZZO) ? `https://${GREZZO}` : GREZZO;
export const modoLive = BASE !== "";

const CHIAVE_TOKEN = "corda-token";
let token: string | null = typeof localStorage !== "undefined" ? localStorage.getItem(CHIAVE_TOKEN) : null;
const ascoltatoriUscita = new Set<() => void>();

export const haToken = () => !!token;
export function salvaToken(t: string | null) {
  token = t;
  if (t) localStorage.setItem(CHIAVE_TOKEN, t);
  else localStorage.removeItem(CHIAVE_TOKEN);
}
/* chiamato quando il server dice che la sessione non vale più */
export const suUscita = (fn: () => void) => { ascoltatoriUscita.add(fn); return () => ascoltatoriUscita.delete(fn); };

/* Errore del server: dice cosa è successo e cosa fare. */
export class ErroreApi extends Error {
  constructor(public stato: number, public codice: string, public cosa: string, public azione: string, public dati?: any) {
    super(cosa);
  }
}

const nuovaChiave = () =>
  (globalThis.crypto && "randomUUID" in globalThis.crypto)
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;

type Opzioni = { corpo?: unknown; idempotente?: boolean | string };

export async function api<T = any>(metodo: string, percorso: string, op: Opzioni = {}): Promise<T> {
  const h: Record<string, string> = {};
  if (token) h.Authorization = `Bearer ${token}`;
  if (op.corpo !== undefined) h["Content-Type"] = "application/json";
  // operazioni che muovono ore o denaro: una chiave per azione dell'utente
  if (op.idempotente) h["Idempotency-Key"] = typeof op.idempotente === "string" ? op.idempotente : nuovaChiave();
  let r: Response;
  try {
    r = await fetch(BASE + percorso, { method: metodo, headers: h, body: op.corpo !== undefined ? JSON.stringify(op.corpo) : undefined });
  } catch {
    throw new ErroreApi(0, "rete", "Non riusciamo a raggiungere CORDA.", "Controlla la connessione e riprova.");
  }
  if (r.status === 204) return undefined as T;
  const json = await r.json().catch(() => null);
  if (!r.ok) {
    const e = json?.errore;
    if (r.status === 401 && token) { salvaToken(null); ascoltatoriUscita.forEach((f) => f()); }
    throw new ErroreApi(r.status, e?.codice || "errore", e?.cosa || "Qualcosa è andato storto.", e?.azione || "Riprova tra poco.", e?.dati);
  }
  return json as T;
}

export const euro = (cents: number) => cents / 100;
