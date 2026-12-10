/* Lettore dei file di telemetria di iRacing (.ibt).

   Lo usa il server per i file caricati e lo userà l'app per Windows prima
   di inviarli: stesso codice, stessi risultati. Il file arriva da fuori,
   quindi ogni posizione e ogni lunghezza viene controllata prima di
   leggerla; un file rovinato produce un errore chiaro, mai un crash.

   Struttura del file (formato pubblico dell'SDK di iRacing, little endian):
   - intestazione di 112 byte (versione, frequenza, posizioni delle parti);
   - sotto-intestazione di 32 byte con data e numero di righe registrate;
   - testo YAML con le informazioni della sessione (pista, auto, meteo);
   - elenco dei canali, 144 byte ciascuno;
   - le righe di dati, una ogni 1/60 di secondo. */

export class FileNonValido extends Error {}

const TIPI = { 0: 1, 1: 1, 2: 4, 3: 4, 4: 4, 5: 8 } as const; // byte per tipo: char, bool, int, bitfield, float, double
type Tipo = keyof typeof TIPI;

export type Canale = { nome: string; tipo: Tipo; posizione: number; quanti: number; descrizione: string; unita: string };

export type Ibt = {
  frequenza: number;          // righe al secondo, di solito 60
  righe: number;
  inizio: Date | null;        // data e ora di inizio registrazione
  canali: Map<string, Canale>;
  info: Record<string, any>;  // informazioni della sessione, dal testo YAML
  /* valori di un canale per tutte le righe; null se il canale non c'è */
  serie(nome: string): Float64Array | null;
};

const MAX_CANALI = 2000;

export function leggiIbt(dati: Uint8Array): Ibt {
  if (dati.byteLength < 144) throw new FileNonValido("Il file è troppo corto per essere una telemetria di iRacing.");
  const v = new DataView(dati.buffer, dati.byteOffset, dati.byteLength);
  const i32 = (o: number) => v.getInt32(o, true);
  const versione = i32(0), frequenza = i32(8), lungInfo = i32(16), posInfo = i32(20);
  const numCanali = i32(24), posCanali = i32(28), lungRiga = i32(36), posDati = i32(52);
  if (versione < 1 || versione > 10) throw new FileNonValido("Non è un file di telemetria di iRacing (.ibt).");
  if (frequenza < 1 || frequenza > 1000) throw new FileNonValido("Frequenza di registrazione non valida.");
  if (numCanali < 1 || numCanali > MAX_CANALI) throw new FileNonValido("Numero di canali non valido.");
  const dentro = (pos: number, lung: number) => pos >= 0 && lung >= 0 && pos + lung <= dati.byteLength;
  if (!dentro(posCanali, numCanali * 144)) throw new FileNonValido("Il file è incompleto: manca l'elenco dei canali.");
  if (!dentro(posInfo, lungInfo)) throw new FileNonValido("Il file è incompleto: mancano le informazioni della sessione.");
  if (lungRiga < 1 || !dentro(posDati, 0)) throw new FileNonValido("Il file è incompleto: mancano i dati.");

  const inizioS = Number(v.getBigInt64(112, true));
  const dichiarate = i32(140);
  // se il file non è stato chiuso bene, le righe si contano dalla lunghezza
  const presenti = Math.floor((dati.byteLength - posDati) / lungRiga);
  const righe = dichiarate > 0 ? Math.min(dichiarate, presenti) : presenti;

  const testo = (o: number, n: number) => {
    let f = o; while (f < o + n && dati[f] !== 0) f++;
    return new TextDecoder("latin1").decode(dati.subarray(o, f));
  };
  const canali = new Map<string, Canale>();
  for (let k = 0; k < numCanali; k++) {
    const o = posCanali + k * 144, tipo = i32(o) as Tipo, posizione = i32(o + 4), quanti = i32(o + 8);
    if (!(tipo in TIPI) || quanti < 1 || posizione < 0 || posizione + TIPI[tipo] * quanti > lungRiga) continue;
    const nome = testo(o + 16, 32);
    if (nome) canali.set(nome, { nome, tipo, posizione, quanti, descrizione: testo(o + 48, 64), unita: testo(o + 112, 32) });
  }

  const info = leggiYaml(testo(posInfo, lungInfo));
  const cache = new Map<string, Float64Array>();
  return {
    frequenza, righe, canali, info,
    inizio: inizioS > 0 ? new Date(inizioS * 1000) : null,
    serie(nome) {
      const c = canali.get(nome); if (!c) return null;
      const g = cache.get(nome); if (g) return g;
      const out = new Float64Array(righe);
      for (let r = 0; r < righe; r++) {
        const o = posDati + r * lungRiga + c.posizione;
        out[r] = c.tipo === 0 || c.tipo === 1 ? v.getUint8(o) : c.tipo === 2 ? v.getInt32(o, true) : c.tipo === 3 ? v.getUint32(o, true)
          : c.tipo === 4 ? v.getFloat32(o, true) : v.getFloat64(o, true);
      }
      cache.set(nome, out); return out;
    },
  };
}

/* Il testo della sessione è un YAML semplice (chiavi, elenchi con "- ",
   valori su una riga). Basta un lettore minimo: niente dipendenze esterne. */
export function leggiYaml(t: string): Record<string, any> {
  const righe = t.split(/\r?\n/).filter((r) => r.trim() && r.trim() !== "---" && r.trim() !== "...");
  let i = 0;
  const rientro = (r: string) => r.length - r.trimStart().length;
  const scalare = (s: string): any => {
    s = s.trim();
    if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) return s.slice(1, -1);
    return s;
  };
  function blocco(min: number): any {
    if (i >= righe.length) return null;
    const r0 = righe[i]!;
    if (r0.trimStart().startsWith("- ") || r0.trim() === "-") {
      const lista: any[] = []; const ind = rientro(r0);
      while (i < righe.length && rientro(righe[i]!) === ind && righe[i]!.trimStart().startsWith("-")) {
        // l'elemento comincia sulla stessa riga del trattino: la si riscrive senza
        const resto = righe[i]!.trimStart().slice(1);
        righe[i] = " ".repeat(ind + 2) + resto.trimStart();
        if (!resto.trim()) { i++; lista.push(blocco(ind + 1)); continue; }
        if (!/^[^:]+:(\s|$)/.test(resto.trim())) { lista.push(scalare(resto)); i++; continue; }
        lista.push(mappa(ind + 2));
      }
      return lista;
    }
    return mappa(Math.max(min, rientro(r0)));
  }
  function mappa(ind: number): Record<string, any> {
    const o: Record<string, any> = {};
    while (i < righe.length && rientro(righe[i]!) === ind && !righe[i]!.trimStart().startsWith("- ")) {
      const r = righe[i]!.trim(), d = r.indexOf(":");
      if (d < 0) { i++; continue; }
      const k = r.slice(0, d).trim(), val = r.slice(d + 1);
      i++;
      if (val.trim()) o[k] = scalare(val);
      else if (i < righe.length && (rientro(righe[i]!) > ind || (rientro(righe[i]!) === ind && righe[i]!.trimStart().startsWith("- ")))) o[k] = blocco(ind + 1);
      else o[k] = "";
    }
    return o;
  }
  return mappa(righe.length ? rientro(righe[0]!) : 0);
}
