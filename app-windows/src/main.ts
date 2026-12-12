/* CORDA Telemetria: app per Windows.
   Parte da sola all'accensione del PC, resta nell'area di notifica (vicino
   all'orologio) e lavora in silenzio. La finestra serve solo per collegare
   l'account con il codice e per vedere cosa è stato inviato. */
import { app, BrowserWindow, ipcMain, Menu, nativeImage, shell, Tray } from "electron";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { API_PREDEFINITA, creaApi, ErroreApi } from "./api.js";
import { accendiRegistrazione, apriMemoria, iracingAttivo } from "./iracing.js";
import { creaLive, OGNI_INVIO_MS, OGNI_LETTURA_MS } from "./live.js";
import { creaMotore, statoVuoto, type Ambiente, type Stato } from "./motore.js";

const SITO = "https://cordaracingacademy.com";
const OGNI_MS = 15_000;
const nascosta = process.argv.includes("--nascosta");

if (!app.requestSingleInstanceLock()) app.quit();

let finestra: BrowserWindow | null = null;
let tray: Tray | null = null;
let stato: Stato = statoVuoto();
const fileStato = () => path.join(app.getPath("userData"), "stato.json");
const cartella = () => path.join(app.getPath("documents"), "iRacing", "telemetry");

async function caricaStato() {
  try { stato = { ...statoVuoto(), ...JSON.parse(await readFile(fileStato(), "utf8")) }; } catch { /* prima volta */ }
}
// scrittura sicura: file temporaneo e poi rinomina, così un'interruzione non lo rovina
async function salva() {
  await mkdir(path.dirname(fileStato()), { recursive: true });
  const tmp = fileStato() + ".tmp";
  await writeFile(tmp, JSON.stringify(stato));
  await rename(tmp, fileStato());
}

const api = creaApi(process.env.CORDA_API ?? API_PREDEFINITA, () => stato.token);
const ambienteApp: Ambiente = {
  cartella: cartella(), api, get stato() { return stato; }, salva,
  iracing: { attivo: iracingAttivo, registra: accendiRegistrazione },
  log: (s: string) => console.log(s),
  cambiato: () => aggiorna(),
};
const motore = creaMotore(ambienteApp);
const live = creaLive({
  apri: apriMemoria, invia: (p) => api.live(p), collegata: () => !!stato.token,
  log: (s: string) => console.log(s), cambiato: () => aggiorna(),
});

function vista() {
  const file = Object.values(stato.file).sort((a, b) => b.modificato - a.modificato).slice(0, 20);
  return {
    collegata: !!stato.token, nome: stato.nome, versione: app.getVersion(), cartella: cartella(),
    cartellaMancante: motore.cartellaMancante(), iracing: iracingAttivo(), diretta: live.attiva(),
    file: file.map((f) => ({ nome: f.nome, esito: f.esito, pista: f.pista, auto: f.auto, giri: f.giri, errore: f.errore, quando: f.inviatoIl ?? f.modificato })),
  };
}
function aggiorna() {
  finestra?.webContents.send("stato", vista());
  const inAttesa = Object.values(stato.file).filter((f) => f.esito === "in_attesa").length;
  tray?.setToolTip(!stato.token ? "CORDA Telemetria: da collegare" : inAttesa ? `CORDA Telemetria: ${inAttesa} da inviare` : "CORDA Telemetria: tutto inviato");
}

function apri() {
  if (finestra) { finestra.show(); finestra.focus(); return; }
  finestra = new BrowserWindow({
    width: 460, height: 620, resizable: false, title: "CORDA Telemetria", autoHideMenuBar: true,
    backgroundColor: "#181B20", icon: path.join(__dirname, "..", "ui", "icona.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  finestra.loadFile(path.join(__dirname, "..", "ui", "index.html"));
  // la croce nasconde e basta: l'app continua a lavorare
  finestra.on("close", (e) => { if (!(app as any).inUscita) { e.preventDefault(); finestra?.hide(); } });
  // i collegamenti si aprono nel browser, mai dentro l'app
  finestra.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith(SITO)) shell.openExternal(url); return { action: "deny" }; });
  finestra.webContents.on("will-navigate", (e) => e.preventDefault());
}

ipcMain.handle("vista", () => vista());
ipcMain.handle("collega", async (_e, codice: string) => {
  try {
    const nome = await motore.collega(String(codice).replace(/\D/g, "").slice(0, 6), os.hostname().slice(0, 60) || "PC", app.getVersion());
    return { ok: true, nome };
  } catch (e) {
    const x = e instanceof ErroreApi ? e : null;
    return { ok: false, cosa: x?.cosa ?? "Collegamento non riuscito.", azione: x?.azione ?? "Riprova tra poco." };
  }
});
ipcMain.handle("scollega", async () => { await motore.scollega(); return true; });
ipcMain.handle("riprova", async () => { motore.riprovaOra(); await motore.giro(); return true; });
ipcMain.handle("sito", (_e, percorso: string) => shell.openExternal(SITO + (String(percorso).startsWith("/") ? percorso : "/")));

app.on("second-instance", () => apri());
app.on("window-all-closed", () => { /* resta nell'area di notifica */ });

app.whenReady().then(async () => {
  app.setAppUserModelId("com.cordaracingacademy.telemetria");
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true, args: ["--nascosta"] });
  await caricaStato();
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, "..", "ui", "tray.png")));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Apri CORDA Telemetria", click: apri },
    { label: "Apri il sito CORDA", click: () => shell.openExternal(SITO) },
    { type: "separator" },
    { label: "Esci", click: () => { (app as any).inUscita = true; app.quit(); } },
  ]));
  tray.on("click", apri);
  aggiorna();
  if (!nascosta || !stato.token) apri();
  const ciclo = async () => { await motore.giro().catch((e) => console.error(e)); aggiorna(); };
  void ciclo();
  setInterval(ciclo, OGNI_MS);
  // diretta: lettura 20 volte al secondo, invio ogni secondo
  setInterval(() => { try { live.passo(); } catch (e) { console.error(e); } }, OGNI_LETTURA_MS);
  setInterval(() => { void live.invia(); }, OGNI_INVIO_MS);
});
