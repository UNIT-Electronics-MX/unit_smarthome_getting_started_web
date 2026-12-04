import { createPortal } from "react-dom";
import type { ModuleId } from "@/content/kit";
import type { FormEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { EspFlasher } from "@/features/flasher/EspFlasher";
import { pendingPercent, TransferProgress } from "@/features/flasher/TransferProgress";
import { Uf2Loader } from "@/features/flasher/Uf2Loader";
import type { FirmwareManifest } from "@/features/flasher/manifest";
import { LIBRARIES, LIBRARY, PROGRAMS, programForModule } from "./programs";
import { encodePython, Repl, type Platform, type ReplPort } from "./repl";
import s from "./MicroPythonPage.module.css";

type ReplNavigator = Navigator & { serial?: { requestPort(): Promise<ReplPort> } };
type Task = "connect" | "disconnect" | "run" | "copy" | "stop" | "command" | "prepare" | "libraries";

const BOARDS: { id: Platform; label: string }[] = [
  { id: "rp2", label: "RP2040 · casa" },
  { id: "esp32", label: "ESP32 · Wi-Fi" },
];
const MAX_OUTPUT = 40000;
const BOARD_NAMES: Record<Platform, string> = { rp2: "RP2040", esp32: "ESP32" };
const EMPTY_TEXT = { rp2: "", esp32: "" };

export function MicroPythonPage({ manifest, view, module, visible = true, connectionTarget, onConnect, guide = false, selectedBoard, onBoardChange }: {
  manifest: FirmwareManifest | null;
  view: "firmware" | "programas";
  module?: ModuleId;
  visible?: boolean;
  connectionTarget?: HTMLElement | null;
  onConnect?: () => void;
  guide?: boolean;
  selectedBoard?: Platform;
  onBoardChange?: (board: Platform) => void;
}) {
  const { serial } = navigator as ReplNavigator;
  const [guideView, setGuideView] = useState<"cable" | "firmware" | "programas">("cable");
  const activeView = guide ? guideView : view;
  const sessions = useRef<Partial<Record<Platform, Repl>>>({});
  const copiedLibraries = useRef(new Map<string, string>());
  const mounted = useRef(false);
  const outputRef = useRef<HTMLPreElement>(null);
  const [localBoard, setLocalBoard] = useState<Platform>("rp2");
  const board = selectedBoard ?? localBoard;
  const [connections, setConnections] = useState({ rp2: false, esp32: false });
  const [tasks, setTasks] = useState<Partial<Record<Platform, Task>>>({});
  const [selection, setSelection] = useState({
    rp2: PROGRAMS.find((item) => item.board === "rp2")!.id,
    esp32: PROGRAMS.find((item) => item.board === "esp32")!.id,
  });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [outputs, setOutputs] = useState(EMPTY_TEXT);
  const [autoScroll, setAutoScroll] = useState(true);
  const [notices, setNotices] = useState(EMPTY_TEXT);
  const [transfers, setTransfers] = useState<Partial<Record<Platform, number>>>({});
  const [flashing, setFlashing] = useState(false);
  const [commands, setCommands] = useState(EMPTY_TEXT);
  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");
  const [editingWifi, setEditingWifi] = useState(false);

  const connected = connections[board];
  const task = tasks[board];
  const connecting = BOARDS.some(({ id }) => tasks[id] === "connect");
  const output = outputs[board];
  const command = commands[board];
  const notice = notices[board];
  const transfer = transfers[board];
  const program = module ? programForModule(module) : PROGRAMS.find((item) => item.id === selection[board])!;
  const EditorContainer = guide ? "details" : "section";
  const code = drafts[program.id] ?? program.code;
  const startsAlone = program.file === "main.py";
  const ready = connected && !task && !flashing;
  const busy = !!task || flashing;
  const wifiConfig = board === "esp32" && startsAlone;

  useEffect(() => {
    mounted.current = true;
    const activeSessions = sessions.current;
    return () => {
      mounted.current = false;
      for (const { id } of BOARDS) {
        const session = activeSessions[id];
        delete activeSessions[id];
        void session?.close();
      }
    };
  }, []);
  useEffect(() => {
    if (visible && autoScroll && activeView === "programas" && outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [board, output, autoScroll, activeView, visible]);

  const print = (text: string) => setOutputs((previous) => ({
    ...previous,
    [board]: (previous[board] + text).slice(-MAX_OUTPUT),
  }));
  const setTask = (value: Task | undefined) => setTasks((previous) => ({ ...previous, [board]: value }));
  const setTransfer = (percent: number | undefined) => setTransfers((previous) => ({ ...previous, [board]: percent }));
  const setNotice = (text: string) => setNotices((previous) => ({ ...previous, [board]: text }));
  const setCommand = (text: string) => setCommands((previous) => ({ ...previous, [board]: text }));
  const setConnected = (value: boolean) => setConnections((previous) => ({ ...previous, [board]: value }));

  function chooseBoard(next: Platform) {
    if (next === board) return;
    setEditingWifi(false);
    setPassword("");
    if (onBoardChange) onBoardChange(next);
    else setLocalBoard(next);
  }

  async function perform(name: Task, action: () => Promise<void>) {
    setTask(name);
    setNotice("");
    setTransfer(undefined);
    try {
      await action();
    } catch (error) {
      if (name === "connect" && error instanceof DOMException && error.name === "SecurityError") {
        setNotice("El navegador bloqueó el acceso a puertos serie. Abre el sitio directamente en una pestaña y revisa el permiso de puertos serie.");
      } else if (!(error instanceof DOMException && error.name === "NotFoundError")) {
        setNotice(error instanceof Error ? error.message : String(error));
      }
    } finally {
      setTask(undefined);
    }
  }

  const connect = () => perform("connect", async () => {
    const port = await serial!.requestPort();
    if (!mounted.current) return;
    const session = new Repl(port, print, () => {
      if (sessions.current[board] !== session) return;
      delete sessions.current[board];
      setConnected(false);
      setNotice("La placa se desconectó.");
    });
    const platform = await session.open();
    if (!mounted.current) {
      await session.close();
      return;
    }
    if (platform !== board) {
      await session.close();
      throw new Error(`El puerto seleccionado corresponde a ${BOARD_NAMES[platform]}. Selecciona esa placa en el taller o elige el puerto de ${BOARD_NAMES[board]}.`);
    }
    sessions.current[board] = session;
    if (board === "rp2") copiedLibraries.current.clear();
    setConnected(true);
  });

  const disconnect = () => perform("disconnect", async () => {
    const session = sessions.current[board];
    delete sessions.current[board];
    await session?.close();
    setConnected(false);
  });

  function pendingLibraries() {
    if (board !== "rp2") return [];
    const copied = copiedLibraries.current;
    const missing = LIBRARIES.filter((library) => copied.get(library.id) !== library.code);
    // Reload casa.py after a driver changes because it imports the driver classes.
    return missing.length && !missing.includes(LIBRARY) ? [...missing, LIBRARY] : missing;
  }

  async function upload(session: Repl, sources: readonly { id: string; file: string; code: string }[]) {
    const files = sources.map((source) => ({ ...source, bytes: encodePython(source.code) }));
    const total = files.reduce((size, file) => size + file.bytes.length, 0);
    let completed = 0;
    setTransfer(0);
    for (const file of files) {
      setNotice(`Copiando ${file.file}…`);
      await session.copy(file.file, file.bytes, (written) => setTransfer(pendingPercent(completed + written, total)));
      completed += file.bytes.length;
      const library = LIBRARIES.find(({ id }) => id === file.id);
      if (library) {
        copiedLibraries.current.set(library.id, library.code);
        if (library !== LIBRARY) copiedLibraries.current.delete(LIBRARY.id);
      }
    }
  }

  const installLibraries = () => perform("libraries", async () => {
    await upload(sessions.current[board]!, LIBRARIES);
    setTransfer(100);
    setNotice("Bibliotecas instaladas en el RP2040.");
  });

  const run = () => perform("prepare", async () => {
    const session = sessions.current[board]!;
    const libraries = pendingLibraries();
    if (libraries.length) {
      await upload(session, libraries);
      setTransfer(100);
    }
    setNotice("");
    setTask("run");
    print(`\n▶ ${program.file}\n`);
    await session.run(code);
  });

  const copy = () => perform("copy", async () => {
    const session = sessions.current[board]!;
    await upload(session, [...pendingLibraries(), { ...program, code }]);
    if (startsAlone) {
      setNotice("Reiniciando MicroPython…");
      await session.restart();
    }
    setTransfer(100);
    setNotice(startsAlone ? "Listo. La placa arrancó el programa y lo hará cada vez que se encienda." : `${program.file} quedó guardado en la placa.`);
  });

  async function stop() {
    try {
      if (!task) setTask("stop");
      await sessions.current[board]?.stop();
      setNotice("Programa detenido.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error));
    } finally {
      if (!task) setTask(undefined);
    }
  }

  function sendCommand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const line = command.trim();
    if (!ready || !line) return;
    setCommand("");
    void perform("command", async () => {
      print(`\n>>> ${line}\n`);
      try {
        await sessions.current[board]!.run(line);
      } catch (error) {
        print(`${error instanceof Error ? error.message : String(error)}\n`);
      }
    });
  }

  function configureWifi(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ssidLine = /^WIFI_SSID[ \t]*=[^\r\n]*/m;
    const passwordLine = /^WIFI_CLAVE[ \t]*=[^\r\n]*/m;
    if (!ssidLine.test(code) || !passwordLine.test(code)) {
      setNotice("El código debe incluir las asignaciones WIFI_SSID y WIFI_CLAVE.");
      return;
    }
    const configured = code
      .replace(ssidLine, () => `WIFI_SSID = ${JSON.stringify(ssid)}`)
      .replace(passwordLine, () => `WIFI_CLAVE = ${JSON.stringify(password)}`);
    setDrafts((previous) => ({ ...previous, [program.id]: configured }));
    setPassword("");
    setEditingWifi(false);
    setNotice("Configuración aplicada a main.py. Guarda el programa en la placa para usarla.");
  }

  const connectionButton = connected
    ? <button type="button" disabled={busy} onClick={disconnect}>Desconectar USB</button>
    : <button type="button" className={s.main} disabled={!serial || busy || connecting} onClick={() => {
        onConnect?.();
        void connect();
      }}>
        {task === "connect" ? "Conectando…" : module ? "Conectar RP2040 por USB" : "Conectar por USB"}
      </button>;

  const commandForm = (
      <form className={s.command} onSubmit={sendCommand}>
        <label htmlFor="mp-command">Comando Python</label>
        <div>
          <textarea id="mp-command" value={command} onChange={(event) => setCommand(event.target.value)}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            rows={2} placeholder='print("Hola")' spellCheck={false} autoCapitalize="off" disabled={!ready} />
          <button type="submit" disabled={!ready || !command.trim()}>Enviar</button>
        </div>
      </form>
  );

  const consolePanel = (
    <section className={`${s.panel} ${s.console}`} aria-labelledby="mp-console">
      <header className={s.panelHead}>
        <h2 id="mp-console">Consola USB</h2>
        <span className={s.state} data-connected={connected} role="status">
          {task === "connect" ? "Conectando…" : task === "disconnect" ? "Desconectando…" : connected ? `${BOARD_NAMES[board]} conectado` : `${BOARD_NAMES[board]} sin conexión`}
        </span>
      </header>
      <div className={s.toolbar}>
        {!module && <span className={s.mono}>115200 baudios</span>}
        {!connectionTarget && connectionButton}
        {guide && <button type="button" className={s.main} disabled={!ready} onClick={copy}>Guardar y arrancar</button>}
        {module && (
          task === "run" || task === "command"
            ? <button type="button" onClick={stop}>Detener</button>
            : <button type="button" className={s.main} disabled={!ready} onClick={run}>Ejecutar prueba</button>
        )}
        <button type="button" disabled={!output} onClick={() => setOutputs((previous) => ({ ...previous, [board]: "" }))}>Limpiar</button>
      </div>
      {flashing && <p>Espera a que termine la grabación del firmware.</p>}
      {(module || guide) && notice && <p role="status" className={s.notice}>{notice}</p>}
      {(module || guide) && transfer !== undefined && <TransferProgress label="Copia de archivos MicroPython" percent={transfer} />}
      <pre ref={outputRef} tabIndex={0} aria-label={`Mensajes de ${BOARD_NAMES[board]}`}>{output || (module ? connected ? "Pulsa Ejecutar prueba." : "Conecta el RP2040 para iniciar la prueba." : "La salida de la placa aparecerá aquí.")}</pre>
      {module ? <details className={s.disclosure}><summary>Comando manual</summary>{commandForm}</details> : commandForm}
      {!module && <label className={s.autoScroll}><input type="checkbox" checked={autoScroll} onChange={(event) => setAutoScroll(event.target.checked)} /> Desplazamiento automático</label>}
    </section>
  );

  return (
    <div className={s.page} data-board={board} data-embedded={module !== undefined || undefined} data-guide={guide || undefined}>
      {connectionTarget && createPortal(connectionButton, connectionTarget)}
      {!module && <div className={s.navigation}>
        {guide
          ? <nav aria-label="Carga del programa">
              <button type="button" aria-pressed={activeView === "cable"} onClick={() => setGuideView("cable")}>1. Conectar USB‑C</button>
              <button type="button" aria-pressed={activeView === "firmware"} onClick={() => setGuideView("firmware")}>2. Instalar MicroPython</button>
              <button type="button" aria-pressed={activeView === "programas"} onClick={() => setGuideView("programas")}>3. Cargar programa</button>
            </nav>
          : <nav aria-label="Taller MicroPython">
              <a href="#micropython/firmware" aria-current={activeView === "firmware" ? "page" : undefined}>Firmware</a>
              <a href="#micropython/programas" aria-current={activeView === "programas" ? "page" : undefined}>Programas y consola</a>
            </nav>}
        <div role="group" aria-label="Microcontrolador" className={s.group} hidden={activeView === "cable"}>
          {BOARDS.map(({ id, label }) => (
            <button key={id} type="button" data-board={id} aria-pressed={board === id} disabled={flashing} onClick={() => chooseBoard(id)}>
              <span aria-hidden="true" className={s.boardDot} />
              {label}
              <span className={s.boardConnection}>{connections[id] ? "USB conectado" : "Sin conexión"}</span>
            </button>
          ))}
        </div>
      </div>}
      {activeView === "cable" && (
        <section className={s.panel} aria-labelledby="mp-usb-cable">
          <header className={s.panelHead}><h2 id="mp-usb-cable">Conecta el cable USB‑C</h2></header>
          <p>Con el Shield desmontado, conecta un cable USB‑C de datos de la computadora al puerto marcado <strong>USB‑C</strong> en el modelo 3D de la DualMCU ONE.</p>
          <div className={s.toolbar}>
            <button type="button" className={s.main} onClick={() => setGuideView("firmware")}>Continuar a Instalar MicroPython</button>
          </div>
        </section>
      )}
      {guide && activeView !== "cable" && <p className={s.setupSteps}>
        {activeView === "firmware"
          ? board === "rp2" ? "Después de grabar el RP2040 y esperar su reinicio, abre Cargar programa." : "Instala MicroPython en el ESP32 si vas a usar el control por Wi-Fi."
          : board === "rp2" ? "Conecta el RP2040 por USB y pulsa Guardar y arrancar para copiar Casa completa." : "Abre Configurar Wi-Fi y editar main.py, aplica tu red y luego pulsa Guardar y arrancar."}
      </p>}
      {activeView !== "cable" && (!serial || !window.isSecureContext) && <p role="status" className={s.notice}>Para usar el puerto serie, abre el sitio directamente en Chrome o Edge de escritorio mediante HTTPS o localhost.</p>}

      {!module && <div hidden={activeView !== "firmware"}>
        <div className={s.flashGrid}>
          {BOARDS.map(({ id }) => (
            <section key={id} data-board={id} className={`${s.panel} ${s.firmwarePanel}`} hidden={guide && board !== id} aria-labelledby={`mp-flash-${id}`}>
              <header className={s.panelHead}><h2 id={`mp-flash-${id}`}>{BOARD_NAMES[id]}</h2></header>
              <dl className={s.facts}>
                <dt>Formato</dt><dd>{id === "rp2" ? "UF2 · PICOBOOT" : "BIN · esptool"}</dd>
              </dl>
              {connections[id] && <p>Desconecta este micro desde la consola para grabar el firmware.</p>}
              {id === "rp2"
                ? <Uf2Loader manifest={manifest} disabled={connections[id] || !!tasks[id] || flashing || connecting} onBusyChange={setFlashing} />
                : <EspFlasher manifest={manifest} disabled={connections[id] || !!tasks[id] || flashing || connecting} onBusyChange={setFlashing} />}
            </section>
          ))}
        </div>
      </div>}

      {module ? (
        <div className={s.practice}>
          {consolePanel}
          <details key={program.id} className={s.disclosure}>
            <summary>Editar {program.file}</summary>
            <p>{program.about}</p>
            <textarea className={s.code} aria-label={`Código de ${program.file}`} value={code} spellCheck={false} autoCapitalize="off" wrap="off"
              onChange={(event) => setDrafts((previous) => ({ ...previous, [program.id]: event.target.value }))} />
            <div className={s.toolbar}>
              {program.id in drafts && <button type="button" disabled={busy} onClick={() => setDrafts(({ [program.id]: _, ...rest }) => rest)}>Restaurar</button>}
            </div>
          </details>
        </div>
      ) : <div hidden={activeView !== "programas"}>
        <div className={s.workspace}>
          {guide && consolePanel}
          <EditorContainer className={s.panel} aria-labelledby="mp-programs">
            {guide
              ? <summary id="mp-programs">{board === "rp2" ? "Editar main.py" : "Configurar Wi-Fi y editar main.py"}</summary>
              : <>
            <header className={s.panelHead}>
              <h2 id="mp-programs">Editor MicroPython</h2>
            </header>
            <div className={s.toolbar} role="group" aria-label="Acciones del programa">
              {!startsAlone && <button type="button" className={s.main} disabled={!ready} onClick={run}>Ejecutar</button>}
              <button type="button" className={startsAlone ? s.main : undefined} disabled={!ready} onClick={copy}>
                {startsAlone ? "Guardar y arrancar" : "Guardar en la placa"}
              </button>
              <button type="button" disabled={!connected || (!!task && task !== "run" && task !== "command")} onClick={stop}>Detener</button>
            </div>
            {board === "rp2" && (
              <section className={s.libraries} aria-labelledby="mp-libraries">
                <div>
                  <h3 id="mp-libraries">Bibliotecas del RP2040</h3>
                  <p>OLED, PCA9685, RFID y sensor AHT10.</p>
                </div>
                <button type="button" disabled={!ready} onClick={installLibraries}>
                  {task === "libraries" ? "Instalando…" : "Instalar bibliotecas"}
                </button>
              </section>
            )}
            {notice && <p role="status" className={s.notice}>{notice}</p>}
            {transfer !== undefined && <TransferProgress label="Copia de archivos MicroPython" percent={transfer} />}
              </>}
            <div className={s.ide}>
              {!guide && <nav className={s.files} aria-label="Archivos de ejemplo">
                <h3>Explorador</h3>
                {PROGRAMS.filter((item) => item.board === board).map((item) => (
                  <button key={item.id} type="button" aria-pressed={item.id === program.id} disabled={busy} onClick={() => setSelection((previous) => ({ ...previous, [board]: item.id }))}>
                    <strong>{item.file}{item.id in drafts && " · editado"}</strong><span>{item.title}</span>
                  </button>
                ))}
              </nav>}
              <div className={s.editor}>
                <div className={s.fileTab}><span>{program.file}</span><span>Python</span></div>
                <div className={s.editorHead}>
                  <p>{program.about}</p>
                  {program.id in drafts && <button type="button" disabled={busy} onClick={() => setDrafts(({ [program.id]: _, ...rest }) => rest)}>Restaurar</button>}
                </div>
                {wifiConfig && (
                  <div className={s.configuration}>
                    <button type="button" aria-expanded={editingWifi} onClick={() => setEditingWifi(!editingWifi)}>Configurar Wi-Fi</button>
                    {editingWifi && (
                      <form className={s.wifiForm} onSubmit={configureWifi}>
                        <label>Red Wi-Fi de 2,4 GHz<input value={ssid} onChange={(event) => setSsid(event.target.value)} required /></label>
                        <label>Contraseña<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
                        <button type="submit" disabled={busy}>Aplicar al código</button>
                      </form>
                    )}
                  </div>
                )}
                <textarea className={s.code} aria-label={`Código de ${program.file}`} value={code} spellCheck={false} autoCapitalize="off" wrap="off"
                  onChange={(event) => setDrafts((previous) => ({ ...previous, [program.id]: event.target.value }))} />
              </div>
            </div>
          </EditorContainer>

          {!guide && consolePanel}
        </div>
      </div>}
    </div>
  );
}
