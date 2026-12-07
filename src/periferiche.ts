/* Catalogo periferiche per la Scheda Pilota: basi volante e pedaliere in
   commercio, raggruppate per marca. Il "tipo" va al coach così com'è: dice più
   del nome del modello (una base a cinghia e una direct drive si guidano in
   modo diverso, e così un freno a potenziometro e uno a cella di carico).
   Elenco aggiornato a fine 2026; per un modello che manca c'è "Altro". */

export type Modello = { m: string; tipo: string };
export type Marca = { marca: string; modelli: Modello[] };

const ing = (tipo: string, ...nomi: string[]): Modello[] => nomi.map((m) => ({ m, tipo }));

const CINGHIA = "a cinghia";
const INGRANAGGI = "a ingranaggi";
const DD = "direct drive";

export const BASI: Marca[] = [
  { marca: "Logitech", modelli: [
    ...ing(INGRANAGGI, "G29", "G920", "G923"),
    ...ing(DD, "RS50", "PRO Racing Wheel"),
  ] },
  { marca: "Thrustmaster", modelli: [
    ...ing(INGRANAGGI, "T128", "T150", "TMX"),
    ...ing(CINGHIA, "T248", "T300 RS", "TX", "T-GT II", "TS-PC Racer", "TS-XW"),
    ...ing(DD, "T598", "T818"),
  ] },
  { marca: "Fanatec", modelli: [
    ...ing(CINGHIA, "CSL Elite", "ClubSport V2.5"),
    ...ing(DD, "CSL DD (5 Nm)", "CSL DD (8 Nm)", "Gran Turismo DD Pro", "ClubSport DD", "ClubSport DD+", "Podium DD1", "Podium DD2"),
  ] },
  { marca: "Moza", modelli: ing(DD, "R3", "R5", "R9", "R12", "R16", "R21") },
  { marca: "Simagic", modelli: ing(DD, "Alpha Mini", "Alpha", "Alpha U", "Alpha EVO Sport", "Alpha EVO", "Alpha EVO Pro", "M10") },
  { marca: "Simucube", modelli: ing(DD, "Simucube 2 Sport", "Simucube 2 Pro", "Simucube 2 Ultimate") },
  { marca: "Asetek SimSports", modelli: ing(DD, "La Prima", "Forte", "Invicta", "Tony Kanaan Edition") },
  { marca: "Cammus", modelli: ing(DD, "C5", "C12") },
  { marca: "Conspit", modelli: ing(DD, "Ares") },
  { marca: "VRS", modelli: ing(DD, "DirectForce Pro") },
  { marca: "Turtle Beach", modelli: ing(DD, "VelocityOne Race") },
  { marca: "PXN", modelli: ing(DD, "V12", "V12 Lite") },
  { marca: "SimXperience", modelli: ing(DD, "AccuForce Pro V2") },
  { marca: "Open Sim Wheel", modelli: ing(DD, "OSW autocostruito (Mige, Small Mige, Kollmorgen)") },
];

const POT = "potenziometro";
const MAG = "sensori magnetici";
const LC = "freno a cella di carico";
const IDR = "freno idraulico";
const ATT = "pedale attivo";

export const PEDALIERE: Marca[] = [
  { marca: "Logitech", modelli: [
    ...ing(POT, "Pedali G29 / G920 / G923"),
    ...ing(LC, "PRO Racing Pedals"),
  ] },
  { marca: "Thrustmaster", modelli: [
    ...ing(POT, "T3PA", "T3PA Pro", "T2PA"),
    ...ing(MAG, "T-3PM"),
    ...ing(LC, "T-LCM"),
  ] },
  { marca: "Fanatec", modelli: [
    ...ing(MAG, "CSL Pedals"),
    ...ing(LC, "CSL Pedals LC", "CSL Elite Pedals V2", "ClubSport Pedals V3", "ClubSport Pedals V3 inverted"),
  ] },
  { marca: "Moza", modelli: [
    ...ing(MAG, "SR-P Lite"),
    ...ing(LC, "SR-P", "CRP", "CRP2"),
  ] },
  { marca: "Simagic", modelli: [
    ...ing(LC, "P1000", "P2000"),
    ...ing(IDR, "P1000 con modulo idraulico"),
  ] },
  { marca: "Heusinkveld", modelli: ing(LC, "Sprint", "Ultimate", "Ultimate+") },
  { marca: "Simucube", modelli: ing(ATT, "ActivePedal", "ActivePedal Pro") },
  { marca: "Asetek SimSports", modelli: [
    ...ing(LC, "La Prima"),
    ...ing(IDR, "Forte", "Invicta"),
  ] },
  { marca: "Cammus", modelli: ing(LC, "LC100") },
  { marca: "VRS", modelli: ing(LC, "DirectForce Pro Pedals") },
  { marca: "Sim-Lab", modelli: ing(LC, "XP1") },
  { marca: "Sim Trecs", modelli: ing(LC, "ProPedal GT") },
  { marca: "Turtle Beach", modelli: ing(LC, "VelocityOne Race Pedals") },
];

export const POSTAZIONI = [
  "Scrivania o tavolo",
  "Supporto pieghevole (wheel stand)",
  "Cockpit in tubolare d'acciaio",
  "Cockpit in profilato di alluminio",
  "Cockpit con piattaforma di movimento",
];

export const ALTRO = "Altro";

/* "Fanatec ClubSport DD" -> "direct drive"; "" se il modello non è a catalogo */
export function tipoDi(catalogo: Marca[], marca: string, modello: string): string {
  return catalogo.find((x) => x.marca === marca)?.modelli.find((x) => x.m === modello)?.tipo || "";
}
