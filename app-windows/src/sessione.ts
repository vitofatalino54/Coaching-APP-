/* Da un file .ibt alla sessione da inviare: stesso codice del server
   (server/src/telemetria), quindi gli stessi giri e gli stessi numeri. */
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { leggiIbt } from "../../server/src/telemetria/ibt.js";
import { campiona, dividiGiri } from "../../server/src/telemetria/analisi.js";

export { FileNonValido } from "../../server/src/telemetria/ibt.js";

export type Preparata = {
  corpo: {
    impronta: string; pista: string; pistaId: number | null; lunghezzaM: number; settori: number[]; auto: string; autoId: number | null;
    tipo: string; gommatura: string; inizio: string | null;
    giri: { numero: number; tipo: string; tempo: number | null; daM: number; aM: number; incidenti: number; fuoriPista: number; condizioni: unknown; dimensione: number }[];
  };
  file: Map<number, Uint8Array>;   // campioni compressi di ogni giro
};

export const MIN_CAMPIONI = 50;    // sotto i 100 m non è un giro da guardare

/* null se nel file non c'è nessun giro da inviare (per esempio solo garage) */
export function preparaSessione(dati: Uint8Array): Preparata | null {
  const impronta = createHash("sha256").update(dati).digest("base64url");
  const f = leggiIbt(dati);
  const s = dividiGiri(f);
  const giri: Preparata["corpo"]["giri"] = [], file = new Map<number, Uint8Array>();
  for (const g of s.giri) {
    const c = campiona(f, g);
    if (c.m.length < MIN_CAMPIONI) continue;
    const numero = giri.length + 1;
    const z = gzipSync(JSON.stringify(c), { level: 9 });
    file.set(numero, z);
    giri.push({ numero, tipo: g.tipo, tempo: g.tempo, daM: g.daM, aM: g.aM, incidenti: g.incidenti, fuoriPista: g.fuoriPista,
      condizioni: g.condizioni, dimensione: z.byteLength });
  }
  if (!giri.length) return null;
  return {
    corpo: { impronta, pista: s.pista.slice(0, 120), pistaId: s.pistaId, lunghezzaM: Math.min(50000, s.lunghezzaM), settori: s.settori, auto: s.auto.slice(0, 120),
      autoId: s.autoId, tipo: s.tipo.slice(0, 60), gommatura: s.gommatura.slice(0, 60), inizio: s.inizio, giri },
    file,
  };
}
