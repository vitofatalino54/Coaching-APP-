/* Dialogo con iRacing tramite le funzioni di Windows previste dall'SDK
   ufficiale (irsdk_defines.h):
   - iRacing è avviato se esiste la sua memoria condivisa;
   - la registrazione dei giri su file (come Alt+L) si accende con il
     messaggio di sistema "IRSDK_BROADCASTMSG", comando TelemCommand/Start.
   L'app legge e basta: non modifica il simulatore. Fuori da Windows (test)
   tutte le funzioni sono innocue. */

const MEMORIA = "Local\\IRSDKMemMapFileName";
const FILE_MAP_READ = 0x0004;
const HWND_BROADCAST = 0xffff;
const BROADCAST_TELEM = 10;   // irsdk_BroadcastTelemCommand
const TELEM_START = 1;        // irsdk_TelemCommand_Start

type Win = {
  apri: (accesso: number, eredita: boolean, nome: string) => unknown;
  chiudi: (h: unknown) => boolean;
  registraMsg: (nome: string) => number;
  inviaNotifica: (hwnd: number, msg: number, w: number, l: number) => boolean;
  mappa: (h: unknown, accesso: number, alto: number, basso: number, quanti: number) => number | bigint;
  smappa: (base: number | bigint) => boolean;
  copia: (dest: Uint8Array, sorgente: number, quanti: number) => void;
};
let win: Win | null | undefined;

function carica(): Win | null {
  if (win !== undefined) return win;
  if (process.platform !== "win32") return (win = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const koffi = require("koffi");
    const k32 = koffi.load("kernel32.dll"), u32 = koffi.load("user32.dll");
    win = {
      apri: k32.func("void* __stdcall OpenFileMappingW(uint32 dwDesiredAccess, bool bInheritHandle, str16 lpName)"),
      chiudi: k32.func("bool __stdcall CloseHandle(void* hObject)"),
      registraMsg: u32.func("uint32 __stdcall RegisterWindowMessageW(str16 lpString)"),
      inviaNotifica: u32.func("bool __stdcall SendNotifyMessageW(uintptr hWnd, uint32 Msg, uintptr wParam, intptr lParam)"),
      // per la diretta: la memoria si legge copiandola in un Buffer (Electron non permette viste dirette)
      mappa: k32.func("uintptr __stdcall MapViewOfFile(void* hFileMappingObject, uint32 dwDesiredAccess, uint32 dwFileOffsetHigh, uint32 dwFileOffsetLow, uintptr dwNumberOfBytesToMap)"),
      smappa: k32.func("bool __stdcall UnmapViewOfFile(uintptr lpBaseAddress)"),
      copia: k32.func("void __stdcall RtlMoveMemory(_Out_ void *Destination, uintptr Source, uintptr Length)"),
    };
  } catch {
    win = null;
  }
  return win;
}

/* iRacing è aperto? */
export function iracingAttivo(): boolean {
  const w = carica(); if (!w) return false;
  const h = w.apri(FILE_MAP_READ, false, MEMORIA);
  if (!h) return false;
  w.chiudi(h);
  return true;
}

/* Chiede a iRacing di registrare i giri su file. Se sta già registrando
   non cambia nulla. */
export function accendiRegistrazione(): boolean {
  const w = carica(); if (!w) return false;
  const msg = w.registraMsg("IRSDK_BROADCASTMSG");
  if (!msg) return false;
  return w.inviaNotifica(HWND_BROADCAST, msg, BROADCAST_TELEM | (TELEM_START << 16), 0);
}

/* La memoria condivisa di iRacing in sola lettura, per la diretta.
   null se iRacing non è aperto. */
export function apriMemoria(): import("./live.js").Sorgente | null {
  const w = carica(); if (!w) return null;
  const h = w.apri(FILE_MAP_READ, false, MEMORIA);
  if (!h) return null;
  const base = w.mappa(h, FILE_MAP_READ, 0, 0, 0);
  if (!base) { w.chiudi(h); return null; }
  const b = Number(base);
  return {
    leggi(pos, lung) {
      if (pos < 0 || lung <= 0 || lung > 8 << 20) return null;
      const out = new Uint8Array(lung);
      w.copia(out, b + pos, lung);
      return out;
    },
    chiudi() { w.smappa(base); w.chiudi(h); },
  };
}
