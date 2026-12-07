/** Sesión con MicroPython por Web Serial. Usa el raw REPL, igual que `mpremote`. */
export interface ReplPort {
  readonly readable: ReadableStream<Uint8Array> | null;
  readonly writable: WritableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  setSignals(signals: { dataTerminalReady?: boolean; requestToSend?: boolean }): Promise<void>;
  getInfo(): { usbVendorId?: number };
}

export type Platform = "rp2" | "esp32";

export function encodePython(code: string) {
  return new TextEncoder().encode(code.replace(/\r\n/g, "\n"));
}

const RASPBERRY_PI = 0x2e8a;
const RAW_PROMPT = "raw REPL; CTRL-B to exit\r\n>";
const FILE_CHUNK = 384;
// El ESP32 recibe por una UART con un búfer de 256 bytes.
const WRITE_CHUNK = 128;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class Repl {
  private readonly port: ReplPort;
  private readonly onText: (text: string) => void;
  private readonly onClose: () => void;
  private reader?: ReadableStreamDefaultReader<Uint8Array>;
  private writer?: WritableStreamDefaultWriter<Uint8Array>;
  private reading?: Promise<void>;
  private buffer = "";
  private wake?: () => void;
  private closed = false;
  /** El programa de la placa corre por su cuenta y todo lo recibido es texto para la consola. */
  private free = false;
  /** Cola de operaciones: la placa atiende una sola a la vez, aunque la pidan varios paneles. */
  private queue: Promise<unknown> = Promise.resolve();
  private active?: Promise<unknown>;
  /** Hay un programa de `run` corriendo; `stop` lo interrumpe. */
  running = false;

  constructor(port: ReplPort, onText: (text: string) => void, onClose: () => void) {
    this.port = port;
    this.onText = onText;
    this.onClose = onClose;
  }

  /** Abre el puerto, detiene el programa en curso e identifica el micro. */
  async open(): Promise<Platform> {
    await this.port.open({ baudRate: 115200 });
    try {
      // El USB nativo del RP2040 solo envía datos con DTR activo. En el ESP32 esas líneas lo reinician.
      if (this.port.getInfo().usbVendorId === RASPBERRY_PI) await this.port.setSignals({ dataTerminalReady: true });
      if (!this.port.readable || !this.port.writable) throw new Error("El puerto no permite leer y escribir.");
      this.reader = this.port.readable.getReader();
      this.writer = this.port.writable.getWriter();
      this.reading = this.read(this.reader);
      await this.enter();
      const platform = (await this.exec("import sys\nprint(sys.platform)")).trim();
      if (platform !== "rp2" && platform !== "esp32") throw new Error(`Esta placa no es de la casa (${platform}).`);
      return platform;
    } catch (error) {
      this.free = true; // No envía un reinicio a una placa sin MicroPython.
      await this.close();
      throw error;
    }
  }

  private async read(reader: ReadableStreamDefaultReader<Uint8Array>) {
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const text = decoder.decode(value, { stream: true });
        if (this.free) this.onText(text);
        else this.buffer += text;
        this.wake?.();
      }
    } catch {
      // El cable se desconectó o la placa se reinició.
    }
    const lost = !this.closed;
    this.closed = true;
    this.wake?.();
    if (lost) void this.release().then(this.onClose);
  }

  /** Texto recibido antes de `marker`. Con `live`, lo entrega a la consola conforme llega. */
  private async until(marker: string, timeout: number, live = false): Promise<string> {
    const limit = Date.now() + timeout;
    let seen = "";
    for (;;) {
      const at = this.buffer.indexOf(marker);
      const end = at >= 0 ? at : live ? this.buffer.length : 0;
      const text = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(at >= 0 ? at + marker.length : end);
      if (live && text) this.onText(text);
      else seen += text;
      if (at >= 0) return seen;
      if (this.closed) throw new Error("Se perdió la conexión con la placa.");
      const left = limit - Date.now();
      if (left <= 0) throw new Error("La placa no respondió a tiempo.");
      await new Promise<void>((resolve) => {
        const timer = Number.isFinite(left) ? setTimeout(resolve, left) : undefined;
        this.wake = () => { clearTimeout(timer); resolve(); };
      });
    }
  }

  private async write(text: string) {
    const bytes = new TextEncoder().encode(text);
    for (let at = 0; at < bytes.length; at += WRITE_CHUNK) {
      if (this.closed || !this.writer) throw new Error("La placa está desconectada.");
      await this.writer.write(bytes.slice(at, at + WRITE_CHUNK));
      if (at + WRITE_CHUNK < bytes.length) await sleep(10);
    }
  }

  private async enter() {
    this.free = false;
    // Al abrir el puerto, el ESP32 puede estar reiniciando. Por eso se intenta varias veces.
    for (let attempt = 0; attempt < 4; attempt++) {
      await this.write("\r\x03\x03");
      await sleep(150);
      this.buffer = "";
      await this.write("\r\x01");
      try {
        await this.until(RAW_PROMPT, 1200);
        return;
      } catch (error) {
        if (this.closed) throw error;
      }
    }
    throw new Error("La placa no responde como MicroPython. Instálalo primero y vuelve a conectar.");
  }

  private async exec(code: string, live = false): Promise<string> {
    await this.write(`${code}\x04`);
    await this.until("OK", 5000);
    const output = await this.until("\x04", live ? Infinity : 10000, live);
    const error = await this.until("\x04", 5000);
    await this.until(">", 5000);
    if (error.includes("KeyboardInterrupt")) return output;
    if (error) throw new Error(error.trim());
    return output;
  }

  /** Espera su turno y ejecuta `action` sin que otra operación se cruce con ella. */
  private exclusive<T>(action: () => Promise<T>): Promise<T> {
    const result = this.queue.then(() => {
      this.active = result;
      return action();
    }, () => {
      this.active = result;
      return action();
    });
    this.queue = result.catch(() => {});
    return result;
  }

  /** Ejecuta un programa sin guardarlo. Termina cuando acaba el programa o al llamar a `stop`. */
  run(code: string) {
    return this.exclusive(async () => {
      if (this.free) await this.enter();
      this.running = true;
      try {
        await this.exec(code.replace(/\r\n/g, "\n"), true);
      } finally {
        this.running = false;
      }
    });
  }

  /** Ejecuta código corto y devuelve lo que imprime. */
  query(code: string) {
    return this.exclusive(async () => {
      if (this.free) await this.enter();
      return this.exec(code);
    });
  }

  /** Interrumpe el programa en curso y espera a que la placa quede libre. */
  async stop() {
    if (this.running) {
      const current = this.active;
      await this.write("\x03");
      await current?.catch(() => {});
      return;
    }
    await this.exclusive(async () => { if (this.free) await this.enter(); });
  }

  /** Copia un archivo a la placa. Lo escribe aparte y lo renombra al final para no dejarlo a medias. */
  copy(name: string, bytes: Uint8Array, onProgress?: (written: number) => void) {
    return this.exclusive(() => this.copyNow(name, bytes, onProgress));
  }

  private async copyNow(name: string, bytes: Uint8Array, onProgress?: (written: number) => void) {
    if (!/^[a-z_][a-z0-9_]*\.py$/i.test(name)) throw new Error("Nombre de archivo no válido.");
    if (this.free) await this.enter();
    await this.exec("import os,sys\nfrom binascii import a2b_base64 as _b\n_f=open('copia.tmp','wb')");
    for (let at = 0; at < bytes.length; at += FILE_CHUNK) {
      const part = btoa(String.fromCharCode(...bytes.subarray(at, at + FILE_CHUNK)));
      await this.exec(`_f.write(_b(b'${part}'))`);
      onProgress?.(Math.min(at + FILE_CHUNK, bytes.length));
    }
    await this.exec(`_f.close()
if os.stat('copia.tmp')[6]!=${bytes.length}: raise OSError('copia incompleta')
try: os.remove('${name}')
except OSError: pass
os.rename('copia.tmp','${name}')
sys.modules.pop('${name.slice(0, -3)}',None)`);
  }

  /** Reinicia MicroPython. Si la placa tiene main.py, lo arranca. */
  restart() {
    return this.exclusive(async () => {
      if (this.free) await this.enter();
      this.free = true;
      await this.write("\x02\x04");
    });
  }

  /** Cierra el puerto y deja corriendo el programa guardado en la placa. */
  async close() {
    if (this.closed) return this.release();
    if (!this.free) {
      await this.write("\x03\x03").catch(() => {});
      await sleep(200);
      await this.write("\x02\x04").catch(() => {});
      await sleep(50);
    }
    this.closed = true;
    this.wake?.();
    await this.release();
  }

  private async release() {
    await this.reader?.cancel().catch(() => {});
    await this.reading;
    this.reader?.releaseLock();
    this.writer?.releaseLock();
    this.reader = this.writer = undefined;
    await this.port.close().catch(() => {});
  }
}
