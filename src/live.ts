/* Adattatori: dai dati del server alle forme che le schermate già usano.
   Le schermate restano quelle; cambia solo da dove arrivano i dati. */

const due = (n: number) => String(n).padStart(2, "0");
export const isoLocale = (d: Date) => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
export const oraLocale = (d: Date) => `${due(d.getHours())}:${due(d.getMinutes())}`;

/* numero di gara stabile ricavato dall'id, se il coach non l'ha scelto */
const numeroDa = (id: string) => String((parseInt(id.replace(/-/g, "").slice(0, 6), 16) % 89) + 10);

export type CoachServer = {
  id: string; nome: string; bio: string; vetture: string[]; lingue: string[]; nazionalita?: string | null; fascia_dichiarata: string | null; fuso?: string; irating?: number | null; irating_aggiornato_il?: string | null;
  numero?: string | null; banda?: string | null;
  offerte: Array<{ id: string; nome: string; ore: number; prezzo_cents: number; valuta: string; servizio_cents?: number; totale_cents?: number }> | null;
};

/* Coach del server nella forma di COACHES. Le statistiche iRacing (iR,
   curva, fasce) arrivano con l'integrazione iRacing, oggi sospesa: valori
   neutri, che le schermate mostrano come "dato non disponibile". */
export function adattaCoach(c: CoachServer) {
  // il costo di servizio e il totale li calcola il server: qui si mostrano e basta
  const offerte = (c.offerte || []).map((o) => ({ id: o.id, nome: o.nome, ore: o.ore, prezzo: o.prezzo_cents / 100,
    servizio: (o.servizio_cents ?? 0) / 100, totale: (o.totale_cents ?? o.prezzo_cents) / 100 }));
  // prezzo orario mostrato ai piloti: quello che pagano davvero, costo di servizio compreso
  const orari = offerte.map((o) => o.totale / o.ore);
  return {
    id: c.id, live: true, numero: c.numero || numeroDa(c.id), banda: c.banda || "", foto: null, nome: c.nome, cat: ["coperte"], tag: c.nome.toLowerCase().replace(/[^a-z]/g, "").slice(0, 8),
    lic: "—", ir: c.irating || 0, prezzo: orari.length ? Math.round(Math.min(...orari)) : 0, fasciaDichiarata: c.fascia_dichiarata || "b2",
    auto: c.vetture || [], spec: [], obiettivi: [], irMed: 0, gg: 0, tracciati: 0, agg: "",
    fasce: { b1: null, b2: null, b3: null, b4: null }, curva: [] as number[], start: 0, patto: null,
    bio: c.bio || "", metodo: [] as string[], offerte, fuso: c.fuso || "Europe/Rome", fasceOrarie: [] as string[],
    slots: [] as string[], rec: [] as any[], lingue: c.lingue || [], naz: c.nazionalita || null, irAgg: c.irating_aggiornato_il || null,
  };
}

export type SessioneServer = {
  id: string; coach_id: string; coach_nome: string; inizio: string; fine: string; stato: string;
  rif_finestra: string; cancellazione: string | null; conferma_automatica_il: string; coach_link?: string | null;
};

/* Sessione del server nella forma delle prenotazioni del Percorso.
   null = non va mostrata (cancellata con l'ora restituita, no-show risolto). */
export function adattaSessione(s: SessioneServer, ora = new Date()) {
  const inizio = new Date(s.inizio);
  let stato: string | null;
  if (s.stato === "allocata") stato = new Date(s.fine) <= ora ? "da_confermare" : "allocata";
  else if (s.stato === "in_contestazione") stato = "contestazione";
  else if (s.stato === "cancellata") stato = s.cancellazione === "cancellazione_entro_24h" ? "cancellata-addebitata" : null;
  else if (s.stato === "confermata") stato = "confermata";
  else stato = null;
  if (!stato) return null;
  return {
    id: s.id, coachId: s.coach_id, coachNome: s.coach_nome, data: isoLocale(inizio), orario: oraLocale(inizio), ore: 1,
    stato, inizioIso: s.inizio, fineIso: s.fine, rifFinestra: s.rif_finestra, confermaAutomaticaIl: s.conferma_automatica_il,
    coachLink: s.coach_link ?? null, live: true,
  };
}

const GIORNI = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

/* Disponibilità del server ⇄ forma dell'Agenda coach. */
export function adattaDisponibilita(d: { regole: any[]; slot: any[]; sospensioni: any[] }) {
  const k = (iso: string) => { const x = new Date(iso); return `${isoLocale(x)}@${x.getHours()}`; };
  const stop = d.sospensioni[0] ? { da: isoLocale(new Date(d.sospensioni[0].dal)), a: isoLocale(new Date(new Date(d.sospensioni[0].al).getTime() - 1)), id: d.sospensioni[0].id } : null;
  return {
    regole: d.regole.map((r) => ({ id: r.id, giorni: [GIORNI[r.giorno - 1]], da: r.dalle, a: r.alle, attiva: true })),
    slotExtra: d.slot.filter((s) => s.aperto).map((s) => k(s.inizio)),
    slotBloccati: d.slot.filter((s) => !s.aperto).map((s) => k(s.inizio)),
    stop,
  };
}

export function regoleVersoServer(regole: Array<{ giorni: string[]; da: number; a: number; attiva: boolean }>) {
  const out: Array<{ giorno: number; dalle: number; alle: number }> = [];
  for (const r of regole) if (r.attiva) for (const g of r.giorni) {
    const giorno = GIORNI.indexOf(g) + 1;
    if (giorno > 0 && r.a > r.da) out.push({ giorno, dalle: r.da, alle: r.a });
  }
  return out;
}

/* "2026-09-10@21" (ora locale del browser) → istante ISO */
export function slotVersoIso(k: string) {
  const [data, ora] = k.split("@");
  const [y, m, g] = data!.split("-").map(Number);
  return new Date(y!, m! - 1, g!, Number(ora)).toISOString();
}
