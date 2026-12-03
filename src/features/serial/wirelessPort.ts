import type { UsbPort } from "./usbPort";

const SERVICE = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
const RX = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
const TX = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";
const WIFI_SETUP = "6e400004-b5a3-f393-e0a9-e50e24dcca9e";
const BLE_WRITE_SIZE = 20;

interface GattCharacteristic extends EventTarget {
  value?: DataView;
  startNotifications(): Promise<unknown>;
  writeValueWithResponse(bytes: Uint8Array<ArrayBuffer>): Promise<void>;
}

interface BluetoothDevice extends EventTarget {
  gatt?: {
    connect(): Promise<{
      getPrimaryService(uuid: string): Promise<{
        getCharacteristic(uuid: string): Promise<GattCharacteristic>;
      }>;
    }>;
    disconnect(): void;
  };
}

export type BluetoothNavigator = Navigator & {
  bluetooth?: {
    requestDevice(options: { filters: { services: string[] }[] }): Promise<BluetoothDevice>;
  };
};

interface WirelessLink {
  send(bytes: Uint8Array): Promise<void>;
  writeWifiSetup?(bytes: Uint8Array): Promise<void>;
  close(): void;
}

export type WirelessPort = UsbPort & {
  writeWifiSetup?(bytes: Uint8Array): Promise<void>;
};

function wirelessPort(
  transport: "Wi-Fi" | "Bluetooth LE",
  connect: (receive: (bytes: Uint8Array) => void, disconnected: () => void) => Promise<WirelessLink>,
): WirelessPort {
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
              message = "El ESP32 ya tiene una sesión inalámbrica. Desconéctala antes de cambiar entre Wi-Fi y Bluetooth.";
            } else if (reason === "invalid_key") {
              message = "Este ESP32 todavía pide la antigua clave de control. Carga SmartHome_ESP32.ino actualizado para conectar sin clave.";
            } else if (reason === "invalid_handshake") {
              message = "El ESP32 rechazó el inicio de sesión. Recarga la web y verifica que el ESP32 tenga el sketch actualizado.";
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

  const port: WirelessPort = {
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
          timeout = window.setTimeout(() => reject(new Error(`El enlace por ${transport} abrió, pero el ESP32 no respondió al inicio de sesión. Revisa el monitor serie del ESP32 a 115200 baudios.`)), 8000);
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
        port.writeWifiSetup = activeLink.writeWifiSetup;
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
    throw new Error("Escribe la dirección IP que muestra la OLED del ESP32.");
  }
  if (url.protocol !== "ws:" && url.protocol !== "wss:") {
    throw new Error("Escribe una dirección del ESP32 que empiece con ws:// o wss://.");
  }

  if (!fullUrl) {
    if (!url.port) url.port = "81";
    if (url.pathname === "/") url.pathname = "/ws";
  }
  return wirelessPort("Wi-Fi", (receive, disconnected) => new Promise((resolve, reject) => {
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

export async function requestBluetoothPort(
  bluetooth: NonNullable<BluetoothNavigator["bluetooth"]>,
): Promise<WirelessPort> {
  const device = await bluetooth.requestDevice({ filters: [{ services: [SERVICE] }] });
  return wirelessPort("Bluetooth LE", async (receive, disconnected) => {
    const gatt = device.gatt;
    if (!gatt) throw new Error("El dispositivo Bluetooth no ofrece GATT.");
    let tx: GattCharacteristic | undefined;
    function onValue() {
      const value = tx?.value;
      if (value) receive(new Uint8Array(value.buffer, value.byteOffset, value.byteLength).slice());
    }
    function cleanup() {
      tx?.removeEventListener("characteristicvaluechanged", onValue);
      device.removeEventListener("gattserverdisconnected", onDisconnect);
      gatt?.disconnect();
    }
    function onDisconnect() {
      cleanup();
      disconnected();
    }
    device.addEventListener("gattserverdisconnected", onDisconnect);
    let stage = "abrir la conexión GATT";
    try {
      const server = await gatt.connect();
      stage = "encontrar el servicio de UNIT Smart Home";
      const service = await server.getPrimaryService(SERVICE);
      const rx = await service.getCharacteristic(RX);
      tx = await service.getCharacteristic(TX);
      stage = "activar las respuestas del ESP32";
      tx.addEventListener("characteristicvaluechanged", onValue);
      await tx.startNotifications();
      let pendingWrite = Promise.resolve();
      function queueWrite(write: () => Promise<void>) {
        const result = pendingWrite.then(write);
        pendingWrite = result.catch(() => {});
        return result;
      }
      async function writeChunks(input: GattCharacteristic, bytes: Uint8Array) {
        for (let offset = 0; offset < bytes.length; offset += BLE_WRITE_SIZE) {
          await input.writeValueWithResponse(bytes.slice(offset, offset + BLE_WRITE_SIZE));
        }
      }
      return {
        send(bytes) {
          return queueWrite(() => writeChunks(rx, bytes));
        },
        writeWifiSetup(bytes) {
          return queueWrite(async () => {
            const input = await service.getCharacteristic(WIFI_SETUP).catch(() => {
              throw new Error("El ESP32 no ofrece la configuración Wi-Fi por Bluetooth. Carga el sketch actualizado.");
            });
            await input.writeValueWithResponse(new Uint8Array([0x21])); // '!' descarta un envío anterior incompleto.
            await writeChunks(input, bytes);
          });
        },
        close: cleanup,
      };
    } catch (error) {
      cleanup();
      throw new Error(`Bluetooth LE no pudo ${stage}. ${error instanceof Error ? error.message : ""}`.trim());
    }
  });
}
