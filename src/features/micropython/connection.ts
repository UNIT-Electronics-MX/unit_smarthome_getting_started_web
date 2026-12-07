import { useSyncExternalStore } from "react";
import { encodePython, Repl, type Platform, type ReplPort } from "./repl";

/**
 * Una sola conexión USB por micro para toda la página. Así, al conectar la placa
 * en «Carga el programa» sigue conectada en las pruebas de cada módulo, y cerrar
 * un diálogo no obliga a elegir el puerto otra vez.
 */

const INSTALLED_KEY = "unit-smarthome:micropython";
const NAMES: Record<Platform, string> = { rp2: "RP2040", esp32: "ESP32" };

interface Board {
  session?: Repl;
  port?: ReplPort;
  /** Bibliotecas ya copiadas en esta conexión (nombre → código). */
  copied: Map<string, string>;
  /** Ya se comparó lo que hay en la placa con las bibliotecas de la página. */
  checked?: boolean;
}

export interface BoardsState {
  connected: Record<Platform, boolean>;
  /** MicroPython respondió alguna vez en esta computadora. */
  installed: Record<Platform, boolean>;
  /** Programa de prueba que corre ahora en cada micro (id del programa). */
  running: Record<Platform, string | undefined>;
}

const boards: Record<Platform, Board> = { rp2: { copied: new Map() }, esp32: { copied: new Map() } };
const listeners = new Set<() => void>();
const textListeners = new Set<(board: Platform, text: string) => void>();
const lostListeners = new Set<(board: Platform) => void>();

function loadInstalled(): Record<Platform, boolean> {
  try {
    const saved = JSON.parse(localStorage.getItem(INSTALLED_KEY) ?? "{}") as Partial<Record<Platform, unknown>>;
    return { rp2: saved.rp2 === true, esp32: saved.esp32 === true };
  } catch {
    return { rp2: false, esp32: false };
  }
}

let state: BoardsState = { connected: { rp2: false, esp32: false }, installed: loadInstalled(), running: { rp2: undefined, esp32: undefined } };

function update(next: Partial<BoardsState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function syncConnected() {
  update({
    connected: { rp2: !!boards.rp2.session, esp32: !!boards.esp32.session },
    running: { rp2: boards.rp2.session ? state.running.rp2 : undefined, esp32: boards.esp32.session ? state.running.esp32 : undefined },
  });
}

/** Marca qué programa corre en la placa; `undefined` solo limpia si sigue siendo `program`. */
export function setRunning(board: Platform, program: string | undefined, previous?: string) {
  if (program === undefined && previous !== undefined && state.running[board] !== previous) return;
  update({ running: { ...state.running, [board]: program } });
}

async function sha256(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Una vez por conexión, revisa qué bibliotecas ya están en la placa (por ejemplo,
 * porque se cargó Casa completa) para no volver a copiarlas.
 */
export async function checkInstalledFiles(board: Platform, files: readonly { id: string; file: string; code: string }[]) {
  const current = boards[board];
  if (!current.session || current.checked) return;
  current.checked = true;
  try {
    const names = files.map(({ file }) => file);
    const output = await current.session.query(`import hashlib,binascii
for _n in ${JSON.stringify(names)}:
    try:
        _h=hashlib.sha256()
        with open(_n,'rb') as _f:
            while True:
                _b=_f.read(512)
                if not _b: break
                _h.update(_b)
        print(_n,binascii.hexlify(_h.digest()).decode())
    except OSError:
        print(_n,'-')`);
    const onBoard = new Map(output.trim().split(/\r?\n/).map((line) => line.trim().split(" ") as [string, string]));
    for (const file of files) {
      if (onBoard.get(file.file) === await sha256(encodePython(file.code))) current.copied.set(file.id, file.code);
    }
  } catch {
    // Si la placa no puede calcular el hash, se copian como antes.
  }
}

function markInstalled(board: Platform) {
  if (state.installed[board]) return;
  const installed = { ...state.installed, [board]: true };
  try { localStorage.setItem(INSTALLED_KEY, JSON.stringify(installed)); } catch { /* almacenamiento bloqueado */ }
  update({ installed });
}

export function useBoards() {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, () => state);
}

export const getSession = (board: Platform) => boards[board].session;
export const copiedLibraries = (board: Platform) => boards[board].copied;

/** Recibe el texto que envía la placa mientras corre un programa. */
export function onBoardText(listener: (board: Platform, text: string) => void) {
  textListeners.add(listener);
  return () => { textListeners.delete(listener); };
}

/** Avisa cuando la placa se desconecta sola (cable suelto o reinicio). */
export function onBoardLost(listener: (board: Platform) => void) {
  lostListeners.add(listener);
  return () => { lostListeners.delete(listener); };
}

/** Abre el puerto elegido, comprueba que tenga MicroPython y que sea el micro esperado. */
export async function connectBoard(board: Platform, port: ReplPort) {
  if (boards[board].session) return;
  let target = board;
  const session = new Repl(port, (text) => textListeners.forEach((listener) => listener(target, text)), () => {
    if (boards[target].session !== session) return;
    boards[target] = { copied: new Map() };
    syncConnected();
    lostListeners.forEach((listener) => listener(target));
  });
  let platform: Platform;
  try {
    platform = await session.open();
  } catch (error) {
    throw friendlyError(error);
  }
  target = platform;
  markInstalled(platform);
  if (platform !== board) {
    await session.close();
    throw new Error(`Elegiste el puerto del ${NAMES[platform]}. Vuelve a conectar y elige el del ${NAMES[board]}.`);
  }
  boards[board] = { session, port, copied: new Map() };
  syncConnected();
}

export async function disconnectBoard(board: Platform) {
  const { session } = boards[board];
  boards[board] = { copied: new Map() };
  syncConnected();
  await session?.close();
}

/** Libera el puerto si otra pantalla (por ejemplo, Control de la casa) lo necesita. */
export async function releasePort(port: unknown) {
  for (const board of ["rp2", "esp32"] as const) {
    if (boards[board].port === port) await disconnectBoard(board);
  }
}

/** Traduce los errores del navegador a algo que entienda quien empieza. */
export function friendlyError(error: unknown): Error {
  if (error instanceof DOMException) {
    if (error.name === "InvalidStateError") {
      return new Error("La placa está abierta en otra pantalla o en otra pestaña (por ejemplo, Control de la casa o Thonny). Desconéctala ahí y vuelve a intentar.");
    }
    if (error.name === "NetworkError") {
      return new Error("No se pudo abrir el puerto. Desconecta y vuelve a conectar el cable USB, y cierra otros programas que usen la placa.");
    }
  }
  return error instanceof Error ? error : new Error(String(error));
}

export const NOT_MICROPYTHON = "La placa no responde como MicroPython";

const preparing: Record<Platform, Promise<unknown>> = { rp2: Promise.resolve(), esp32: Promise.resolve() };
const requests: Record<Platform, number> = { rp2: 0, esp32: 0 };

/** Prepara la placa (revisar y copiar archivos) de una en una, aunque se pidan varias pruebas seguidas. */
export function prepareInOrder<T>(board: Platform, action: () => Promise<T>): Promise<T> {
  const result = preparing[board].then(action, action);
  preparing[board] = result.catch(() => {});
  return result;
}

/** Cada clic en «Iniciar prueba» pide un turno; solo arranca la prueba más reciente. */
export const requestRun = (board: Platform) => ++requests[board];
export const isLatestRun = (board: Platform, ticket: number) => requests[board] === ticket;
