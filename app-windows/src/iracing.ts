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
