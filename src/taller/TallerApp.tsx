import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { DELICATE, REPO, SHOP, TROUBLE, WIKI, img, type ModuleId } from "@/content/kit";
import { loadManifest, type FirmwareManifest } from "@/features/flasher/manifest";
import { SerialPanel } from "@/features/serial/SerialPanel";
import { CadBrowser } from "@/features/cad/CadBrowser";
import { MicroPythonPage } from "@/features/micropython/MicroPythonPage";
import type { Platform } from "@/features/micropython/repl";
import { FirmwareSources } from "@/features/source/SourceCode";
import { AssemblyStage } from "./AssemblyStage";
import { ConnectionStage } from "./ConnectionStage";
import { DualMcuLabels } from "./DualMcuLabels";
import { Lesson } from "./Lesson";
import { PartView, isPartId } from "./PartView";
import { BoardStage, PartsStage, ReferenceStage } from "./Stages";
import { PART_INFO, STEPS, stepIndex, type PartId, type Phase } from "./steps";
import { StageTabs, Viewer3D } from "./Viewer3D";
import s from "./Taller.module.css";

type Extra = "serial" | "micropython" | "codigo" | "diagnostico" | "modelos";
type Route =
  | { kind: "step"; step: string; part?: PartId; usb?: boolean }
  | { kind: "extra"; page: Extra; item?: string };

const LEGACY: Record<string, string> = {
  antes: "piezas", ruta: "piezas", firmware: "programa", servo: "armado-8", armado: "armado-8",
  pines: "conexiones", checklist: "conexiones",
};

function readRoute(): Route {
  const [head = "", a, b] = window.location.hash.slice(1).split("/");
  if (head === "paso") {
    const step = STEPS[stepIndex(a)]!.id;
    return { kind: "step", step, part: isPartId(b) ? b : undefined, usb: b === "usb" };
  }
  // Enlaces anteriores a la página de pruebas separada.
  if (head === "serial" && a?.startsWith("prueba-")) return { kind: "step", step: STEPS[stepIndex(a.slice(7))]!.id, usb: true };
  if (head === "serial" || head === "micropython" || head === "codigo" || head === "diagnostico" || head === "modelos") return { kind: "extra", page: head, item: a };
  if (head === "fallas" || head === "cuidado") return { kind: "extra", page: "diagnostico" };
  if (head === "componentes" && isPartId(a)) return { kind: "step", step: PART_INFO[a].step, part: a };
  if (head === "armado" && a) return { kind: "step", step: STEPS[stepIndex(`armado-${a}`)]!.id };
  return { kind: "step", step: LEGACY[head] ?? "piezas" };
}

const go = (hash: string) => { window.location.hash = hash; };
const stepHash = (id: string, part?: PartId) => `#paso/${id}${part ? `/${part}` : ""}`;

const PHASE_CLASS: Record<Phase, string> = { Prepara: s.phasePrep!, "Arma y conecta": s.phaseBuild!, Revisa: s.phaseWire! };

export function TallerApp() {
  const [route, setRoute] = useState<Route>(readRoute);
  const [manifest, setManifest] = useState<FirmwareManifest | null>(null);
  const [assemblySelection, setAssemblySelection] = useState<{ step: string; module: ModuleId }>();
  const [guideOpen, setGuideOpen] = useState(true);
  const [programBoard, setProgramBoard] = useState<Platform>("rp2");
  const [wiring, setWiring] = useState<ModuleId>("rfid");
  const lessonRef = useRef<HTMLDivElement>(null);
  const lessonUsbRef = useRef<HTMLDivElement>(null);
  const [usbButtonTarget, setUsbButtonTarget] = useState<HTMLDivElement | null>(null);
  const stripRef = useRef<HTMLOListElement>(null);

  useEffect(() => { void loadManifest().then(setManifest); }, []);
  useEffect(() => {
    const sync = () => setRoute(readRoute());
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const stepId = route.kind === "step" ? route.step : "piezas";
  const index = stepIndex(stepId);
  const step = STEPS[index]!;
  const part = route.kind === "step" ? route.part : undefined;
  const guideCollapsed = !part && !guideOpen;
  const guideToggleLabel = guideCollapsed ? "Mostrar instrucciones" : "Ocultar instrucciones";
  const testable = index >= stepIndex("shield-3v3");
  const testInPanel = step.stage.kind === "house" && !!step.assembly?.modules?.length;
  const guidedTest = stepId === "shield-3v3" || stepId === "enciende";
  const usb = route.kind === "step" && route.usb === true && testable;

  useEffect(() => {
    lessonRef.current?.scrollTo({ top: 0 });
    if (usb && guidedTest) {
      lessonUsbRef.current?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (!window.matchMedia("(max-width: 979px)").matches) return;
    if (part) lessonRef.current?.closest("section")?.scrollIntoView({ block: "start" });
    else window.scrollTo({ top: 0 });
  }, [stepId, part, usb, guidedTest]);
  useEffect(() => {
    // Solo desplaza la tira; scrollIntoView movería también la ventana en móvil.
    const strip = stripRef.current;
    const tile = strip?.querySelector<HTMLElement>("[aria-current='step']")?.parentElement;
    if (strip && tile) strip.scrollTo({ left: tile.offsetLeft - (strip.clientWidth - tile.clientWidth) / 2, behavior: "smooth" });
  }, [stepId]);

  const openPart = useCallback((id: PartId) => go(stepHash(stepId, id)), [stepId]);
  const move = useCallback((delta: number) => {
    const next = STEPS[index + delta];
    if (next) go(stepHash(next.id));
  }, [index]);

  useEffect(() => {
    if (route.kind !== "step") return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.altKey || e.ctrlKey || e.metaKey || t.closest("input, select, textarea, dialog, [contenteditable]")) return;
      if (e.key === "Escape" && part) { go(stepHash(stepId)); return; }
      if (t.closest("[tabindex], summary")) return;
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [route.kind, part, stepId, move]);

  const stage = step.stage;
  const moduleIds = step.assembly?.modules;
  const selectedModule = moduleIds?.find((id) => id === part)
    ?? (assemblySelection?.step === stepId ? assemblySelection.module : moduleIds?.[0]);
  const selectAssemblyModule = (module: ModuleId) => setAssemblySelection({ step: stepId, module });
  const showReference = stage.kind === "reference" || stage.kind === "house";
  let stageView: ReactNode;
  switch (stage.kind) {
    case "parts": stageView = <PartsStage onPick={openPart} />; break;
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
    case "shield": stageView = <ConnectionStage selected={wiring} onSelect={setWiring} onPart={openPart} manifest={manifest} connectionTarget={usbButtonTarget} />; break;
    case "house": stageView = <AssemblyStage stepId={stepId} stage={stage} title={step.title} focus={part} moduleIds={moduleIds} selected={selectedModule} onSelect={selectAssemblyModule} onPick={openPart} testInPanel={testInPanel} openCode={testInPanel && usb} connectionTarget={usbButtonTarget} />; break;
  }

  return (
    <div className={s.app} data-monitor={route.kind === "extra" && route.page === "serial" ? true : undefined}>
      <header className={s.topbar}>
        <a className={s.brand} href={stepHash("piezas")} aria-label="UNIT Smart Home, inicio de la guía">
          <img src={img("unit-logo.png")} alt="" width="36" height="36" />
          <span className={s.brandName}>SMART<b>HOME</b></span>
          <span className={s.brandSub}>UNIT Electronics · guía de armado</span>
        </a>
        <nav className={s.nav} aria-label="Secciones">
          <a href={stepHash(stepId)} aria-current={route.kind === "step" ? "page" : undefined}>Guía</a>
          <a href="#micropython" aria-current={route.kind === "extra" && route.page === "micropython" ? "page" : undefined}>MicroPython</a>
          <a href="#serial" aria-current={route.kind === "extra" && route.page === "serial" ? "page" : undefined}>Control de la casa</a>
          <a href="#diagnostico" aria-current={route.kind === "extra" && route.page === "diagnostico" ? "page" : undefined}>Diagnóstico</a>
          <a href="#modelos" aria-current={route.kind === "extra" && route.page === "modelos" ? "page" : undefined}>Modelos 3D</a>
          <a className={s.navIcon} href={WIKI} target="_blank" rel="noopener noreferrer" aria-label="Documentación" title="Documentación">
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M3 4h4v16H3zM7 4h4v16H7zM11 6l4-2 7 14-4 2z" />
            </svg>
          </a>
          <a className={s.navIcon} href={SHOP} target="_blank" rel="noopener noreferrer" aria-label="Comprar kit" title="Comprar kit">
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M2 3h3l2.5 11h11l2.5-8H5.7" />
              <circle cx="9" cy="19" r="1.5" />
              <circle cx="18" cy="19" r="1.5" />
            </svg>
          </a>
        </nav>
      </header>

      {route.kind === "extra" ? <ExtraPage page={route.page} item={route.item} back={stepHash(stepId)} manifest={manifest} /> : (
        <>
          <main className={s.layout} data-guide-collapsed={guideCollapsed || undefined}>
            <section className={`${s.card} ${s.bench}`} aria-label="Taller"
              data-stage={stage.kind} data-reference={showReference || undefined}>
              <header className={s.benchHead}>
                <span className={s.badgeIcon} aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="M3 11.5 12 4l9 7.5M5.5 9.6V20h13V9.6M10 20v-5.5h4V20" /></svg>
                </span>
                <div>
                  <h2 className={s.cardTitle}>TALLER</h2>
                  <span className={s.benchSub}>Paso {index + 1} · {step.title}</span>
                </div>
                <div className={s.benchActions}>
                  {(testInPanel || guidedTest || stage.kind === "shield") && <div className={s.benchConnect} ref={setUsbButtonTarget} />}
                  {!part && (
                    <button type="button" className={s.guideToggle} aria-label={guideToggleLabel}
                      title={guideToggleLabel} aria-expanded={!guideCollapsed} aria-controls="taller-guide"
                      onClick={() => setGuideOpen((open) => !open)}>
                      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                        <path d="M4 6h16M4 12h16M4 18h16" />
                      </svg>
                    </button>
                  )}
                </div>
              </header>
              <div className={`${s.stage} ${stage.kind === "parts" || stage.kind === "board" ? s.stageScroll : ""}`}>{stageView}</div>
            </section>

            <section id="taller-guide" className={`${s.card} ${s.lesson}`} hidden={guideCollapsed} aria-labelledby={part ? "part-name" : "lesson-title"}>
              {!part && (
                <header className={s.lessonHead}>
                  <span className={s.badgeStep}>{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <span className={s.kicker}>{step.phase.toUpperCase()} · PASO {index + 1} DE {STEPS.length}</span>
                    <h1 className={s.lessonTitle} id="lesson-title">{step.title}</h1>
                  </div>
                </header>
              )}
              <div className={s.lessonBody} ref={lessonRef} aria-live="polite">
                {guidedTest && (
                  <div className={s.lessonUsb} ref={lessonUsbRef}>
                    <h2 className={s.cardTitle}>{stepId === "enciende" ? "Demo completa" : "Pruebas USB del RP2040"}</h2>
                    <SerialPanel assembly={{
                      modules: [], finish: stepId === "enciende",
                      connectionTarget: usbButtonTarget,
                    }} />
                  </div>
                )}
                {part
                  ? <PartView id={part} currentStep={stepId} onBack={() => go(stepHash(stepId))} onGo={(id) => go(stepHash(id))} />
                  : <Lesson step={step} onPart={openPart} onSelectModule={selectAssemblyModule} />}
              </div>
              <footer className={s.lessonFoot}>
                <button type="button" className={s.btnGhost} onClick={() => move(-1)} disabled={index === 0}>← Atrás</button>
                <span className={s.keys}><kbd>←</kbd><kbd>→</kbd> pasos</span>
                <button type="button" className={s.btnPrimary} onClick={() => move(1)} disabled={index === STEPS.length - 1}>Siguiente →</button>
              </footer>
            </section>
          </main>

          <nav className={`${s.card} ${s.timeline}`} aria-label="Pasos de la guía">
            <ol ref={stripRef} className={s.strip}>
              {STEPS.map((item, i) => (
                <li key={item.id} className={PHASE_CLASS[item.phase]}>
                  {(i === 0 || STEPS[i - 1]!.phase !== item.phase) && <span className={s.phaseLabel}>{item.phase}</span>}
                  <a href={stepHash(item.id)} aria-current={i === index ? "step" : undefined} data-done={i < index || undefined} className={s.stepTile}>
                    <span className={s.stepNum}>{i < index ? "✓" : String(i + 1).padStart(2, "0")}</span>
                    <span className={s.stepName}>{item.title}</span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </>
      )}
    </div>
  );
}

function ExtraPage({ page, item, back, manifest }: { page: Extra; item?: string; back: string; manifest: FirmwareManifest | null }) {
  if (page === "serial") {
    return <main className={`${s.card} ${s.monitor}`}><SerialPanel /></main>;
  }
  return (
    <main className={`${s.card} ${s.extra}`}>
      <a className={s.back} href={back}>← Volver a la guía</a>
      {page === "micropython" && (
        <>
          <h1 className={s.lessonTitle}>Taller de MicroPython</h1>
          <MicroPythonPage manifest={manifest} view={item === "firmware" ? "firmware" : "programas"} />
        </>
      )}
      {page === "codigo" && (
        <>
          <h1 className={s.lessonTitle}>Código del kit</h1>
          <p className={s.extraLead}>Consulta y descarga los programas MicroPython del RP2040 y del ESP32.</p>
          <FirmwareSources />
          <p className={s.links}><a href={REPO}>Repositorio GitHub</a><a href={WIKI}>Wiki DevLab</a><a href={SHOP}>Ficha oficial del kit</a></p>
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
