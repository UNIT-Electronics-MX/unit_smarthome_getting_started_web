import type { UsbPort } from "./usbPort";

interface WirelessLink {
  send(bytes: Uint8Array): Promise<void>;
  close(): void;
}

function wirelessPort(
  connect: (receive: (bytes: Uint8Array) => void, disconnected: () => void) => Promise<WirelessLink>,
): UsbPort {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let link: WirelessLink | undefined;
  let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
  let cancelled = false;
  let authenticated = false;
  let partial = "";
  let authorize: ((error?: Error) => void) | undefined;

  function disconnected() {
    authorize?.(new Error("El ESP32 cerró la conexión."));
    if (!cancelled) controller?.close();
    cancelled = true;
  }

  function receive(bytes: Uint8Array) {
    if (cancelled) return;
    if (authenticated) {
      controller?.enqueue(bytes);
      return;
    }

    partial += decoder.decode(bytes, { stream: true });
    let end = partial.indexOf("\n");
    while (end >= 0) {
      const line = partial.slice(0, end);
      partial = partial.slice(end + 1);
      try {
        const reply = JSON.parse(line);
        if (reply?.event === "bridge") {
          if (reply.ok === true) {
            authenticated = true;
            authorize?.();
            if (partial) controller?.enqueue(encoder.encode(partial));
          } else {
            const reason = reply.error;
            let message = "El ESP32 rechazó la sesión de control.";
            if (reason === "busy") {
              message = "El ESP32 ya tiene una sesión inalámbrica. Desconéctala antes de abrir otra.";
            } else if (reason === "invalid_key") {
              message = "Este ESP32 todavía pide la antigua clave de control. Copia Control por Wi-Fi desde MicroPython.";
            } else if (reason === "invalid_handshake") {
              message = "El ESP32 rechazó el inicio de sesión. Recarga la web y verifica que el ESP32 esté ejecutando Control por Wi-Fi.";
            } else if (typeof reason === "string") {
              message += ` Código del firmware: ${reason}.`;
            }
            authorize?.(new Error(message));
          }
          partial = "";
          return;
        }
      } catch {
        // El RP2040 también puede emitir mensajes de arranque mientras se conecta.
      }
      end = partial.indexOf("\n");
    }
    if (partial.length > 8192) partial = "";
  }

  const port: UsbPort = {
    readable: null,
    writable: null,
    async open() {
      port.readable = new ReadableStream({
        start(stream) { controller = stream; },
        cancel() { cancelled = true; },
      });
      link = await connect(receive, disconnected);
      const activeLink = link;
      let timeout: number | undefined;
      let retry: number | undefined;
      try {
        if (cancelled) throw new Error("El ESP32 cerró la conexión.");
        await new Promise<void>((resolve, reject) => {
          authorize = (error) => error ? reject(error) : resolve();
          const hello = encoder.encode("\n");
          timeout = window.setTimeout(() => reject(new Error(`El enlace por Wi-Fi abrió, pero el ESP32 no respondió al inicio de sesión. Revisa el monitor serie del ESP32 a 115200 baudios.`)), 8000);
          void activeLink.send(hello).then(() => {
            if (!authenticated && !cancelled && authorize) {
              retry = window.setTimeout(() => {
                if (!authenticated && !cancelled) void activeLink.send(hello).catch(reject);
              }, 2000);
            }
          }, reject);
        });
        if (cancelled) throw new Error("El ESP32 cerró la conexión.");
        port.writable = new WritableStream({ write: (bytes) => activeLink.send(bytes) });
      } catch (error) {
        activeLink.close();
        throw error;
      } finally {
        window.clearTimeout(timeout);
        window.clearTimeout(retry);
        authorize = undefined;
      }
    },
    async setSignals() {},
    async close() { link?.close(); },
  };
  return port;
}

export function wifiPort(address: string): UsbPort {
  const fullUrl = address.includes("://");
  let url: URL;
  try {
    url = new URL(fullUrl ? address : `ws://${address}`);
  } catch {
    throw new Error("Escribe la dirección IP que muestra el programa del ESP32.");
  }
  if (url.protocol !== "ws:" && url.protocol !== "wss:") {
    throw new Error("Escribe una dirección del ESP32 que empiece con ws:// o wss://.");
  }

  if (!fullUrl) {
    if (!url.port) url.port = "81";
    if (url.pathname === "/") url.pathname = "/ws";
  }
  return wirelessPort((receive, disconnected) => new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    function fail() {
      window.clearTimeout(timeout);
      socket.close();
      reject(new Error(`No se pudo abrir ${url.origin}${url.pathname}. Usa la dirección actual del monitor serie del ESP32, conéctate a la misma red y revisa el permiso de red local.`));
    }
    const timeout = window.setTimeout(fail, 5000);
    socket.addEventListener("error", fail, { once: true });
    socket.addEventListener("close", () => {
      fail();
      disconnected();
    }, { once: true });
    socket.addEventListener("message", (event) => {
      if (typeof event.data === "string") receive(encoder.encode(event.data));
    });
    socket.addEventListener("open", () => {
      window.clearTimeout(timeout);
      resolve({
        async send(bytes) {
          if (socket.readyState !== WebSocket.OPEN) throw new Error("La conexión Wi-Fi se cerró.");
          socket.send(decoder.decode(bytes));
        },
        close() { socket.close(); },
      });
    }, { once: true });
  }));
}
