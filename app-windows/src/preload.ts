/* Ponte tra la finestra e l'app: la pagina può fare solo queste cose. */
import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("corda", {
  vista: () => ipcRenderer.invoke("vista"),
  collega: (codice: string) => ipcRenderer.invoke("collega", codice),
  scollega: () => ipcRenderer.invoke("scollega"),
  riprova: () => ipcRenderer.invoke("riprova"),
  sito: (percorso: string) => ipcRenderer.invoke("sito", percorso),
  suStato: (f: (v: unknown) => void) => { ipcRenderer.on("stato", (_e, v) => f(v)); },
});
