import { TEST_AT_END } from "@/features/micropython/moduleChecks";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CASA_ALL_STEPS } from "@/content/casa";
import { DELICATE, MODULES, REPO, SHOP, TROUBLE, WIKI, img, type ModuleId } from "@/content/kit";
import { loadManifest, type FirmwareManifest } from "@/features/flasher/manifest";
import { SerialPanel } from "@/features/serial/SerialPanel";
import { CadBrowser } from "@/features/cad/CadBrowser";
import { MicroPythonPage } from "@/features/micropython/MicroPythonPage";
import type { Platform } from "@/features/micropython/repl";
import { FirmwareSources } from "@/features/source/SourceCode";
import { ManualDialog } from "@/ui/ManualDialog";
import { Casa3D } from "./Casa3D";
import { AssemblyStage } from "./AssemblyStage";
import { ConnectionPanel, ConnectionStage } from "./ConnectionStage";
import { DualMcuLabels } from "./DualMcuLabels";
import { Lesson } from "./Lesson";
import { PartView, isPartId } from "./PartView";
import { BoardStage, ReferenceStage } from "./Stages";
import { PART_INFO, STEPS, stepIndex, type PartId } from "./steps";
import { useProgress } from "./progress";
import { StageTabs, Viewer3D } from "./Viewer3D";
import s from "./Taller.module.css";

type Extra = "serial" | "micropython" | "codigo" | "diagnostico" | "modelos";
/** Panel de un módulo dentro de un paso: su cableado o su prueba USB. */
type Panel = { module: ModuleId; test: boolean };
type Route =
  | { kind: "step"; step: string; part?: PartId; usb?: boolean; panel?: Panel }
  | { kind: "extra"; page: Extra; item?: string };

const LEGACY: Record<string, string> = {
  antes: "piezas", ruta: "piezas", firmware: "programa", servo: "armado-2", armado: "armado-8",
  pines: "conexiones", checklist: "conexiones",
};

/** Pasos numerados de la guía (sin las dos vistas generales de la casa). */
const GUIDE = STEPS.slice(2);
const isModuleId = (value: string | undefined): value is ModuleId => MODULES.some(({ id }) => id === value);

/**
 * #paso/<paso>                      lección
 * #paso/<paso>/<pieza>              ficha de una pieza
 * #paso/<paso>/cableado/<módulo>    cableado de un módulo
 * #paso/<paso>/prueba/<módulo>      prueba USB de un módulo
 * #paso/<paso>/usb                  prueba guiada del paso
 */
function stepRoute(id: string | undefined, sub?: string, item?: string): Route {
  const step = STEPS[stepIndex(id)]!;
  if (step.stage.kind === "house" && step.stage.structure) return { kind: "step", step: step.id };
  if ((sub === "cableado" || sub === "prueba") && isModuleId(item)) {
    return { kind: "step", step: step.id, panel: { module: item, test: sub === "prueba" && (step.id === "enciende" || !TEST_AT_END.includes(item)) } };
  }
  const first = step.stage.kind === "house" ? step.assembly?.modules?.[0] : undefined;
  if (sub === "usb" && first) return { kind: "step", step: step.id, panel: { module: first, test: step.id === "enciende" || !TEST_AT_END.includes(first) } };
  return { kind: "step", step: step.id, part: isPartId(sub) ? sub : undefined, usb: sub === "usb" };
}

function readRoute(): Route {
  const [head = "", a, b, c] = window.location.hash.slice(1).split("/");
  if (head === "paso") return stepRoute(a === "armado-8" && b === "usb" ? "armado-2" : a, b, c);
  // Enlaces anteriores a la página de pruebas separada.
  if (head === "serial" && a?.startsWith("prueba-")) return stepRoute(a.slice(7), "usb");
  if (head === "serial" || head === "micropython" || head === "codigo" || head === "diagnostico" || head === "modelos") return { kind: "extra", page: head, item: a };
  if (head === "fallas" || head === "cuidado") return { kind: "extra", page: "diagnostico" };
  if (head === "componentes" && isPartId(a)) return { kind: "step", step: PART_INFO[a].step, part: a };
  if (head === "armado" && a) return { kind: "step", step: STEPS[stepIndex(`armado-${a}`)]!.id };
  return { kind: "step", step: LEGACY[head] ?? "piezas" };
}

const go = (hash: string) => { window.location.hash = hash; };
/** Cambia la URL sin agregar una entrada al historial (cambios de pestaña o de módulo). */
const swap = (hash: string) => { window.location.replace(hash); };
const stepHash = (id: string, part?: PartId) => `#paso/${id}${part ? `/${part}` : ""}`;
const panelHash = (id: string, panel: Panel) => `#paso/${id}/${panel.test ? "prueba" : "cableado"}/${panel.module}`;
const hasOverlay = (r: Route) => r.kind === "step" && !!(r.part || r.panel || r.usb);

export function TallerApp() {
  const [structureStep, setStructureStep] = useState<number>();
  const [route, setRoute] = useState<Route>(readRoute);
  const [manifest, setManifest] = useState<FirmwareManifest | null>(null);
  const [assemblySelection, setAssemblySelection] = useState<{ view: string; module: ModuleId }>();
  const [programBoard, setProgramBoard] = useState<Platform>("rp2");
  const [wiring, setWiring] = useState<ModuleId>("rfid");
  const lessonRef = useRef<HTMLDivElement>(null);
  const lessonUsbRef = useRef<HTMLDivElement>(null);
  const [usbButtonTarget, setUsbButtonTarget] = useState<HTMLDivElement | null>(null);
  /** true si la ficha o el panel abierto vino de la lección del mismo paso: cerrar = volver atrás en el historial. */
  const overlayFromLesson = useRef(false);
  const progress = useProgress();
  const { visit, setDone } = progress;

  useEffect(() => { void loadManifest().then(setManifest); }, []);
  useEffect(() => {
    let previous = readRoute();
    const sync = () => {
      const next = readRoute();
      overlayFromLesson.current = hasOverlay(next)
        && previous.kind === "step" && next.kind === "step" && previous.step === next.step
        && (!hasOverlay(previous) || overlayFromLesson.current);
      previous = next;
      setRoute(next);
    };
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const lastStep = STEPS[stepIndex(progress.last)]!;
  const stepId = route.kind === "step" ? route.step : lastStep.id;
  const index = stepIndex(stepId);
  const step = STEPS[index]!;
  const overview = stepId === "piezas" || stepId === "estructura";
  const part = route.kind === "step" ? route.part : undefined;
  const panel = route.kind === "step" ? route.panel : undefined;
  const guidedTest = stepId === "shield-3v3" || stepId === "enciende";
  const usb = route.kind === "step" && route.usb === true;

  // Las dos vistas generales no cuentan como avance: así la portada puede ofrecer retomar el último paso.
  useEffect(() => { if (route.kind === "step" && GUIDE.some(({ id }) => id === route.step)) visit(route.step); }, [route, visit]);

  /** Cierra la ficha o el panel y vuelve a la lección del paso. */
  const closeOverlay = useCallback(() => {
    if (overlayFromLesson.current) window.history.back();
    else swap(stepHash(stepId));
  }, [stepId]);

  useEffect(() => {
    const lesson = lessonRef.current;
    lesson?.scrollTo({ top: 0 });
    if (part) lesson?.querySelector<HTMLElement>("#part-name")?.focus({ preventScroll: true });
    if (usb && guidedTest) {
      lessonUsbRef.current?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (!window.matchMedia("(max-width: 979px)").matches) return;
    if (part) lessonRef.current?.closest("section")?.scrollIntoView({ block: "start" });
    else window.scrollTo({ top: 0 });
  }, [stepId, part, usb, guidedTest]);
  const openPart = useCallback((id: PartId) => go(stepHash(stepId, id)), [stepId]);
  const move = useCallback((delta: number) => {
    const next = STEPS[index + delta];
    // Avanzar marca el paso actual como terminado; así la guía sabe dónde te quedaste.
    if (delta > 0 && index >= 2) setDone(STEPS[index]!.id, true);
    if (next) go(stepHash(next.id));
  }, [index, setDone]);

  useEffect(() => {
    if (route.kind !== "step") return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.altKey || e.ctrlKey || e.metaKey || t.closest("input, select, textarea, dialog, [contenteditable]")) return;
      if (e.key === "Escape" && part) { closeOverlay(); return; }
      if (t.closest("[tabindex], summary")) return;
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [route.kind, part, move, closeOverlay]);

  const stage = step.stage;
  const moduleIds = step.assembly?.modules;
  const selectedModule = panel?.module
    ?? moduleIds?.find((id) => id === part)
    ?? (assemblySelection?.view === stepId ? assemblySelection.module : moduleIds?.[0]);
  const assemblyModule = selectedModule && PART_INFO[selectedModule].module;
  const showWiring = step.stage.kind === "house" && !part && !!panel;
  const showTest = !!panel?.test;
  const canTest = selectedModule && (stepId === "enciende" || !TEST_AT_END.includes(selectedModule));
  /** Abre el cableado o la prueba de un módulo del paso; queda en la URL. */
  const openModule = (module: ModuleId, test: boolean) => {
    setAssemblySelection({ view: stepId, module });
    go(panelHash(stepId, { module, test }));
  };
  const shieldModule = panel?.module ?? wiring;
  const selectShieldModule = (module: ModuleId) => {
    setWiring(module);
    swap(panelHash(stepId, { module, test: false }));
  };
  const showReference = stage.kind === "reference" || stage.kind === "house";
  let stageView: ReactNode;
  switch (stage.kind) {
    case "board": stageView = (
      <div className={s.programStage}>
        <div className={s.boardReference}>
          <StageTabs key={stepId} tabs={[
            {
              id: "dualmcu",
              label: "DualMCU 3D",
              hint: programBoard === "rp2"
                ? "Conecta el USB-C. Mantén BOOT, pulsa y suelta RP-RST y luego suelta BOOT para instalar MicroPython."
                : "Usa el mismo USB-C para programar el ESP32. FLASH y RST están debajo del módulo. El enlace con el RP2040 va por la UART interna de la placa.",
              content: <Viewer3D file="dualmcu.glb" label={`DualMCU ONE con conexiones del ${programBoard === "rp2" ? "RP2040" : "ESP32"}`} orbit="-65deg 23deg auto">
                <DualMcuLabels board={programBoard} />
              </Viewer3D>,
            },
            { id: "botones", label: "Botones y puertos", content: <BoardStage board={programBoard} /> },
          ]} />
        </div>
        <MicroPythonPage manifest={manifest} view="firmware" guide selectedBoard={programBoard} onBoardChange={setProgramBoard} />
      </div>
    ); break;
    case "reference": stageView = step.id === "shield-3v3" ? (
      <StageTabs key={stepId} tabs={[
        { id: "modelo", label: "Shield 3D", hint: "En verde, el puente del 5V al 3V3. En rojo, bajo la placa, el pin 5V cortado.", content: <Viewer3D file="shield-3v3.glb" label="Sensor Shield V5 adaptado a 3.3 V" orbit="70deg 55deg auto" /> },
        { id: "diagrama", label: "Diagrama", content: <ReferenceStage images={stage.images} /> },
      ]} />
    ) : <ReferenceStage key={stepId} images={stage.images} />; break;
    case "shield": stageView = <ConnectionStage key={stepId} selected={shieldModule} onSelect={selectShieldModule} onPart={openPart} />; break;
    case "house": stageView = <AssemblyStage stepId={stepId} structureStep={structureStep} stage={stage} title={step.title} focus={part} moduleId={selectedModule} onPick={openPart} />; break;
  }

  return (
    <div className={s.app} data-monitor={route.kind === "extra" && route.page === "serial" ? true : undefined}>
      <header className={s.topbar}>
        <a className={s.brand} href={stepHash("piezas")} aria-label="UNIT Smart Home, inicio de la guía">
          <img src={img("unit-logo.png")} alt="" width="36" height="36" />
          <span className={s.brandName}>SMART<b>HOME</b></span>
          <span className={s.brandSub}>UNIT Electronics · Arma y aprende</span>
        </a>
        <nav className={s.nav} aria-label="Secciones">
          {route.kind === "extra" && <a href={stepHash(stepId)}>← Volver al paso</a>}
          <a href={stepHash("conexiones")} aria-current={route.kind === "step" && stepId === "conexiones" ? "page" : undefined}>Conexiones</a>
          <a href="#codigo" aria-current={route.kind === "extra" && route.page === "codigo" ? "page" : undefined}>Código</a>
          <details className={s.resources}>
            <summary>Recursos</summary>
            <div className={s.resourceMenu} onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}>
              <a href="#micropython">MicroPython</a>
              <a href="#serial">Control de la casa</a>
              <a href="#diagnostico">Diagnóstico</a>
              <a href="#modelos">Modelos 3D</a>
              <a href={WIKI} target="_blank" rel="noopener noreferrer">Documentación</a>
              <a href={SHOP} target="_blank" rel="noopener noreferrer">Comprar kit</a>
              <button type="button" className={s.resourceReset} onClick={() => {
                if (window.confirm("¿Borrar el progreso guardado de la guía?")) progress.reset();
              }}>Reiniciar progreso</button>
            </div>
          </details>
        </nav>
      </header>

      {route.kind === "extra" ? <ExtraPage page={route.page} item={route.item} backStep={stepId} manifest={manifest} /> : (
        <>
          <main className={s.layout} data-overview={overview || undefined}>
            <section className={`${s.card} ${s.bench}`} aria-label="Taller"
              data-stage={stage.kind} data-reference={showReference || undefined}>
              <div className={`${s.stage} ${stage.kind === "board" ? s.stageScroll : ""}`}>{stageView}</div>
            </section>

            <section id="taller-guide" className={`${s.card} ${s.lesson}`} data-part={part ? true : undefined} aria-labelledby={part ? "part-name" : "lesson-title"}>
              {!part && (
                <header className={s.lessonHead}>
                  {!overview && (
                    <>
                      <ol className={s.progress} aria-label="Progreso de la guía">
                        {GUIDE.map((item, i) => {
                          const done = progress.done.has(item.id);
                          const label = `Paso ${i + 1}: ${item.title}${done ? " (terminado)" : ""}`;
                          return (
                            <li key={item.id}>
                              <a href={stepHash(item.id)} title={label} aria-label={label}
                                aria-current={item.id === stepId ? "step" : undefined} data-done={done || undefined} />
                            </li>
                          );
                        })}
                      </ol>
                      <div className={s.stepStatus}>
                        <span className={s.kicker}>{step.phase} · Paso {index - 1} de {GUIDE.length}</span>
                        <button type="button" className={s.doneToggle} aria-pressed={progress.done.has(stepId)}
                          title={progress.done.has(stepId) ? "Vuelve a dejar este paso como pendiente" : "Marca este paso como terminado"}
                          onClick={() => setDone(stepId, !progress.done.has(stepId))}>
                          {progress.done.has(stepId) ? "✓ Terminado · Desmarcar" : "Marcar como terminado"}
                        </button>
                      </div>
                    </>
                  )}
                  <h1 className={s.lessonTitle} id="lesson-title">{step.title}</h1>
                </header>
              )}
              <div className={s.lessonBody} ref={lessonRef} aria-live="polite">
                {overview && !part && <ResumeCard last={lastStep} done={progress.done} />}
                {part
                  ? <PartView key={part} id={part} currentStep={stepId} onBack={closeOverlay} />
                  : <Lesson key={stepId} step={step} structureStep={structureStep} onStructureStep={setStructureStep} onPart={openPart} onSelectModule={openModule} />}
                {usb && guidedTest && (
                  <div className={s.lessonUsb} ref={lessonUsbRef}>
                    <div className={s.benchConnect} ref={setUsbButtonTarget} />
                    <h2>{stepId === "enciende" ? "Demo completa" : "Pruebas USB del RP2040"}</h2>
                    <SerialPanel assembly={{
                      modules: [], finish: stepId === "enciende",
                      connectionTarget: usbButtonTarget,
                    }} />
                  </div>
                )}
              </div>
              <footer className={s.lessonFoot}>
                {!overview && (
                  <>
                    <button type="button" className={s.btnGhost} onClick={() => move(-1)}>← Atrás</button>
                    {index === STEPS.length - 1
                      ? <button type="button" className={s.btnPrimary} onClick={() => setDone(stepId, true)} disabled={progress.done.has(stepId)}>
                          {progress.done.has(stepId) ? "✓ Guía terminada" : "Terminar guía"}
                        </button>
                      : <button type="button" className={s.btnPrimary} onClick={() => move(1)}>Siguiente →</button>}
                  </>
                )}
                <label className={s.stepPicker}>
                  <span className="visually-hidden">Ir al paso</span>
                  <select value={stepId} onChange={(event) => go(stepHash(event.target.value))}>
                    <optgroup label="Vistas de la Smart Home">
                      <option value="piezas">Módulos y pruebas</option>
                      <option value="estructura">Ensamble 3D</option>
                    </optgroup>
                    <optgroup label="Programa, módulos y conexiones">
                      {GUIDE.map((item, i) => (
                        <option value={item.id} key={item.id}>
                          {progress.done.has(item.id) ? "✓ " : ""}{i + 1}. {item.title}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>
              </footer>
            </section>
          </main>

          {showWiring && assemblyModule && (
            <ManualDialog title={`${assemblyModule.name} · ${step.title}`} onClose={closeOverlay}>
              <ConnectionPanel module={assemblyModule} onPart={(id) => swap(stepHash(stepId, id))}
                code={canTest ? <MicroPythonPage manifest={null} view="programas" module={assemblyModule.id} visible={showTest}
                  onShowWiring={() => swap(panelHash(stepId, { module: assemblyModule.id, test: false }))} /> : undefined}
                codeVisible={showTest} onCodeChange={(test) => swap(panelHash(stepId, { module: assemblyModule.id, test }))} />
            </ManualDialog>
          )}
        </>
      )}
    </div>
  );
}

/** Punto de entrada en la portada: retoma el último paso o empieza la guía. */
function ResumeCard({ last, done }: { last: (typeof STEPS)[number]; done: ReadonlySet<string> }) {
  const finished = GUIDE.filter(({ id }) => done.has(id)).length;
  const started = GUIDE.includes(last);
  const target = started ? last : GUIDE[0]!;
  // Un paso anterior que quedó sin terminar (por ejemplo, si se pulsó Siguiente y luego se desmarcó).
  const pending = started ? GUIDE.slice(0, GUIDE.indexOf(last)).find(({ id }) => !done.has(id)) : undefined;
  return (
    <>
      <a className={s.resume} href={stepHash(target.id)}>
        <span>{started ? "Continúa donde te quedaste" : "Empieza la guía paso a paso"}</span>
        <strong>Paso {GUIDE.indexOf(target) + 1} · {target.title} →</strong>
        {finished > 0 && <small>{finished} de {GUIDE.length} pasos terminados</small>}
      </a>
      {pending && (
        <a className={s.pending} href={stepHash(pending.id)}>
          Tienes pendiente el paso {GUIDE.indexOf(pending) + 1} · {pending.title} →
        </a>
      )}
    </>
  );
}

function ExtraPage({ page, item, backStep, manifest }: { page: Extra; item?: string; backStep: string; manifest: FirmwareManifest | null }) {
  const back = stepHash(backStep);
  const [showSources, setShowSources] = useState(false);
  const codePart = page === "codigo" && isPartId(item) ? PART_INFO[item] : undefined;
  const practiceModule = codePart?.module?.id ?? (codePart?.id === "hub" ? "pca" : undefined);
  if (page === "serial") {
    return <main className={`${s.card} ${s.monitor}`}><SerialPanel /></main>;
  }
  return (
    <main className={`${s.card} ${s.extra}`} data-code={page === "codigo" || undefined}>
      {page !== "codigo" && <a className={s.back} href={back}>← Volver a la guía</a>}
      {page === "micropython" && (
        <>
          <h1 className={s.lessonTitle}>Taller de MicroPython</h1>
          <MicroPythonPage manifest={manifest} view={item === "firmware" ? "firmware" : "programas"} />
        </>
      )}
      {page === "codigo" && (
        <>
          <header className={s.codeHeader}>
            <h1>MicroPython</h1>
            {codePart && <a href={stepHash(backStep, codePart.id)}>← Volver a la pieza</a>}
            <a href="#paso/programa">Instalar MicroPython</a>
            <button type="button" className={s.codeSources} aria-haspopup="dialog" onClick={() => setShowSources(true)}>Archivos del kit</button>
          </header>
          <MicroPythonPage key={codePart?.id ?? "codigo"} manifest={manifest} view="programas" practice practiceModule={practiceModule}
            practicePreview={
              <div className={s.codeThumbnail} role="group" aria-label="Miniatura 3D">
                <Casa3D compact assembled={CASA_ALL_STEPS} label="Casa armada en 3D" />
              </div>
            } />
          {showSources && (
            <ManualDialog title="Archivos del kit" onClose={() => setShowSources(false)}>
              <FirmwareSources />
              <p className={s.links}><a href={REPO}>Repositorio GitHub</a><a href={WIKI}>Wiki DevLab</a><a href={SHOP}>Ficha oficial del kit</a></p>
            </ManualDialog>
          )}
        </>
      )}
      {page === "diagnostico" && (
        <>
          <h1 className={s.lessonTitle}>Diagnóstico</h1>
          <p className={s.extraLead}>Desconecta la alimentación antes de revisar el cableado.</p>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th>Síntoma</th><th>Causa probable</th><th>Qué revisar</th></tr></thead>
              <tbody>{TROUBLE.map((row) => <tr key={row.what}><td>{row.what}</td><td>{row.why}</td><td>{row.fix}</td></tr>)}</tbody>
            </table>
          </div>
          <h2 className={s.extraH}>Conexiones que debes revisar</h2>
          <div className={s.care}>
            {DELICATE.map((d) => (
              <article key={d.id} className={s.careCard}>
                <img src={img(d.image)} alt={d.title} loading="lazy" />
                <div><h3>{d.title}</h3><ul>{d.points.map((p) => <li key={p}>{p}</li>)}</ul></div>
              </article>
            ))}
          </div>
        </>
      )}
      {page === "modelos" && (
        <>
          <h1 className={s.lessonTitle}>Modelos 3D</h1>
          <CadBrowser modelId={item} />
        </>
      )}
    </main>
  );
}
