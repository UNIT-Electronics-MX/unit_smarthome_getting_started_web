import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { DELICATE, REPO, SHOP, TROUBLE, WIKI, img, type ModuleId } from "@/content/kit";
import { loadManifest, type FirmwareManifest } from "@/features/flasher/manifest";
import { SerialPanel } from "@/features/serial/SerialPanel";
import { CadBrowser } from "@/features/cad/CadBrowser";
import { FirmwareSources } from "@/features/source/SourceCode";
import { CASA_ALL_STEPS, CASA_PART_NODES } from "@/content/casa";
import { AssemblyStage } from "./AssemblyStage";
import { Casa3D } from "./Casa3D";
import { ConnectionStage } from "./ConnectionStage";
import { Lesson } from "./Lesson";
import { PartView, isPartId } from "./PartView";
import { BoardStage, PartsStage, ReferenceStage } from "./Stages";
import { PART_INFO, STEPS, stepIndex, type PartId, type Phase, type Step } from "./steps";
import { StageTabs, Viewer3D } from "./Viewer3D";
import s from "./Taller.module.css";

type Extra = "serial" | "codigo" | "diagnostico" | "modelos";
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
  if (head === "serial" || head === "codigo" || head === "diagnostico" || head === "modelos") return { kind: "extra", page: head, item: a };
  if (head === "fallas" || head === "cuidado") return { kind: "extra", page: "diagnostico" };
  if (head === "componentes" && isPartId(a)) return { kind: "step", step: PART_INFO[a].step, part: a };
  if (head === "armado" && a) return { kind: "step", step: STEPS[stepIndex(`armado-${a}`)]!.id };
  return { kind: "step", step: LEGACY[head] ?? "piezas" };
}

const go = (hash: string) => { window.location.hash = hash; };
const stepHash = (id: string, part?: PartId) => `#paso/${id}${part ? `/${part}` : ""}`;

/** Pasos con algo que comprobar por USB. */
const hasUsbTest = ({ id, assembly }: Step) => Boolean(assembly?.modules?.length) || id === "shield-3v3" || id === "enciende";

const PHASE_CLASS: Record<Phase, string> = { Prepara: s.phasePrep!, "Arma y conecta": s.phaseBuild!, Revisa: s.phaseWire! };

export function TallerApp() {
  const [route, setRoute] = useState<Route>(readRoute);
  const [manifest, setManifest] = useState<FirmwareManifest | null>(null);
  const [assemblySelection, setAssemblySelection] = useState<{ step: string; module: ModuleId }>();
  const [wiring, setWiring] = useState<ModuleId>("rfid");
  const lessonRef = useRef<HTMLDivElement>(null);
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
  const testable = hasUsbTest(step);
  const usb = route.kind === "step" && route.usb === true && testable;
  // Al abrirse por primera vez, el panel USB queda montado para conservar la conexión entre pestañas y pasos.
  const [usbOpened, setUsbOpened] = useState(false);
  if (usb && !usbOpened) setUsbOpened(true);

  useEffect(() => {
    lessonRef.current?.scrollTo({ top: 0 });
    if (!window.matchMedia("(max-width: 979px)").matches) return;
    if (part || usb) lessonRef.current?.closest("section")?.scrollIntoView({ block: "start" });
    else window.scrollTo({ top: 0 });
  }, [stepId, part, usb]);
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
  const selectedModule = assemblySelection?.step === stepId
    ? assemblySelection.module
    : moduleIds?.find((id) => id === "rfid");
  const selectAssemblyModule = (module: ModuleId) => setAssemblySelection({ step: stepId, module });
  const showReference = stage.kind === "reference" || stage.kind === "house";
  let stageView: ReactNode;
  switch (stage.kind) {
    case "parts": stageView = (
      <StageTabs key={stepId} tabs={[
        { id: "banco", label: "Piezas", content: <PartsStage onPick={openPart} /> },
        {
          id: "casa", label: "Casa 3D",
          hint: part ? `En azul, ${PART_INFO[part].name} en la casa terminada.` : "Así queda la casa terminada. Toca una pieza en «Piezas» para ubicarla aquí.",
          content: <Casa3D assembled={CASA_ALL_STEPS} focus={part ? CASA_PART_NODES[part] ?? [] : []} label="Casa terminada en 3D" />,
        },
      ]} />
    ); break;
    case "board": stageView = (
      <StageTabs key={stepId} tabs={[
        { id: "dualmcu", label: "DualMCU 3D", hint: "Gira la placa o abre «Botones y puertos» para ubicar USB C, BOOT y RP-RST.", content: <Viewer3D file="dualmcu.glb" label="DualMCU ONE en 3D" /> },
        { id: "botones", label: "Botones y puertos", content: <BoardStage /> },
      ]} />
    ); break;
    case "reference": stageView = step.id === "shield-3v3" ? (
      <StageTabs key={stepId} tabs={[
        { id: "modelo", label: "Shield 3D", hint: "En verde, el puente del 5V al 3V3. En rojo, bajo la placa, el pin 5V cortado.", content: <Viewer3D file="shield-3v3.glb" label="Sensor Shield V5 adaptado a 3.3 V" orbit="70deg 55deg auto" /> },
        { id: "diagrama", label: "Diagrama", content: <ReferenceStage images={stage.images} /> },
      ]} />
    ) : <ReferenceStage key={stepId} images={stage.images} />; break;
    case "shield": stageView = <ConnectionStage selected={wiring} onSelect={setWiring} onPart={openPart} />; break;
    case "house": stageView = <AssemblyStage key={stepId} stage={stage} title={step.title} focus={part} moduleIds={moduleIds} selected={selectedModule} onSelect={selectAssemblyModule} onPick={openPart} />; break;
  }

  return (
    <div className={s.app} data-usb={usb || undefined} data-monitor={route.kind === "extra" && route.page === "serial" ? true : undefined}>
      <header className={s.topbar}>
        <a className={s.brand} href={stepHash("piezas")} aria-label="UNIT Smart Home, inicio de la guía">
          <img src={img("unit-logo.png")} alt="" width="36" height="36" />
          <span className={s.brandName}>SMART<b>HOME</b></span>
          <span className={s.brandSub}>UNIT Electronics · guía de armado</span>
        </a>
        <nav className={s.nav} aria-label="Secciones">
          <a href={stepHash(stepId)} aria-current={route.kind === "step" ? "page" : undefined}>Guía</a>
          <a href="#codigo" aria-current={route.kind === "extra" && route.page === "codigo" ? "page" : undefined}>Código</a>
          <a href="#serial" aria-current={route.kind === "extra" && route.page === "serial" ? "page" : undefined}>Control de la casa</a>
          <a href="#diagnostico" aria-current={route.kind === "extra" && route.page === "diagnostico" ? "page" : undefined}>Diagnóstico</a>
          <a href="#modelos" aria-current={route.kind === "extra" && route.page === "modelos" ? "page" : undefined}>Modelos 3D</a>
          <a href={WIKI} target="_blank" rel="noopener noreferrer">Documentación</a>
          <a href={SHOP} target="_blank" rel="noopener noreferrer">Comprar kit</a>
        </nav>
      </header>

      {route.kind === "extra" ? <ExtraPage page={route.page} item={route.item} back={stepHash(stepId)} /> : (
        <>
          <main className={s.layout}>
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
              </header>
              <div className={`${s.stage} ${stage.kind === "parts" ? s.stageScroll : ""}`}>{stageView}</div>
            </section>

            <section className={`${s.card} ${s.lesson}`} aria-labelledby={part ? "part-name" : "lesson-title"}>
              {!part && (
                <header className={s.lessonHead}>
                  <span className={s.badgeStep}>{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <span className={s.kicker}>{step.phase.toUpperCase()} · PASO {index + 1} DE {STEPS.length}</span>
                    <h1 className={s.lessonTitle} id="lesson-title">{step.title}</h1>
                  </div>
                  {usb && (
                    <button type="button" className={s.menuButton} popoverTarget="pasos" aria-label="Pasos de la guía">
                      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
                    </button>
                  )}
                  {testable && (
                    <nav className={s.lessonTabs} aria-label="Contenido del paso">
                      <a href={stepHash(stepId)} aria-current={usb ? undefined : "true"}>Instrucciones</a>
                      <a href={`${stepHash(stepId)}/usb`} aria-current={usb ? "true" : undefined}>Probar por USB</a>
                    </nav>
                  )}
                </header>
              )}
              <div className={s.lessonBody} ref={lessonRef} aria-live="polite" hidden={usb}>
                {part
                  ? <PartView id={part} currentStep={stepId} onBack={() => go(stepHash(stepId))} onGo={(id) => go(stepHash(id))} />
                  : <Lesson step={step} manifest={manifest} onPart={openPart} onSelectModule={selectAssemblyModule} />}
              </div>
              {(usb || usbOpened) && (
                <div className={s.lessonBody} hidden={!usb}>
                  <SerialPanel assembly={{ modules: step.assembly?.modules ?? [], finish: stepId === "enciende" }} />
                </div>
              )}
              <footer className={s.lessonFoot}>
                <button type="button" className={s.btnGhost} onClick={() => move(-1)} disabled={index === 0}>← Atrás</button>
                <span className={s.keys}><kbd>←</kbd><kbd>→</kbd> pasos</span>
                <button type="button" className={s.btnPrimary} onClick={() => move(1)} disabled={index === STEPS.length - 1}>Siguiente →</button>
              </footer>
            </section>
          </main>

          <nav id="pasos" popover={usb ? "auto" : undefined} className={`${s.card} ${s.timeline}`} aria-label="Pasos de la guía">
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

function ExtraPage({ page, item, back }: { page: Extra; item?: string; back: string }) {
  if (page === "serial") {
    return <main className={`${s.card} ${s.monitor}`}><SerialPanel /></main>;
  }
  return (
    <main className={`${s.card} ${s.extra}`}>
      <a className={s.back} href={back}>← Volver a la guía</a>
      {page === "codigo" && (
        <>
          <h1 className={s.lessonTitle}>Código del kit</h1>
          <p className={s.extraLead}>Elige un programa para leerlo o descargarlo y ábrelo en Arduino IDE.</p>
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
