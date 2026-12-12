/* Diretta: memoria di iRacing finta (costruita da un file .ibt finto, che ha
   lo stesso formato), lettura a 20 Hz, pacchetti ogni secondo, giri divisi
   dal codice del server. Così si prova tutto tranne le chiamate a Windows. */
import { describe, expect, it } from "vitest";
import { file } from "../../server/test/ibt-finto.js";
import { Diretta, type Pacchetto } from "../../server/src/telemetria/diretta.js";
import { creaLive, LettoreLive, type Sorgente } from "../src/live.js";

function memoriaFinta() {
  const ibt = file();
  const v = new DataView(ibt.buffer, ibt.byteOffset, ibt.byteLength);
  const lungRiga = v.getInt32(36, true), posDati = v.getInt32(52, true);
  const righe = Math.floor((ibt.byteLength - posDati) / lungRiga);
  const mem = new Uint8Array(posDati + lungRiga); mem.set(ibt.subarray(0, posDati));
  const m = new DataView(mem.buffer);
  m.setInt32(4, 1, true); // connesso
  let aperta = true;
  const sorgente: Sorgente = {
    leggi: (pos, lung) => aperta && pos >= 0 && pos + lung <= mem.length ? mem.slice(pos, pos + lung) : null,
    chiudi: () => { aperta = false; },
  };
  const vai = (r: number) => { mem.set(ibt.subarray(posDati + r * lungRiga, posDati + (r + 1) * lungRiga), posDati); m.setInt32(48, r + 1, true); };
  return { sorgente, vai, righe, m };
}

describe("lettura della memoria di iRacing", () => {
  it("legge i canali della riga più recente e le informazioni della sessione", () => {
    const f = memoriaFinta(); f.vai(500);
    const l = new LettoreLive(f.sorgente);
    const r = l.riga()!;
    expect(r.valore("SessionTime")).toBeCloseTo(100 + 500 / 60, 3);
    expect(r.nuovaInfo).toBe(true);
    expect(l.riga()).toBeNull(); // stessa riga: niente di nuovo
    const info = l.info(0, r)!;
    expect(info).toMatchObject({ pista: "Pista di prova", pistaId: 219, auto: "Auto GT3", lunghezzaM: 3000 });
    expect(info.condizioni!.ventoDa).toBe(90);
    // iRacing non in sessione: niente righe
    f.m.setInt32(4, 0, true); f.vai(501);
    expect(l.riga()).toBeNull();
  });

  it("dalla memoria al server: giri e tempi come nell'analisi del file", async () => {
    const f = memoriaFinta();
    let ora = 0;
    const pacchetti: { info?: any; c: Pacchetto }[] = [];
    const live = creaLive({ apri: () => f.sorgente, invia: async (p) => { pacchetti.push(p); }, collegata: () => true, adesso: () => ora });
    for (let r = 0; r < f.righe; r++) {
      ora = r * 1000 / 60;
      f.vai(r);
      if (r % 3 === 0) live.passo();            // 20 letture al secondo
      if (r % 60 === 59) await live.invia();    // un invio al secondo
    }
    await live.invia();
    expect(pacchetti.length).toBeGreaterThan(100);
    expect(pacchetti[0]!.info.pista).toBe("Pista di prova");
    expect(pacchetti[0]!.c.t.length).toBeGreaterThan(15);
    const d = new Diretta(0);
    pacchetti.forEach((p, i) => d.aggiungi(p.c, i * 1000, p.info));
    expect(d.giri.map((g) => g.tipo)).toEqual(["uscita", "valido", "valido", "nonvalido"]);
    expect(d.giri[1]!.tempo).toBeGreaterThan(53.3);
    expect(d.giri[1]!.tempo).toBeLessThan(53.7);
    expect(live.attiva()).toBe(true);
  });

  it("non manda niente se l'app non è collegata o iRacing è chiuso", async () => {
    const f = memoriaFinta(); f.vai(10);
    const inviati: unknown[] = [];
    const scollegata = creaLive({ apri: () => f.sorgente, invia: async (p) => { inviati.push(p); }, collegata: () => false, adesso: () => 0 });
    scollegata.passo(); await scollegata.invia();
    const chiuso = creaLive({ apri: () => null, invia: async (p) => { inviati.push(p); }, collegata: () => true, adesso: () => 0 });
    chiuso.passo(); await chiuso.invia();
    expect(inviati).toEqual([]);
  });
});
