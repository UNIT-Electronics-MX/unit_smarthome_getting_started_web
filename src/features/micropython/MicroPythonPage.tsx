import { createPortal } from "react-dom";
import { MODULES, type ModuleId } from "@/content/kit";
import { partPhoto, type PartKey } from "@/content/partImages";
import { ExpandableImage } from "@/ui/ExpandableImage";
import { WiringDiagram } from "@/features/pinmap/WiringDiagram";
import type { FormEvent, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { EspFlasher } from "@/features/flasher/EspFlasher";
import { pendingPercent, TransferProgress } from "@/features/flasher/TransferProgress";
import { Uf2Loader } from "@/features/flasher/Uf2Loader";
import type { FirmwareManifest } from "@/features/flasher/manifest";
import { LIBRARIES, LIBRARY, PRACTICE_INSTRUCTIONS, PROGRAMS, STARTER_PROGRAMS, programForModule } from "./programs";
import { encodePython, type Platform, type Repl, type ReplPort } from "./repl";
import { MODULE_CHECKS } from "./moduleChecks";
import { checkInstalledFiles, connectBoard, isLatestRun, prepareInOrder, requestRun, copiedLibraries, disconnectBoard, setRunning, friendlyError, getSession, NOT_MICROPYTHON, onBoardLost, onBoardText, useBoards } from "./connection";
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

const PREVIEW_PARTS: Partial<Record<string, readonly PartKey[]>> = {
  "i2c.py": ["hub"],
  "luces.py": ["neo"],
  "puerta.py": ["servo", "pca"],
  "ventilador.py": ["dcmotor", "motor"],
  "clima.py": ["aht", "oled"],
  "sensores.py": ["ldr", "flame", "rain", "touch"],
  "encoder.py": ["enc"],
  "timbre.py": ["touch", "buzzer"],
  "tarjetas.py": ["rfid"],
  "prueba_oled.py": ["oled"],
  "prueba_aht10.py": ["aht"],
  "prueba_toque.py": ["touch"],
  "prueba_buzzer.py": ["buzzer"],
};

const BOARD_PART_LABEL: Readonly<Partial<Record<PartKey, string>>> = {
  dualmcu: "DualMCU ONE",
  hub: "Hub I2C",
  dcmotor: "Motor con hélice",
};

export function MicroPythonPage({ manifest, view, module, visible = true, connectionTarget, onConnect, onShowWiring, guide = false, practice = false, practiceModule, practicePreview, initialBoard = "rp2", initialMain = false }: {
  manifest: FirmwareManifest | null;
  view: "firmware" | "programas";
  module?: ModuleId;
  /** En la prueba de un módulo: abre su cableado cuando algo falla. */
  onShowWiring?: () => void;
  visible?: boolean;
  connectionTarget?: HTMLElement | null;
  onConnect?: () => void;
  guide?: boolean;
  practice?: boolean;
  practiceModule?: ModuleId;
  practicePreview?: ReactNode;
  initialBoard?: Platform;
  initialMain?: boolean;
}) {
  const { serial } = navigator as ReplNavigator;
  const [guideView, setGuideView] = useState<"cable" | "firmware" | "programas">("cable");
  const activeView = guide ? guideView : view;
  /** true mientras este panel tiene un programa corriendo en la placa. */
  const runningHere = useRef<Platform>(undefined);
  const mounted = useRef(true);
  const outputRef = useRef<HTMLPreElement>(null);
  const lineNumbersRef = useRef<HTMLPreElement>(null);
  const [localBoard, setLocalBoard] = useState<Platform>(initialBoard);
  const board = guide ? "rp2" : localBoard;
  const { connected: connections, installed, running: runningOnBoard } = useBoards();
  const [tasks, setTasks] = useState<Partial<Record<Platform, Task>>>({});
  const moduleExample = practice && practiceModule ? programForModule(practiceModule) : undefined;
  const [selection, setSelection] = useState(() => ({
    rp2: practice && !(initialMain && initialBoard === "rp2")
      ? (moduleExample ?? STARTER_PROGRAMS.rp2).id
      : "rp2040/main.py",
    esp32: practice && !(initialMain && initialBoard === "esp32") ? STARTER_PROGRAMS.esp32.id : "esp32/main.py",
  }));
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
  /** Programa que ya se ejecutó en esta prueba y la respuesta a «¿Funcionó?». */
  const [ranProgram, setRanProgram] = useState<string>();
  const [verdict, setVerdict] = useState<{ program: string; works: boolean }>();
  const [confirmed, setConfirmed] = useState<string>();

  const connected = connections[board];
  const task = tasks[board];
  const connecting = BOARDS.some(({ id }) => tasks[id] === "connect");
  const output = outputs[board];
  const command = commands[board];
  const notice = notices[board];
  const transfer = transfers[board];
  const boardPrograms = PROGRAMS.filter((item) => item.board === board);
  const examples = practice ? [STARTER_PROGRAMS[board], ...boardPrograms] : boardPrograms;
  if (moduleExample?.board === board && !examples.some((item) => item.id === moduleExample.id)) {
    examples.unshift(moduleExample);
  }
  const program = module ? programForModule(module) : examples.find((item) => item.id === selection[board])!;
  const starter = program === STARTER_PROGRAMS[board];
  const instructions = practice ? PRACTICE_INSTRUCTIONS[program.file] : undefined;
  const activeModule = program.id === moduleExample?.id ? practiceModule : undefined;
  const previewParts = activeModule && program.file === "sensores.py"
    ? [activeModule]
    : PREVIEW_PARTS[program.file] ?? ["dualmcu"];
  const previewModule = MODULES.find(({ id }) => id === activeModule || (!activeModule && id === previewParts[0]));
  const EditorContainer = guide ? "details" : "section";
  const code = drafts[program.id] ?? program.code;
  const startsAlone = program.file === "main.py";
  const ready = connected && !task && !flashing;
  const busy = !!task || flashing;
  const wifiConfig = board === "esp32" && startsAlone;

  useEffect(() => {
    mounted.current = true;
    const stopText = onBoardText((target, text) => setOutputs((previous) => ({
      ...previous,
      [target]: (previous[target] + text).slice(-MAX_OUTPUT),
    })));
    const stopLost = onBoardLost((target) => {
      setNotices((previous) => ({ ...previous, [target]: "La placa se desconectó. Revisa el cable USB y vuelve a conectar." }));
      setTasks((previous) => ({ ...previous, [target]: undefined }));
    });
    return () => {
      mounted.current = false;
      stopText();
      stopLost();
      // La conexión sigue abierta para la siguiente prueba; solo se detiene el programa de este panel.
      const running = runningHere.current;
      if (running) void getSession(running)?.stop().catch(() => {});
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

  function chooseBoard(next: Platform) {
    if (next === board) return;
    setEditingWifi(false);
    setSsid("");
    setPassword("");
    setLocalBoard(next);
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
        setNotice(friendlyError(error).message);
      }
    } finally {
      setTask(undefined);
    }
  }

  const connect = () => perform("connect", async () => {
    const port = await serial!.requestPort();
    await connectBoard(board, port);
  });

  const disconnect = () => perform("disconnect", () => disconnectBoard(board));

  async function pendingLibraries() {
    if (board !== "rp2" || starter) return [];
    await checkInstalledFiles(board, LIBRARIES);
    const copied = copiedLibraries(board);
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
        copiedLibraries(board).set(library.id, library.code);
        if (library !== LIBRARY) copiedLibraries(board).delete(LIBRARY.id);
      }
    }
  }

  const installLibraries = () => perform("libraries", async () => {
    await upload(getSession(board)!, LIBRARIES);
    setTransfer(100);
    setNotice("Bibliotecas instaladas en el RP2040.");
  });

  const run = () => perform("prepare", async () => {
    const ticket = requestRun(board);
    const session = getSession(board)!;
    // Una prueba anterior (de este u otro módulo) puede seguir corriendo: se detiene primero.
    if (session.running) {
      setNotice("Deteniendo la prueba anterior…");
      await session.stop();
    }
    await prepareInOrder(board, async () => {
      setNotice("Revisando los archivos de la placa…");
      const libraries = await pendingLibraries();
      if (libraries.length) {
        await upload(session, libraries);
        setTransfer(100);
      }
    });
    // Si se cerró este panel o se pidió otra prueba mientras se preparaba, esta ya no arranca.
    if (!mounted.current || !isLatestRun(board, ticket)) {
      setNotice("");
      return;
    }
    if (session.running) await session.stop();
    setNotice("");
    setTask("run");
    setRanProgram(program.id);
    setVerdict(undefined);
    print(`\n▶ ${program.file}\n`);
    runningHere.current = board;
    setRunning(board, program.id);
    try {
      await session.run(code);
    } catch (error) {
      if (!practice) throw error;
      print(`${error instanceof Error ? error.message : String(error)}\n`);
    } finally {
      runningHere.current = undefined;
      setRunning(board, undefined, program.id);
    }
  });

  const copy = () => perform("copy", async () => {
    const session = getSession(board)!;
    await upload(session, [...await pendingLibraries(), { ...program, code }]);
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
      await getSession(board)?.stop();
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
        await getSession(board)!.run(line);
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
    setSsid("");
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
        {task === "connect" ? "Conectando…" : module || startsAlone ? `Conectar ${BOARD_NAMES[board]} por USB` : "Conectar por USB"}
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

  const clearOutputButton = (
    <button type="button" disabled={!output} onClick={() => setOutputs((previous) => ({ ...previous, [board]: "" }))}>Limpiar</button>
  );

  const consolePanel = (
    <section className={`${s.panel} ${s.console}`} aria-labelledby="mp-console">
      <header className={s.panelHead}>
        <h2 id="mp-console">Consola USB</h2>
        <span className={s.state} data-connected={connected} role="status">
          {task === "connect" ? "Conectando…" : task === "disconnect" ? "Desconectando…" : connected ? `${BOARD_NAMES[board]} conectado` : `${BOARD_NAMES[board]} sin conexión`}
        </span>
        {practice && (
          <div className={s.consoleActions}>
            <details className={s.consoleCommand}><summary>Comando manual</summary>{commandForm}</details>
            {clearOutputButton}
          </div>
        )}
      </header>
      {!practice && <div className={s.toolbar}>
        {!module && !practice && <span className={s.mono}>115200 baudios</span>}
        {!connectionTarget && (guide || module) && connectionButton}
        {guide && <button type="button" className={s.main} disabled={!ready} onClick={copy}>Guardar y arrancar</button>}
        {module && (
          task === "run" || task === "command"
            ? <button type="button" onClick={stop}>Detener</button>
            : <button type="button" className={s.main} disabled={!ready} onClick={run}>Ejecutar prueba</button>
        )}
        {clearOutputButton}
      </div>}
      {flashing && <p>Espera a que termine la grabación del firmware.</p>}
      {(module || guide || practice) && notice && <p role="status" className={s.notice}>{notice}</p>}
      {(module || guide || practice) && transfer !== undefined && (!practice || transfer < 100) && <TransferProgress label="Copia de archivos MicroPython" percent={transfer} />}
      <pre ref={outputRef} tabIndex={0} aria-label={`Mensajes de ${BOARD_NAMES[board]}`}>{output || (practice && !startsAlone ? connected ? "Placa lista. Pulsa Ejecutar y compara la salida con el resultado esperado." : "Conecta la placa para ver aquí el resultado de la prueba." : module ? connected ? "Pulsa Ejecutar prueba." : "Conecta el RP2040 para iniciar la prueba." : "La salida de la placa aparecerá aquí.")}</pre>
      {!practice && (module || guide ? <details className={s.disclosure}><summary>Comando manual</summary>{commandForm}</details> : commandForm)}
      {!module && !practice && <label className={s.autoScroll}><input type="checkbox" checked={autoScroll} onChange={(event) => setAutoScroll(event.target.checked)} /> Desplazamiento automático</label>}
    </section>
  );

  const check = module ? MODULE_CHECKS[module] : undefined;
  const notMicroPython = !connected && notice.startsWith(NOT_MICROPYTHON);
  const running = runningOnBoard[board] === program.id;
  const otherRunning = !!runningOnBoard[board] && !running;
  const preparing = task === "prepare";
  const ran = ranProgram === program.id;
  const works = verdict?.program === program.id ? verdict.works : undefined;
  const stepState = (done: boolean, active: boolean) => (done ? "done" : active ? "current" : "todo");
  const moduleGuide = check && (
    <div className={s.testGuide}>
      <ol className={s.testSteps}>
        <li data-state={stepState(connected, true)}>
          <h3>Conecta la placa a la computadora</h3>
          {connected
            ? <p className={s.testOk} role="status">✓ La placa está conectada y tiene MicroPython. No hace falta volver a conectarla en las demás pruebas.</p>
            : notMicroPython
              ? <div className={s.testFix} role="alert">
                  <h4>Esta placa todavía no tiene MicroPython</h4>
                  <p>Las pruebas funcionan con MicroPython. Instálalo una sola vez y vuelve a esta prueba.</p>
                  <div className={s.toolbar}><a href="#paso/programa">Instalar MicroPython</a></div>
                </div>
              : <>
                  {!installed[board] && (
                    <p className={s.testNeed}>
                      <strong>Antes de probar:</strong> la placa necesita MicroPython. Si aún no lo instalas, hazlo en <a href="#paso/programa">Carga el programa</a>. Si ya lo hiciste, continúa.
                    </p>
                  )}
                  <p>Con los cables del módulo ya puestos, conecta el cable USB‑C de la DualMCU ONE a tu computadora y pulsa el botón.</p>
                  <p className={s.testHint}>El navegador abrirá una ventana con una lista de puertos. Elige el que dice <strong>Board in FS mode</strong> o <strong>USB Serial</strong> y pulsa <strong>Conectar</strong>.</p>
                  {!connectionTarget && <div className={s.toolbar}>{connectionButton}</div>}
                  {notice && <p role="alert" className={s.testError}>{notice}</p>}
                  <p className={s.testHint}>¿La placa no aparece en la lista? Revisa que el cable USB‑C sea de datos (algunos solo cargan) y que no esté en modo BOOT.</p>
                </>}
        </li>
        <li data-state={stepState(ran, connected)}>
          <h3>Inicia la prueba</h3>
          <p>Este botón manda el programa de prueba a la placa y lo pone a funcionar. Puedes repetirlo las veces que quieras.</p>
          {check.requires && (
            <label className={s.testRequire}>
              <input type="checkbox" checked={confirmed === program.id} disabled={running}
                onChange={(event) => setConfirmed(event.target.checked ? program.id : undefined)} />
              <span><strong>Antes de iniciar:</strong> {check.requires}</span>
            </label>
          )}
          <div className={s.toolbar}>
            {running
              ? <button type="button" onClick={stop} disabled={task === "stop"}>{task === "stop" ? "Deteniendo…" : "■ Detener prueba"}</button>
              : <button type="button" className={s.main} aria-busy={preparing || undefined}
                  disabled={!connected || preparing || flashing || (!!check.requires && confirmed !== program.id)} onClick={run}>
                  {preparing
                    ? transfer !== undefined && transfer < 100 ? `Preparando la placa… ${transfer} %` : "Preparando la placa…"
                    : ran ? "▶ Iniciar otra vez" : "▶ Iniciar prueba"}
                </button>}
          </div>
          {preparing && (
            <p className={s.testHint} role="status">
              {notice || "Preparando…"} La primera vez se copian a la placa los archivos de la casa; tarda unos segundos. No cierres esta ventana.
            </p>
          )}
          {preparing && transfer !== undefined && transfer < 100 && <TransferProgress label="Copia de archivos a la placa" percent={transfer} />}
          {running && <p className={s.testHint}>La prueba está funcionando. Pulsa <strong>Detener prueba</strong> cuando termines de revisar.</p>}
          {otherRunning && !preparing && <p className={s.testHint}>Hay otra prueba funcionando en la placa. Al iniciar esta, la otra se detiene sola.</p>}
          {connected && notice && !preparing && <p role="status" className={s.notice}>{notice}</p>}
        </li>
        <li data-state={stepState(works === true, ran)}>
          <h3>Revisa el resultado</h3>
          <p><strong>Haz esto:</strong> {check.action}</p>
          <p><strong>Debe pasar:</strong> {check.expected}</p>
          <pre ref={outputRef} className={s.testOutput} tabIndex={0} aria-label={`Mensajes de ${BOARD_NAMES[board]}`}>
            {output || "Aquí aparecerán los mensajes que envía la placa."}
          </pre>
          {ran && works === undefined && (
            <div className={s.testVerdict} role="group" aria-label="¿Funcionó la prueba?">
              <span>¿Pasó lo que esperabas?</span>
              <button type="button" className={s.main} onClick={() => setVerdict({ program: program.id, works: true })}>Sí, funciona</button>
              <button type="button" onClick={() => setVerdict({ program: program.id, works: false })}>No funciona</button>
            </div>
          )}
          {works === true && (
            <p className={s.testOk} role="status">✓ ¡Listo! El módulo funciona. Detén la prueba y desconecta el USB antes de seguir armando.</p>
          )}
          {works === false && (
            <div className={s.testFix}>
              <h4>Revisa esto, en orden</h4>
              <ol>
                <li>Pulsa <strong>Detener prueba</strong> y desconecta el USB antes de tocar un cable.</li>
                {check.fixes.map((fix) => <li key={fix}>{fix}</li>)}
                <li>Vuelve a conectar y pulsa <strong>Iniciar otra vez</strong>.</li>
              </ol>
              <div className={s.toolbar}>
                {onShowWiring && <button type="button" onClick={onShowWiring}>Ver el cableado</button>}
                <a href="#diagnostico">Más soluciones</a>
              </div>
            </div>
          )}
        </li>
      </ol>
      <details key={program.id} className={s.disclosure}>
        <summary>Opciones avanzadas</summary>
        <div className={s.toolbar}>
          {connected && connectionButton}
          {clearOutputButton}
        </div>
        {commandForm}
        <p>{program.about} Archivo: <code>{program.file}</code></p>
        <textarea className={s.code} aria-label={`Código de ${program.file}`} value={code} spellCheck={false} autoCapitalize="off" wrap="off"
          onChange={(event) => setDrafts((previous) => ({ ...previous, [program.id]: event.target.value }))} />
        {program.id in drafts && <div className={s.toolbar}>
          <button type="button" disabled={busy} onClick={() => setDrafts(({ [program.id]: _, ...rest }) => rest)}>Restaurar código original</button>
        </div>}
      </details>
    </div>
  );

  return (
    <div className={s.page} data-board={board} data-embedded={module !== undefined || undefined} data-guide={guide || undefined} data-practice={practice || undefined}>
      {connectionTarget && createPortal(connectionButton, connectionTarget)}
      {!module && !practice && <div className={s.navigation}>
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
        {!guide && <div role="group" aria-label="Microcontrolador" className={s.group}>
          {BOARDS.map(({ id, label }) => (
            <button key={id} type="button" data-board={id} aria-pressed={board === id} disabled={flashing} onClick={() => chooseBoard(id)}>
              <span aria-hidden="true" className={s.boardDot} />
              {label}
              <span className={s.boardConnection}>{connections[id] ? "USB conectado" : "Sin conexión"}</span>
            </button>
          ))}
        </div>}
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
          ? "Después de grabar el RP2040 y esperar su reinicio, abre Cargar programa."
          : "Conecta el RP2040 por USB y pulsa Guardar y arrancar para copiar Casa completa."}
      </p>}
      {!module && !practice && activeView === "firmware" && installed[board] && (
        <p className={s.testOk} role="status">✓ Ya detectamos MicroPython en el {BOARD_NAMES[board]} de esta computadora. Solo vuelve a instalarlo si algo falla.</p>
      )}
      {activeView !== "cable" && (!serial || !window.isSecureContext) && <p role="status" className={s.notice}>Para usar el puerto serie, abre el sitio directamente en Chrome o Edge de escritorio mediante HTTPS o localhost.</p>}

      {!module && !practice && <div hidden={activeView !== "firmware"}>
        <div className={s.flashGrid}>
          {BOARDS.filter(({ id }) => !guide || id === "rp2").map(({ id }) => (
            <section key={id} data-board={id} className={`${s.panel} ${s.firmwarePanel}`} aria-labelledby={`mp-flash-${id}`}>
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
        moduleGuide
      ) : <div className={s.programArea} hidden={activeView !== "programas"}>
        <div className={s.workspace}>
          {guide && consolePanel}
          <EditorContainer className={s.panel} aria-labelledby="mp-programs">
            {guide
              ? <summary id="mp-programs">{board === "rp2" ? "Editar main.py" : "Configurar Wi-Fi y editar main.py"}</summary>
              : <>
            <header className={s.panelHead}>
              <h2 id="mp-programs">Editor MicroPython</h2>
              {practice && <label className={s.examplePicker}>
                <span>Qué quieres probar</span>
                <select value={program.id} disabled={busy} onChange={(event) => {
                  const id = event.target.value;
                  const targetBoard = PROGRAMS.find((item) => item.id === id)?.board ?? board;
                  chooseBoard(targetBoard);
                  setSelection((previous) => ({ ...previous, [targetBoard]: id }));
                  setNotices((previous) => ({ ...previous, [targetBoard]: "" }));
                }}>
                  <optgroup label="Pruebas">
                    {examples.filter(({ file }) => file !== "main.py").map((item) => (
                      <option key={item.id} value={item.id}>{item.title}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Programas de la casa">
                    {PROGRAMS.filter(({ file }) => file === "main.py").map((item) => (
                      <option key={item.id} value={item.id}>{item.title} · {BOARD_NAMES[item.board]}</option>
                    ))}
                  </optgroup>
                </select>
              </label>}
            </header>
            <div className={s.programActions}>
              {startsAlone && (
                <p className={s.setupSteps}>
                  {wifiConfig
                    ? "Aplica los datos de tu red en Configurar Wi-Fi, conecta el ESP32 por USB y pulsa Guardar y arrancar."
                    : "Conecta el RP2040 por USB y pulsa Guardar y arrancar. El taller cargará Casa completa y sus bibliotecas."}
                </p>
              )}
              {wifiConfig && (
                <div className={s.configuration}>
                  <button type="button" aria-expanded={editingWifi} onClick={() => {
                    if (editingWifi) {
                      setSsid("");
                      setPassword("");
                    }
                    setEditingWifi(!editingWifi);
                  }}>Configurar Wi-Fi</button>
                  {editingWifi && (
                    <form className={s.wifiForm} autoComplete="off" onSubmit={configureWifi}>
                      <p className={s.wifiPrivacy}>
                        <strong>Privacidad y uso educativo.</strong> El nombre y la clave de tu red permanecen temporalmente en el editor. Al pulsar <strong>Guardar y arrancar</strong>, se copian por USB al <code>main.py</code> del ESP32, donde la clave queda legible. La página no los envía a un servidor ni los guarda en el almacenamiento del sitio. Tu navegador o gestor de contraseñas podría conservar lo que escribes según su configuración. Usa una red de pruebas y evita compartir el código con tu clave.
                      </p>
                      <label>Red Wi-Fi de 2,4 GHz<input autoComplete="off" value={ssid} onChange={(event) => setSsid(event.target.value)} required /></label>
                      <label>Contraseña<input type="password" autoComplete="off" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
                      <button type="submit" disabled={busy}>Aplicar al código</button>
                    </form>
                  )}
                </div>
              )}
              <div className={s.toolbar} role="group" aria-label="Acciones del programa">
                {practice && (
                  <>
                    <label className={s.examplePicker}>
                      <span>Placa</span>
                      <select value={board} disabled={busy} onChange={(event) => chooseBoard(event.target.value as Platform)}>
                        {BOARDS.map(({ id }) => <option key={id} value={id}>{BOARD_NAMES[id]}</option>)}
                      </select>
                    </label>
                  </>
                )}
                {!connectionTarget && connectionButton}
                {!startsAlone && <button type="button" className={s.main} disabled={!ready} onClick={run}>Ejecutar</button>}
                {(!practice || startsAlone) && <button type="button" className={startsAlone ? s.main : undefined} disabled={!ready} onClick={copy}>
                  {startsAlone ? "Guardar y arrancar" : "Guardar en la placa"}
                </button>}
                {practice && !startsAlone && <a className={s.downloadCode}
                  href={`data:text/x-python;charset=utf-8,${encodeURIComponent(program.code)}`} download={program.file}>
                  Descargar código base
                </a>}
                {(!practice || task === "run" || task === "command") && <button type="button" disabled={!connected || (!!task && task !== "run" && task !== "command")} onClick={stop}>Detener</button>}
              </div>
              {board === "rp2" && !practice && (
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
              {!practice && notice && <p role="status" className={s.notice}>{notice}</p>}
              {!practice && transfer !== undefined && <TransferProgress label="Copia de archivos MicroPython" percent={transfer} />}
            </div>
              </>}
            <div className={s.ide}>
              {!guide && !practice && <nav className={s.files} aria-label="Archivos de ejemplo">
                <h3>Explorador</h3>
                {boardPrograms.map((item) => (
                  <button key={item.id} type="button" aria-pressed={item.id === program.id} disabled={busy} onClick={() => setSelection((previous) => ({ ...previous, [board]: item.id }))}>
                    <strong>{item.file}{item.id in drafts && " · editado"}</strong><span>{item.title}</span>
                  </button>
                ))}
              </nav>}
              <div className={s.editor}>
                <div className={s.fileTab}><span>{program.file}</span><span>Python</span></div>
                {(!practice || program.id in drafts) && <div className={s.editorHead}>
                  {!practice && <p>{program.about}</p>}
                  {program.id in drafts && <button type="button" disabled={busy} onClick={() => setDrafts(({ [program.id]: _, ...rest }) => rest)}>Restaurar</button>}
                </div>}
                <div className={s.codeSurface} data-numbered={practice || undefined}>
                  {practice && <pre className={s.lineNumbers} ref={lineNumbersRef} aria-hidden="true">
                    {code.split("\n").map((_, index) => index + 1).join("\n")}
                  </pre>}
                  <textarea className={s.code} aria-label={`Código de ${program.file}`} value={code} spellCheck={false} autoCapitalize="off" wrap="off"
                    onKeyDown={practice ? (event) => {
                      if (event.key !== "Enter" || (!event.ctrlKey && !event.metaKey)) return;
                      event.preventDefault();
                      if (ready && !startsAlone) void run();
                    } : undefined}
                    onScroll={practice ? (event) => {
                      if (lineNumbersRef.current) lineNumbersRef.current.scrollTop = event.currentTarget.scrollTop;
                    } : undefined}
                    onChange={(event) => setDrafts((previous) => ({ ...previous, [program.id]: event.target.value }))} />
                </div>
              </div>
            </div>
          </EditorContainer>

          {!guide && consolePanel}
          {practice && (
              <section className={s.testPreview} aria-labelledby="test-preview-heading">
                <header className={s.panelHead}>
                  <h2 id="test-preview-heading">{startsAlone ? "Programa de la casa" : "En prueba"}</h2>
                  <span className={s.testExample}>{program.title}</span>
                </header>
                <div className={s.testVisuals} data-preview={practicePreview ? true : undefined}>
                  <div className={s.testParts} data-many={previewParts.length > 2 || undefined}>
                    {previewParts.map((part) => {
                      const partLabel = BOARD_PART_LABEL[part] ?? MODULES.find(({ id }) => id === part)?.name;
                      const photo = partPhoto(part);
                      return (
                        <figure key={part}>
                          {photo && partLabel && <ExpandableImage src={photo} title={partLabel} compact />}
                          <figcaption>{partLabel}</figcaption>
                        </figure>
                      );
                    })}
                  </div>
                  {practicePreview}
                </div>
                {startsAlone && <p>Después de cargar el programa, abre <a href="#serial">Control de la casa</a>.</p>}
                {instructions && <div className={s.practiceInstructions} aria-label="Cómo hacer la prueba">
                  <p><strong>Necesitas</strong> {instructions.needs}</p>
                  <p><strong>Prueba</strong> {instructions.action}</p>
                  <p><strong>Resultado esperado</strong> {instructions.expected}</p>
                  {instructions.change && (
                    <details><summary>Qué puedes cambiar</summary><p>{instructions.change}</p></details>
                  )}
                </div>}
                {previewModule && <details className={s.disclosure} key={previewModule.id}>
                  <summary>Cableado de {previewModule.name}</summary>
                  <WiringDiagram module={previewModule} />
                  {previewModule.danger && <p className={s.notice}>{previewModule.danger}</p>}
                </details>}
              </section>
          )}
        </div>
      </div>}
    </div>
  );
}
