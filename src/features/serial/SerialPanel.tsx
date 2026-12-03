import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import s from "./SerialPanel.module.css";
import { AccessPanel, type Card, type AccessAttempt, type DoorMovement } from "./AccessPanel";
import { DeviceIcon } from "./DeviceIcon";
import { EnvironmentCharts, type EnvironmentSample } from "./EnvironmentCharts";
import { HouseView, type LampColors } from "./HouseView";
import type { SerialNavigator, UsbPort } from "./usbPort";
import { requestBluetoothPort, wifiPort, type BluetoothNavigator, type WirelessPort } from "./wirelessPort";
import { AssemblyTests } from "./AssemblyTests";
import type { ModuleId } from "@/content/kit";

type Transport = "Web Serial" | "Wi-Fi" | "Bluetooth LE";
const UART_WAIT_NOTICE = "El ESP32 está conectado, pero el RP2040 aún no responde por UART. Comprueba que tenga SmartHome_RP2040 cargado.";
type Session = {
  closing: boolean;
  rebooting?: boolean;
  wireless: boolean;
  replyReceived?: boolean;
  assemblyReady?: boolean;
  assemblyModeCheck?: boolean;
  openFullDemo?: boolean;
  helpRequest?: number;
  helpTimeout?: number;
  quietUnsupported?: Set<number>;
  pendingCommands?: Set<number>;
  fanRequest?: { id: number; timeout: number };
  wifiSetupTimeout?: number;
  writeWifiSetup?: WirelessPort["writeWifiSetup"];
  reader?: ReadableStreamDefaultReader<Uint8Array>;
  writer?: WritableStreamDefaultWriter<Uint8Array>;
};

const LIGHT_ZONES = [
  { id: "inside", label: "Interior" },
  { id: "door", label: "Puerta" },
  { id: "back", label: "Trasero" },
] as const;

const VIEWS = [
  { id: "basic", label: "Monitor básico" },
  { id: "access", label: "Accesos" },
  { id: "serial", label: "Serie" },
] as const;
const ADVANCED_VIEWS = [
  { id: "lights", label: "Lámparas RGB" },
  { id: "equipment", label: "Equipos" },
  { id: "environment", label: "Entorno" },
] as const;
type View = (typeof VIEWS)[number]["id"] | (typeof ADVANCED_VIEWS)[number]["id"];

const CHANNELS = [
  { label: "Rojo", color: "#c52b33", shift: 16 },
  { label: "Verde", color: "#167444", shift: 8 },
  { label: "Azul", color: "#2064d4", shift: 0 },
] as const;

type Zone = (typeof LIGHT_ZONES)[number]["id"];

const SERIAL_EXAMPLES = [
  { label: "Estado de la casa", payload: { cmd: "status.get" } },
  { label: "Leer sensores", payload: { cmd: "sensors.get" } },
  { label: "Lecturas continuas", payload: { cmd: "sensors.stream", enabled: true } },
  { label: "Lista de tarjetas", payload: { cmd: "cards.list" } },
  { label: "Modo oscuridad", payload: { cmd: "lights.set", target: "exterior", mode: "auto" } },
  { label: "Ayuda del RP2040", payload: { cmd: "serial.help" } },
  { label: "Reiniciar RP2040", payload: { cmd: "system.reboot" } },
] as const;

const SENSOR_LABELS = {
  humidity_pct: "Humedad",
  ldr: "Fotoresistor",
  flame: "Flama",
  touch: "Toque",
} as const;

function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" ? value as Record<string, unknown> : undefined;
}

function sensorValue(key: keyof typeof SENSOR_LABELS, value: unknown) {
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value !== "number") return "—";
  const unit = key === "humidity_pct" ? " %" : "";
  return value.toLocaleString("es") + unit;
}

/** Marca el estado actual y envía el contrario al pulsarlo. Sin lectura, ninguna opción queda marcada. */
function StateSwitch({ label, on, labels, onChange }: {
  label: string;
  on: boolean | undefined;
  labels: readonly [on: string, off: string];
  onChange: (on: boolean) => void;
}) {
  return (
    <div className={s.switch} role="group" aria-label={label}>
      <button type="button" data-on aria-pressed={on === true} onClick={() => onChange(true)}>{labels[0]}</button>
      <button type="button" aria-pressed={on === false} onClick={() => onChange(false)}>{labels[1]}</button>
    </div>
  );
}

function stop(session: Session) {
  session.closing = true;
  void session.reader?.cancel().catch(() => {});
}

export function SerialPanel({ assembly }: { assembly?: { modules: readonly ModuleId[]; finish: boolean; available?: boolean; connectionTarget: HTMLElement | null } } = {}) {
  const { serial, bluetooth } = navigator as SerialNavigator & BluetoothNavigator;
  const sessionRef = useRef<Session | null>(null);
  const logRef = useRef<HTMLPreElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);
  const previousTouch = useRef<boolean | undefined>(undefined);
  const [phase, setPhase] = useState<"idle" | "opening" | "open" | "closing">("idle");
  const [transport, setTransport] = useState<Transport>();
  const [wireless, setWireless] = useState<"Wi-Fi" | "Bluetooth LE">("Wi-Fi");
  const [address, setAddress] = useState("");
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [showWifiPassword, setShowWifiPassword] = useState(false);
  const [wifiSetupPending, setWifiSetupPending] = useState(false);
  const [wifiSetupMessage, setWifiSetupMessage] = useState("");
  const [showWifiSetup, setShowWifiSetup] = useState(false);
  const [fanSpeed, setFanSpeed] = useState<number>();
  const [fan, setFan] = useState<{ pwm?: number; target?: number; configured?: number }>({});
  const [notice, setNotice] = useState("");
  const [firmwareInfo, setFirmwareInfo] = useState("");
  const [assemblyReadings, setAssemblyReadings] = useState<Record<string, unknown>>();
  const [assemblyMode, setAssemblyMode] = useState<boolean>();
  const [lines, setLines] = useState<string[]>([]);
  const [sensors, setSensors] = useState<Record<string, unknown>>({});
  const [history, setHistory] = useState<EnvironmentSample[]>([]);
  const [drafts, setDrafts] = useState<Partial<Record<Zone, number>>>({});
  const [view, setView] = useState<View>("basic");
  const [oledMessage, setOledMessage] = useState("");
  const [lights, setLights] = useState<Record<string, unknown>>({});
  const [lastTouch, setLastTouch] = useState<string>();
  const [cards, setCards] = useState<Card[]>();
  const [attempts, setAttempts] = useState<AccessAttempt[]>();
  const [door, setDoor] = useState<boolean>();
  const [movements, setMovements] = useState<DoorMovement[]>([]);
  const [connectionNumber, setConnectionNumber] = useState(0);
  const [seconds, setSeconds] = useState("5");
  const [target, setTarget] = useState<Zone>("inside");
  const [command, setCommand] = useState("");
  const [oled, setOled] = useState("");
  const duration = Number(seconds);
  const durationValid = Number.isInteger(duration) && duration >= 1 && duration <= 30;
  const connected = phase === "open";
  const bluetoothConnected = connected && transport === "Bluetooth LE";
  const oledText = oledMessage.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const speed = fanSpeed ?? fan.configured ?? 60;
  const currentLightMode = lights[target];
  const currentLightColor = object(lights.rgb)?.[target];
  const savedColor = typeof currentLightColor === "string" && /^#[0-9a-f]{6}$/i.test(currentLightColor)
    ? Number.parseInt(currentLightColor.slice(1), 16) : 0xffaa55;
  const rgb = drafts[target] ?? savedColor;
  const preview = `#${rgb.toString(16).padStart(6, "0")}`;
  const lightModes: Record<string, string> = { off: "Apagada", white: "Blanca", warm: "Cálida",
    auto: "Automática", indicator: "Indicador", rainbow: "Arcoíris", on: "Encendida", rgb: "Color fijo" };

  const lampMask = connected && typeof sensors.lamps === "number" ? sensors.lamps : undefined;
  const lampColors: LampColors = {};
  LIGHT_ZONES.forEach(({ id }, index) => {
    if (!((lampMask ?? 0) & (1 << index))) return;
    const color = object(lights.rgb)?.[id];
    lampColors[id] = lights[id] === "rgb" && typeof color === "string" ? color : "#ffd470";
  });
  const fanTarget = fan.target ?? fan.pwm;
  const lastAttempt = attempts?.[0];
  const house = (
    <HouseView live={connected} lamps={lampColors} dark={sensors.dark === true} rain={sensors.rain === true}
      flame={sensors.flame === true} doorOpen={connected && door === true} fanPct={connected ? fan.pwm ?? 0 : 0} />
  );

  useEffect(() => () => {
    const session = sessionRef.current;
    sessionRef.current = null;
    if (session) stop(session);
  }, []);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [lines, view]);

  function receive(line: string) {
    if (!assembly) setLines((previous) => [...previous.slice(-199), line]);
    let message: Record<string, unknown> | undefined;
    try {
      message = object(JSON.parse(line));
    } catch {
      return;
    }
    if (!message) return;
    const activeSession = sessionRef.current;
    if (assembly && message.event === "response") {
      if (activeSession) activeSession.replyReceived = true;
      if (message.cmd === "assembly.mode") {
        const mode = object(message.data)?.active;
        if (message.ok === true && typeof mode === "boolean") setAssemblyMode(mode);
        else if (message.error === "unknown_cmd" || message.error === "assembly_mode") {
          void send({ cmd: "assembly.get" }, false);
        }
      } else if (message.cmd === "assembly.start") {
        if (activeSession && message.ok === true) {
          activeSession.assemblyReady = true;
          void send({ cmd: "assembly.get" }, false);
        } else {
          setNotice(message.error === "assembly_storage_error"
            ? "El RP2040 no pudo guardar el modo de pruebas."
            : "Carga SmartHome_RP2040.ino actualizado y vuelve a conectar el RP2040.");
        }
      } else if (message.cmd === "assembly.finish" && message.ok === true && activeSession) {
        activeSession.rebooting = object(message.data)?.rebooting !== false;
        activeSession.openFullDemo = true;
        stop(activeSession);
      } else if (message.cmd === "assembly.get") {
        if (activeSession?.assemblyModeCheck) {
          if (message.ok === true) setAssemblyMode(true);
          else if (message.error === "unknown_cmd") void send({ cmd: "status.get" }, false);
          return;
        }
        if (message.ok === true) {
          setAssemblyReadings(object(message.data));
        } else {
          setNotice("El RP2040 no pudo leer los componentes. Desconecta y vuelve a conectar el panel de pruebas.");
        }
      } else if (message.cmd === "status.get" && activeSession?.assemblyModeCheck && message.ok === true) {
        setAssemblyMode(false);
      } else {
        setNotice(message.ok === true ? "Prueba enviada al RP2040." : `El RP2040 no pudo iniciar la prueba (${String(message.error)}).`);
      }
      return;
    }
    if (message.event === "wifi.network" && activeSession?.writeWifiSetup &&
        typeof message.ssid_hex === "string" && /^(?:[0-9a-f]{2}){0,32}$/.test(message.ssid_hex)) {
      const name = new TextDecoder().decode(Uint8Array.from(message.ssid_hex.match(/../g) ?? [],
        (byte) => Number.parseInt(byte, 16)));
      setWifiSsid((draft) => draft || name);
      if (activeSession.wifiSetupTimeout === undefined) {
        if (typeof message.ip === "string" && message.ip !== "0.0.0.0" && /^\d+(\.\d+){3}$/.test(message.ip)) {
          setAddress(message.ip);
          setWireless("Wi-Fi");
          setWifiSetupMessage("");
        } else {
          setWifiSetupMessage(name ? "La red guardada no tiene conexión. Corrige el nombre o ingresa de nuevo la contraseña." : "El ESP32 todavía no tiene una red guardada.");
        }
      }
    }
    if (message.event === "wifi.setup" && activeSession?.wifiSetupTimeout !== undefined) {
      window.clearTimeout(activeSession.wifiSetupTimeout);
      activeSession.wifiSetupTimeout = undefined;
      setWifiSetupPending(false);
      if (message.status === "connected" && typeof message.ip === "string" && /^\d+(\.\d+){3}$/.test(message.ip)) {
        setAddress(message.ip);
        setWireless("Wi-Fi");
        setWifiSetupMessage("");
      } else {
        setWifiSetupMessage(message.status === "failed"
          ? "El ESP32 no pudo conectarse. Revisa el nombre y la contraseña de la red de 2,4 GHz."
          : message.status === "busy"
            ? "El ESP32 ya está probando una red. Espera unos segundos y vuelve a intentarlo."
            : "El ESP32 no pudo guardar esta configuración Wi-Fi.");
      }
    }
    if (activeSession && (message.event === "response" || message.event === "startup")) {
      activeSession.replyReceived = true;
      setNotice((previous) => previous === UART_WAIT_NOTICE ? "" : previous);
    }
    if (message.event === "startup") {
      const state = object(message.modules)?.oled;
      if (typeof state === "string") setOled(state);
      if (message.status === "halted") setNotice("El firmware se detuvo durante el arranque.");
    }
    if (message.event === "log" && typeof message.message === "string") {
      if (message.message === "Puerta abierta" || message.message === "Puerta cerrada") {
        const open = message.message === "Puerta abierta";
        const time = new Date().toLocaleTimeString("es");
        setDoor(open);
        setMovements((previous) => [{ open, time }, ...previous.slice(0, 11)]);
      }
      if (/ACCESO (PERMITIDO|DENEGADO)/.test(message.message)) void send({ cmd: "access.log" });
    }
    if (message.event === "response") {
      const id = typeof message.id === "number" ? message.id : undefined;
      const quietUnsupported = id !== undefined && activeSession?.quietUnsupported?.delete(id);
      const requested = id !== undefined && activeSession?.pendingCommands?.delete(id);
      if (activeSession && id !== undefined && id === activeSession.helpRequest) {
        const commands = object(message.data)?.commands;
        startTelemetry(activeSession, message.ok === true && Array.isArray(commands) ? commands : undefined);
        return;
      }
      const fanRequest = activeSession?.fanRequest;
      if (activeSession && fanRequest && message.id === fanRequest.id) {
        window.clearTimeout(fanRequest.timeout);
        activeSession.fanRequest = undefined;
      }
      if (message.ok === false) {
        const error = message.error;
        if (error === "unknown_cmd" && (quietUnsupported || !requested)) return;
        const rejectedCommand = typeof message.cmd === "string" ? message.cmd : undefined;
        const errors: Record<string, string> = {
          unknown_cmd: rejectedCommand
            ? `El RP2040 no reconoce el comando ${rejectedCommand}. Consulta «Ayuda del RP2040» en Serie.`
            : "El RP2040 no reconoce el comando. Consulta el registro en Serie.",
          assembly_mode: "El RP2040 sigue en modo de armado. Abre Enciende y prueba para terminar las pruebas.",
          card_editor_busy: "Cierra la edición de tarjetas en la pantalla OLED y vuelve a intentarlo.",
          fan_editor_busy: "Sal del ajuste de velocidad del ventilador en la OLED y vuelve a intentarlo.",
          boot_halted: "El firmware se detuvo al arrancar. El comando de reinicio sigue disponible.",
          alarm_active: "La alarma está activa. El cambio solicitado está bloqueado.",
          pca9685_init_failed: "El RP2040 registró un fallo al iniciar el PCA9685. Revisa el arranque del controlador.",
          pca9685_no_response: "El PCA9685 no respondió. Revisa su alimentación y el enlace I²C.",
        };
        const detail = typeof error === "string" && Object.hasOwn(errors, error) ? errors[error] : undefined;
        setNotice(detail ?? `Respuesta del RP2040: ${String(error)}.`);
      } else if (message.ok === true && message.cmd === "oled.message") {
        setNotice("Mensaje enviado a la OLED.");
      } else if (message.cmd === "oled.test" || message.cmd === "led.test") {
        setNotice(message.cmd === "oled.test" ? "Prueba de OLED iniciada." : "Prueba de NeoPixel iniciada.");
      } else if (message.ok === true && message.cmd === "ldr.defaults") {
        void send({ cmd: "status.get" }, false);
        setNotice("Rango de fábrica restaurado. Puerta y Trasero en automático.");
      } else if (message.ok === true && message.cmd === "fan.set") {
        const target = object(message.data)?.fan_target_pct;
        setNotice(typeof target !== "number" ? "Ajuste del ventilador recibido."
          : target === 0 ? "Ventilador apagado o en rampa de paro." : `Objetivo del ventilador: ${target} %.`);
      } else if (message.cmd === "lights.set" || message.cmd === "lights.rgb") {
        void send({ cmd: "status.get" }, false);
        setNotice("Ajuste de iluminación aplicado.");
      } else if (message.ok === true && message.cmd === "cards.list" && Array.isArray(message.data)) {
        const list = message.data.filter((entry): entry is Card => {
          const card = object(entry);
          return typeof card?.uid === "string" && typeof card.name === "string" && typeof card.enabled === "boolean";
        });
        setCards(list);
      } else if (message.ok === true && message.cmd === "access.log" && Array.isArray(message.data)) {
        const log = message.data.filter((entry): entry is AccessAttempt => {
          const attempt = object(entry);
          return typeof attempt?.uid === "string" && typeof attempt.name === "string"
            && typeof attempt.granted === "boolean" && typeof attempt.uptime_ms === "number";
        });
        setAttempts(log);
      } else if (message.ok === true && message.cmd === "system.reboot") {
        const current = sessionRef.current;
        if (current) {
          current.rebooting = true;
          if (current.wireless) stop(current);
        }
        setNotice("Reiniciando RP2040. Vuelve a conectarlo cuando aparezca.");
      } else if (message.ok === true && (message.cmd === "cards.add" || message.cmd === "cards.update" || message.cmd === "cards.delete")) {
        void send({ cmd: "cards.list" }, false);
        setNotice("Usuarios RFID actualizados.");
      } else if (message.cmd === "diagnostic.stop") {
        setNotice("Pruebas detenidas.");
      }
    }
    const data = object(message.data);
    if (message.ok === true && message.cmd === "status.get") {
      if (typeof data?.firmware === "string" && typeof data.protocol === "number") {
        setFirmwareInfo(`${data.firmware} · protocolo ${data.protocol}`);
      }
      const currentLights = object(data?.lights);
      if (currentLights) setLights(currentLights);
    }
    if (typeof data?.door_open === "boolean") setDoor(data.door_open);
    if (data && (typeof data.fan_pct === "number" || typeof data.fan_speed_setting_pct === "number")) {
      setFan({
        pwm: typeof data.fan_pct === "number" ? data.fan_pct : undefined,
        target: typeof data.fan_target_pct === "number" ? data.fan_target_pct : undefined,
        configured: typeof data.fan_speed_setting_pct === "number" ? data.fan_speed_setting_pct : undefined,
      });
    }
    if (data && (message.event === "sensors" || (message.ok === true && message.cmd === "sensors.get"))) {
      if (typeof data.touch === "boolean") {
        if (data.touch && previousTouch.current !== true) {
          setLastTouch(new Date().toLocaleTimeString("es"));
        }
        previousTouch.current = data.touch;
      }
      setSensors(data);
      const time = performance.now();
      const sample = {
        time,
        temperature: typeof data.temperature_c === "number" && Number.isFinite(data.temperature_c) ? data.temperature_c : null,
        dark: typeof data.dark === "boolean" ? data.dark : null,
        rain: typeof data.rain === "boolean" ? data.rain : null,
      };
      setHistory((previous) => [
        ...previous.filter((point) => point.time >= time - 120000).slice(-499),
        sample,
      ]);
    }
  }

  function startTelemetry(session: Session, supported?: unknown[]) {
    if (sessionRef.current !== session || session.closing) return;
    window.clearTimeout(session.helpTimeout);
    session.helpRequest = undefined;
    for (const request of [{ cmd: "sensors.stream", enabled: true }, { cmd: "cards.list" }, { cmd: "access.log" }]) {
      if (!supported || supported.includes(request.cmd)) void send(request, false, "optional");
    }
  }

  async function connect(method: Transport, requestPort: () => Promise<UsbPort>) {
    if (sessionRef.current) return;
    const session: Session = { closing: false, wireless: method === "Wi-Fi" || method === "Bluetooth LE" };
    sessionRef.current = session;
    setTransport(method);
    setPhase("opening");
    setNotice("");
    let port: WirelessPort | undefined;
    let opened = false;
    let replyTimeout: number | undefined;
    let uartRetry: number | undefined;
    let assemblyPoll: number | undefined;
    try {
      port = await requestPort();
      if (session.closing) return;
      await port.open({ baudRate: 115200 });
      session.writeWifiSetup = port.writeWifiSetup;
      opened = true;
      if (session.closing) return;
      if (!port.readable || !port.writable) throw new Error("El puerto no está disponible para lectura y escritura.");
      session.reader = port.readable.getReader();
      session.writer = port.writable.getWriter();
      await port.setSignals({ dataTerminalReady: true });
      if (session.closing) return;
      setSensors({});
      setLights({});
      setDrafts({});
      setFan({});
      setFanSpeed(undefined);
      setHistory([]);
      setCards(undefined);
      setAttempts(undefined);
      setDoor(undefined);
      setMovements([]);
      setConnectionNumber((previous) => previous + 1);
      previousTouch.current = undefined;
      setLastTouch(undefined);
      setOled("");
      setOledMessage("");
      setLines([]);
      setWifiSetupMessage("");
      setFirmwareInfo("");
      setPhase("open");
      setAssemblyReadings(undefined);
      if (assembly) {
        assemblyPoll = window.setInterval(() => {
          if (session.assemblyReady) void send({ cmd: "assembly.get" }, false);
        }, 500);
        replyTimeout = window.setTimeout(() => {
          if (!session.closing && !session.replyReceived) setNotice("Selecciona el puerto USB del RP2040 y comprueba que tenga cargado SmartHome_RP2040.ino.");
        }, 3500);
      } else {
        if (session.writeWifiSetup) {
          setWifiSsid("");
          void session.writeWifiSetup(new TextEncoder().encode("wifi.status\n")).catch(() => {});
        }
        void send({ cmd: "status.get" });
        void send({ cmd: "serial.help" }, false, "help");
        session.helpTimeout = window.setTimeout(() => startTelemetry(session), 2500);
        if (session.wireless) {
          uartRetry = window.setTimeout(() => {
            if (sessionRef.current === session && !session.closing && !session.replyReceived) {
              void send({ cmd: "status.get" }, false);
            }
          }, 4000);
          replyTimeout = window.setTimeout(() => {
            if (sessionRef.current !== session || session.closing || session.replyReceived) return;
            setNotice(UART_WAIT_NOTICE);
          }, 12000);
        }
      }

      const decoder = new TextDecoder();
      let pending = "";
      let oversized = false;
      while (!session.closing) {
        const { value, done } = await session.reader.read();
        if (done || session.closing) break;
        const chunks = decoder.decode(value, { stream: true }).split("\n");
        for (const chunk of chunks.slice(0, -1)) {
          const line = (pending + chunk).trim();
          if (!oversized && line.length > 0 && line.length <= 8192) receive(line);
          pending = "";
          oversized = false;
        }
        if (!oversized) {
          pending += chunks.at(-1) ?? "";
          if (pending.length > 8192) {
            pending = "";
            oversized = true;
          }
        }
      }
      if (!session.closing && !session.rebooting) {
        if (session.wifiSetupTimeout !== undefined) {
          setShowWifiSetup(true);
          setWifiSetupMessage("Bluetooth se desconectó antes de confirmar la red. Vuelve a conectar el ESP32 y comprueba si la OLED muestra la IP antes de reintentar.");
        } else {
          setNotice(`Se perdió la conexión por ${method}.`);
        }
      }
    } catch (error) {
      if (!session.closing && !session.rebooting && !(error instanceof DOMException && error.name === "NotFoundError")) {
        setNotice(error instanceof Error ? error.message : `Error al usar la conexión por ${method}.`);
      }
    } finally {
      window.clearTimeout(replyTimeout);
      window.clearTimeout(uartRetry);
      window.clearTimeout(session.helpTimeout);
      window.clearInterval(assemblyPoll);
      window.clearTimeout(session.fanRequest?.timeout);
      window.clearTimeout(session.wifiSetupTimeout);
      session.closing = true;
      if (sessionRef.current === session) setPhase("closing");
      await session.reader?.cancel().catch(() => {});
      session.reader?.releaseLock();
      const writerClosed = session.writer?.abort().catch(() => {});
      if (opened) {
        await port?.setSignals({ dataTerminalReady: false }).catch(() => {});
        if (method !== "Web Serial") await port?.close().catch(() => {});
      }
      await writerClosed;
      session.writer?.releaseLock();
      if (opened && method === "Web Serial") await port?.close().catch(() => {});
      if (sessionRef.current === session) {
        sessionRef.current = null;
        setWifiSetupPending(false);
        setWifiPassword("");
        setShowWifiPassword(false);
        setAssemblyReadings(undefined);
        setPhase("idle");
        if (session.openFullDemo) window.location.hash = "serial";
      }
    }
  }

  async function configureWifi() {
    const session = sessionRef.current;
    if (!session?.writeWifiSetup || session.closing || session.wifiSetupTimeout !== undefined) return;
    const encoder = new TextEncoder();
    const ssid = encoder.encode(wifiSsid);
    const password = encoder.encode(wifiPassword);
    if (!ssid.length || ssid.length > 32 || ssid.includes(0) || password.includes(0) ||
        (password.length !== 0 && (password.length < 8 ||
          (password.length > 63 && !/^[0-9a-fA-F]{64}$/.test(wifiPassword))))) {
      setWifiSetupMessage("El nombre admite hasta 32 bytes. Usa una contraseña de 8 a 63 bytes, una clave hexadecimal de 64 dígitos o deja el campo vacío para una red abierta.");
      return;
    }
    const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    setWireless("Bluetooth LE");
    setWifiSetupPending(true);
    setWifiSetupMessage("Enviando la configuración Wi-Fi por Bluetooth…");
    session.wifiSetupTimeout = window.setTimeout(() => {
      session.wifiSetupTimeout = undefined;
      setWifiSetupPending(false);
      setWifiSetupMessage("El ESP32 no confirmó la configuración. Comprueba que tenga el sketch actualizado.");
    }, 60000);
    try {
      await session.writeWifiSetup(encoder.encode(`wifi.setup:${hex(ssid)}:${hex(password)}\n`));
      if (sessionRef.current === session) {
        setWifiPassword("");
        setShowWifiPassword(false);
        if (session.wifiSetupTimeout !== undefined) setWifiSetupMessage("Conectando el ESP32 a la red…");
      }
    } catch (error) {
      if (sessionRef.current !== session || session.closing) return;
      window.clearTimeout(session.wifiSetupTimeout);
      session.wifiSetupTimeout = undefined;
      setWifiSetupPending(false);
      setWifiSetupMessage(error instanceof Error
        ? `No se pudo enviar la configuración. ${error.message}`
        : "No se pudo enviar la configuración Wi-Fi.");
    }
  }

  async function send(payload: Record<string, unknown>, clearNotice = true, startup?: "help" | "optional") {
    const session = sessionRef.current;
    if (!session?.writer || session.closing) return;
    const request = { id: nextId.current++, ...payload };
    const line = JSON.stringify(request);
    const bytes = new TextEncoder().encode(line + "\n");
    if (bytes.length > 255) {
      setNotice("El comando supera el tamaño permitido por el firmware.");
      return;
    }
    if (clearNotice) setNotice("");
    if (!assembly) {
      const pending = session.pendingCommands ??= new Set();
      pending.add(request.id);
      if (pending.size > 64) {
        const oldest = pending.values().next().value;
        if (oldest !== undefined) pending.delete(oldest);
      }
    }
    if (startup === "help") session.helpRequest = request.id;
    if (startup) (session.quietUnsupported ??= new Set()).add(request.id);
    if (payload.cmd === "fan.set") {
      window.clearTimeout(session.fanRequest?.timeout);
      session.fanRequest = {
        id: request.id,
        timeout: window.setTimeout(() => {
          session.fanRequest = undefined;
          if (!session.closing) setNotice("El RP2040 no confirmó el comando del ventilador.");
        }, session.wireless ? 6000 : 3000),
      };
    }
    try {
      if (!assembly) setLines((previous) => [...previous.slice(-199), "→ " + line]);
      await session.writer.write(bytes);
    } catch {
      if (session.fanRequest?.id === request.id) {
        window.clearTimeout(session.fanRequest.timeout);
        session.fanRequest = undefined;
      }
      if (!session.closing) setNotice("No se pudo enviar el comando.");
    }
  }

  function chooseView(next: View) {
    setView(next);
    viewportRef.current?.scrollTo({ top: 0 });
  }

  function reboot() {
    if (window.confirm("¿Reiniciar el RP2040? Tendrás que volver a conectarte.")) {
      void send({ cmd: "system.reboot" });
    }
  }

  function disconnect() {
    const session = sessionRef.current;
    if (session) stop(session);
    setPhase("closing");
  }

  const assemblyFinish = assembly?.available === false ? undefined : assembly?.finish;
  useEffect(() => {
    const session = sessionRef.current;
    if (!connected || !session || session.closing) return;
    session.assemblyReady = false;
    if (assemblyFinish === undefined) return;
    session.assemblyModeCheck = assemblyFinish;
    setAssemblyMode(undefined);
    void send({ cmd: assemblyFinish ? "assembly.mode" : "assembly.start" }, false);
  }, [connected, assemblyFinish]);

  function applyColor(value: number) {
    setDrafts((previous) => ({ ...previous, [target]: value }));
    void send({ cmd: "lights.rgb", target, r: value >> 16, g: (value >> 8) & 255, b: value & 255 });
  }

  if (assembly) return (
    <div className={`${s.panel} ${s.assembly}`}>
      <div className={s.controls}>
        <div className={s.toolbar}>
          <span className={s.status} data-phase={phase} role="status">{connected ? "RP2040 · Web Serial" : phase === "idle" ? "Desconectado" : "Cambiando conexión…"}</span>
          {assembly.connectionTarget && createPortal(connected
            ? <button type="button" onClick={disconnect}>Desconectar USB</button>
            : <button type="button" className={s.primary} disabled={!serial || phase !== "idle"} onClick={() => {
                if (serial) void connect("Web Serial", () => serial.requestPort());
              }}>Conectar RP2040 por USB</button>, assembly.connectionTarget)}
        </div>
        <p><strong>Antes de cambiar cables, desconecta el USB, el eliminador y cualquier fuente externa.</strong> Para probar, vuelve a conectar el USB de datos del RP2040. Deja el motor DC y su puente H desconectados.</p>
        {assembly.finish && <div className={s.actions}>
          {connected && assemblyMode !== undefined && <span role="status">{assemblyMode ? "Modo de armado activo" : "Demo completa lista"}</span>}
          <button type="button" className={s.primary} disabled={!connected || assemblyMode === undefined} onClick={() => {
            if (assemblyMode) {
              void send({ cmd: "assembly.finish" });
            } else if (sessionRef.current) {
              sessionRef.current.openFullDemo = true;
              disconnect();
            }
          }}>{assemblyMode === false ? "Abrir Control de la casa" : "Terminar pruebas y abrir Control de la casa"}</button>
        </div>}
        {(notice || !serial) && <p className={s.feedback} role="status">{notice || "Abre la página en Chrome o Edge por HTTPS o localhost para usar Web Serial."}</p>}
      </div>
      {!assembly.finish && connected && <div className={s.viewport}><AssemblyTests modules={assembly.modules} data={assemblyReadings} send={(command) => void send(command)} /></div>}
    </div>
  );

  return (
    <div className={s.panel}>
      <div className={s.controls}>
        <div className={s.toolbar}>
          <h1>Control de la casa</h1>
          <div className={s.actions}>
            <span className={s.status} data-phase={phase} role="status">{{
              idle: "Desconectado", opening: "Conectando…",
              open: transport === "Web Serial" ? "RP2040 · Web Serial" : `ESP32 · ${transport}`,
              closing: "Desconectando…",
            }[phase]}</span>
            {connected && <button type="button" onClick={disconnect}>Desconectar</button>}
          </div>
        </div>
        {phase === "idle" && (
          <div className={s.connectionOptions}>
            <section className={s.connectionOption} aria-labelledby="rp2040-connection">
              <h2 id="rp2040-connection">RP2040 · USB</h2>
              <p>Conecta el cable USB de datos al RP2040.</p>
              <button className={s.primary} type="button" disabled={!serial} onClick={() => {
                if (serial) void connect("Web Serial", () => serial.requestPort());
              }}>Conectar por Web Serial</button>
              {!serial && <p className={s.feedback}>Abre la página en Chrome o Edge por HTTPS o localhost para usar Web Serial.</p>}
            </section>
            <section className={s.connectionOption} aria-labelledby="esp32-connection">
              <h2 id="esp32-connection">ESP32 · Wi-Fi o Bluetooth LE</h2>
              <form className={s.actions} onSubmit={(event) => {
                event.preventDefault();
                if (wireless === "Wi-Fi") {
                  void connect("Wi-Fi", async () => wifiPort(address.trim()));
                } else if (bluetooth) {
                  void connect("Bluetooth LE", () => requestBluetoothPort(bluetooth));
                }
              }}>
                <select aria-label="Conexión inalámbrica" value={wireless}
                  onChange={(event) => setWireless(event.target.value === "Wi-Fi" ? "Wi-Fi" : "Bluetooth LE")}>
                  <option>Wi-Fi</option>
                  <option>Bluetooth LE</option>
                </select>
                {wireless === "Wi-Fi" && (
                  <input aria-label="Dirección IP del ESP32" placeholder="Dirección IP del ESP32" value={address} required
                    onChange={(event) => setAddress(event.target.value)} />
                )}
                <button type="submit" disabled={wireless === "Bluetooth LE" && !bluetooth}>Conectar ESP32</button>
                <button type="button" aria-expanded={showWifiSetup && wireless === "Bluetooth LE"}
                  onClick={() => {
                    setWireless("Bluetooth LE");
                    setShowWifiSetup(wireless !== "Bluetooth LE" || !showWifiSetup);
                  }}>Editar o recuperar Wi-Fi por Bluetooth</button>
                {wireless === "Bluetooth LE" && !bluetooth && (
                  <span>{window.isSecureContext
                    ? "Web Bluetooth no está disponible en este navegador o sistema. Prueba Chrome en un dispositivo compatible."
                    : "Para usar Web Bluetooth, abre la web por HTTPS o, si ejecutas el servidor en este equipo, usa la URL localhost que muestra npm run dev."}</span>
                )}
              </form>
            </section>
          </div>
        )}
        {(bluetoothConnected || (phase === "idle" && wireless === "Bluetooth LE" && showWifiSetup)) && (
          <form className={s.actions} onSubmit={(event) => {
            event.preventDefault();
            void configureWifi();
          }}>
            <p className={s.demoNotice}><strong>Versión demostrativa.</strong> Usa una red de pruebas. Bluetooth envía la contraseña Wi-Fi sin cifrar. Evita usar esta versión en producción.</p>
            <label>
              Nombre de la red Wi-Fi (SSID)
              <input placeholder="SSID visible u oculto" required disabled={!bluetoothConnected}
                aria-describedby="wifi-ssid-help" value={wifiSsid} onChange={(event) => setWifiSsid(event.target.value)} />
              <small id="wifi-ssid-help">Si la red está oculta, escribe su nombre exacto.</small>
            </label>
            <div className={s.actions}>
              <input id="wifi-password" aria-label="Contraseña de la red Wi-Fi" placeholder="Contraseña de la red Wi-Fi"
                type={showWifiPassword ? "text" : "password"} autoComplete="off" value={wifiPassword} disabled={!bluetoothConnected}
                onChange={(event) => setWifiPassword(event.target.value)} />
              <button type="button" aria-controls="wifi-password" disabled={!bluetoothConnected}
                onClick={() => setShowWifiPassword((visible) => !visible)}>
                {showWifiPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              </button>
            </div>
            <button type="submit" disabled={!bluetoothConnected || wifiSetupPending}>Guardar red Wi-Fi</button>
            {bluetoothConnected && wireless === "Wi-Fi" && !wifiSetupPending ? (
              <div className={s.wifiResult}>
                <div className={s.wifiAddress} role="status">
                  <span>{wifiSetupMessage || "Red guardada"}</span>
                  <span>IP del ESP32 <code>{address}</code></span>
                </div>
                <button type="button" onClick={disconnect}>Continuar por Wi-Fi</button>
              </div>
            ) : (
              <span role="status">{wifiSetupMessage || (!bluetoothConnected && "Pulsa Conectar ESP32 y selecciona UNIT Smart Home.")}</span>
            )}
          </form>
        )}
        <nav className={s.views} aria-label="Vistas del monitor">
          {VIEWS.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => chooseView(id)}>{label}</button>
          ))}
          <select aria-label="Controles avanzados" data-active={ADVANCED_VIEWS.some(({ id }) => id === view) || undefined} value={ADVANCED_VIEWS.some(({ id }) => id === view) ? view : ""}
            onChange={(event) => chooseView(event.target.value as View)}>
            <option value="" disabled>Avanzado</option>
            {ADVANCED_VIEWS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </nav>
        <p className={s.feedback} role="status">{notice}</p>
      </div>
      <div className={s.viewport} ref={viewportRef}>
        <div hidden={view !== "basic"}>
          <div className={s.basic}>
            {view === "basic" && house}
            <section className={s.card}>
              <h2 className={s.deviceHeading}><DeviceIcon name="light" /> Lámparas</h2>
              <fieldset disabled={!connected} aria-label="Encendido de los focos">
                {LIGHT_ZONES.map(({ id, label }, index) => (
                  <div className={s.row} key={id}>
                    <span><strong>{label}</strong>{connected && lights[id] === "auto" && <small>Automático</small>}</span>
                    <StateSwitch label={`Foco ${label}`} labels={["Encendido", "Apagado"]}
                      on={lampMask === undefined ? undefined : Boolean(lampMask & (1 << index))}
                      onChange={(on) => void send({ cmd: "lights.set", target: id, mode: !on ? "off" : id === "door" ? "on" : "white" })} />
                  </div>
                ))}
                <div className={s.actions}>
                  <button type="button" onClick={() => void send({ cmd: "lights.set", target: "all", mode: "off" })}>Apagar todas</button>
                  <button type="button" onClick={() => void send({ cmd: "lights.set", target: "exterior", mode: "auto" })}>Exterior automático</button>
                </div>
              </fieldset>
            </section>
            <section className={s.card}>
              <h2 className={s.deviceHeading}><DeviceIcon name="door" /> Puerta y ventilador</h2>
              <fieldset disabled={!connected} aria-label="Control de la puerta y el ventilador">
                <div className={s.row}>
                  <strong>Puerta</strong>
                  <StateSwitch label="Puerta" labels={["Abierta", "Cerrada"]} on={connected ? door : undefined}
                    onChange={(open) => void send({ cmd: "door.set", state: open ? "open" : "closed" })} />
                </div>
                <div className={s.row}>
                  <span><strong>Ventilador</strong>{connected && Boolean(fan.pwm) && <small>PWM {fan.pwm} %</small>}</span>
                  <StateSwitch label="Ventilador" labels={["Encendido", "Apagado"]}
                    on={connected && fanTarget !== undefined ? fanTarget > 0 : undefined}
                    onChange={(enabled) => void send({ cmd: "fan.set", enabled })} />
                </div>
              </fieldset>
              <div className={s.row}>
                <strong>Último acceso</strong>
                <span>{lastAttempt ? `${lastAttempt.name === "--" ? lastAttempt.uid : lastAttempt.name} · ${lastAttempt.granted ? "Permitido" : "Denegado"}` : "—"}</span>
              </div>
            </section>
            <section className={s.wide} aria-label="Gráficas en vivo">
              {view === "basic" && <EnvironmentCharts samples={history} />}
            </section>
            <section className={`${s.card} ${s.wide}`}>
              <form onSubmit={(event) => {
                event.preventDefault();
                if (connected && /^[ -~]{1,60}$/.test(oledText)) {
                  void send({ cmd: "oled.message", text: oledText, seconds: 10 });
                }
              }}>
                <fieldset className={s.actions} disabled={!connected} aria-label="Pantalla OLED y reinicio">
                  <label className={s.oledField}><strong>Pantalla OLED</strong>
                    <input maxLength={60} placeholder="Mensaje de 10 segundos" value={oledMessage}
                      onChange={(event) => setOledMessage(event.target.value)} />
                  </label>
                  <button className={s.primary} disabled={!/^[ -~]{1,60}$/.test(oledText)}>Enviar a OLED</button>
                  <button className={s.danger} type="button" onClick={reboot}>Reiniciar RP2040</button>
                </fieldset>
              </form>
            </section>
          </div>
        </div>

        <div hidden={view !== "environment"}>
          <section className={s.card}>
            <div className={s.sectionHead}>
              <h2>Entorno</h2>
              <fieldset className={s.actions} disabled={!connected} aria-label="Lecturas del entorno">
                <button type="button" onClick={() => void send({ cmd: "sensors.get" })}>Consultar</button>
                <button type="button" onClick={() => void send({ cmd: "sensors.stream", enabled: true })}>Leer en vivo</button>
                <button type="button" onClick={() => void send({ cmd: "sensors.stream", enabled: false })}>Pausar</button>
              </fieldset>
            </div>
            {view === "environment" && <EnvironmentCharts samples={history} />}
            <dl className={s.sensors}>
              {(Object.keys(SENSOR_LABELS) as (keyof typeof SENSOR_LABELS)[]).map((key) => (
                <div key={key}><dt>{SENSOR_LABELS[key]}</dt><dd>{sensorValue(key, sensors[key])}</dd></div>
              ))}
            </dl>
            {lastTouch && <p role="status">Último toque detectado a las {lastTouch}.</p>}
          </section>
        </div>

        <div hidden={view !== "lights"}>
          <div className={s.lightsLayout}>
            <section className={s.card}>
              <h2 className={s.deviceHeading}>Lámparas NeoPixel</h2>
              <div className={s.focos} role="group" aria-label="Seleccionar uno de los tres focos">
                {LIGHT_ZONES.map(({ id, label }) => (
                  <button key={id} type="button" aria-pressed={target === id} onClick={() => setTarget(id)}>
                    <DeviceIcon name="light" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
              <p className={s.note}>
                Modo guardado · {typeof currentLightMode === "string" ? lightModes[currentLightMode] ?? currentLightMode : "—"}
                {currentLightMode === "rgb" && typeof currentLightColor === "string" && ` (${currentLightColor})`}
              </p>
              <fieldset disabled={!connected} aria-label="Ajustes de iluminación">
                <div className={s.channels}>
                  {CHANNELS.map(({ label, color, shift }) => {
                    const value = (rgb >> shift) & 255;
                    return (
                      <label key={label} className={s.channel}>
                        <span>{label}</span>
                        <input type="range" min="0" max="255" value={value} style={{ accentColor: color }}
                          onChange={(event) => {
                            const next = (rgb & ~(255 << shift)) | (event.target.valueAsNumber << shift);
                            setDrafts((previous) => ({ ...previous, [target]: next }));
                          }} />
                        <output aria-hidden="true">{value}</output>
                      </label>
                    );
                  })}
                </div>
                <div className={s.actions}>
                  <span className={s.preview} style={{ backgroundColor: preview }} aria-label={`Vista previa ${preview}`} role="img" />
                  <button type="button" className={s.primary} onClick={() => applyColor(rgb)}>Aplicar color</button>
                  <button type="button" onClick={() => applyColor(0xffaa55)}><span className={s.warm} /> Cálida</button>
                  <button type="button" onClick={() => applyColor(0xbcdfff)}><span className={s.cool} /> Fría</button>
                </div>
                <div className={s.actions}>
                  <button type="button" onClick={() => void send({ cmd: "lights.set", target, mode: "off" })}>Apagar este foco</button>
                  <button type="button" onClick={() => void send({ cmd: "lights.set", target: "all", mode: "off" })}>Apagar todas</button>
                  {target !== "inside" && <button type="button" onClick={() => void send({ cmd: "lights.set", target, mode: "auto" })}>Auto de este foco</button>}
                  <button type="button" onClick={() => void send({ cmd: "lights.set", target: "exterior", mode: "auto" })}>Exterior por oscuridad</button>
                </div>
              </fieldset>
            </section>
            {view === "lights" && house}
          </div>
        </div>

        <div hidden={view !== "equipment"}>
          <div className={s.grid}>
            <section className={s.card}>
              <h2 className={s.deviceHeading}><DeviceIcon name="fan" /> Motor del ventilador</h2>
              <dl className={s.sensors}>
                <div><dt>PWM actual</dt><dd>{fan.pwm === undefined ? "—" : `${fan.pwm} %`}</dd></div>
                <div><dt>Objetivo</dt><dd>{fan.target === undefined ? "—" : `${fan.target} %`}</dd></div>
                <div><dt>Velocidad guardada</dt><dd>{fan.configured === undefined ? "—" : `${fan.configured} %`}</dd></div>
              </dl>
              {fan.pwm !== undefined && <meter className={s.pwm} min="0" max="100" value={fan.pwm} aria-label="PWM actual del ventilador" />}
              <fieldset disabled={!connected} aria-label="Controles del ventilador">
                <label className={s.slider}>
                  <span>Velocidad <output>{speed} %</output></span>
                  <input type="range" min="20" max="100" step="1" value={speed} aria-valuetext={`${speed} por ciento`}
                    onChange={(event) => setFanSpeed(event.target.valueAsNumber)} />
                  <span className={s.limits}><span>20 %</span><span>100 %</span></span>
                </label>
                <div className={s.actions}>
                  <button className={s.primary} type="button" onClick={() => void send({ cmd: "fan.set", enabled: true, ...(fanSpeed === undefined ? {} : { speed_pct: fanSpeed }) })}>Encender</button>
                  <button type="button" onClick={() => void send({ cmd: "fan.set", enabled: false })}>Apagar</button>
                  <button type="button" onClick={() => void send({ cmd: "fan.set", speed_pct: speed })}>{fan.target === 0 ? "Guardar velocidad" : "Aplicar velocidad"}</button>
                </div>
              </fieldset>
            </section>
            <section className={s.card}>
              <h2>Pantalla OLED</h2>
              {oled && <p>OLED al arrancar · {oled === "ok" ? "detectada" : "error"}</p>}
              <fieldset disabled={!connected} aria-label="Prueba de la OLED">
                <label className={s.inline}>Duración (s)<input type="number" min="1" max="30" step="1" value={seconds} onChange={(event) => setSeconds(event.target.value)} /></label>
                <div className={s.actions}>
                  <button type="button" disabled={!durationValid} onClick={() => void send({ cmd: "oled.test", seconds: duration })}>Probar OLED</button>
                  <button type="button" onClick={() => void send({ cmd: "diagnostic.stop" })}>Detener</button>
                </div>
              </fieldset>
            </section>
            <section className={s.card}>
              <h2>RP2040</h2>
              <button className={s.danger} type="button" disabled={!connected} onClick={reboot}>Reiniciar RP2040</button>
            </section>
          </div>
        </div>

        <div hidden={view !== "access"}>
          <AccessPanel key={connectionNumber} connected={connected} cards={cards} attempts={attempts}
            door={door} movements={movements} send={send} />
        </div>

        <div hidden={view !== "serial"}>
          <section className={s.card}>
            <div className={s.actions}>
              <h2>Monitor serie</h2>
              {connected && firmwareInfo && <span>{firmwareInfo}</span>}
              <button type="button" onClick={() => setLines([])} disabled={!lines.length}>Limpiar monitor</button>
            </div>
            <pre className={s.log} ref={logRef} tabIndex={0} aria-label="Registro serie">{lines.join("\n") || "Sin datos serie."}</pre>
            <details className={s.serialGuide}>
              <summary>Comandos e instrucciones del RP2040</summary>
              <p>En el monitor de Arduino, elige el puerto del RP2040, 115200 baudios y Nueva línea. Envía un objeto JSON por línea.</p>
              <div className={s.actions}>
                {SERIAL_EXAMPLES.map(({ label, payload }) => (
                  <button key={label} type="button" onClick={() => setCommand(JSON.stringify(payload))}>{label}</button>
                ))}
              </div>
            </details>
            <form onSubmit={(event) => {
              event.preventDefault();
              try {
                const payload = object(JSON.parse(command));
                if (typeof payload?.cmd !== "string" || !payload.cmd.trim()) throw new Error();
                void send(payload);
              } catch {
                setNotice('Escribe un objeto JSON con un campo "cmd".');
              }
            }}>
              <label htmlFor="serial-command">Comando JSON</label>
              <div className={s.actions}>
                <input id="serial-command" className={s.command} value={command} onChange={(event) => setCommand(event.target.value)} placeholder='{"cmd":"status.get"}' disabled={!connected} />
                <button disabled={!connected || !command.trim()}>Enviar</button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
