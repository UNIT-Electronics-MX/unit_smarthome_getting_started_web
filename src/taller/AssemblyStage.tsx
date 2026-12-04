import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { CASA_PART_NODES } from "@/content/casa";
import { type ModuleId } from "@/content/kit";
import { MicroPythonPage } from "@/features/micropython/MicroPythonPage";
import { ShieldBoard } from "@/features/pinmap/ShieldBoard";
import { DiagramScaleControls, type DiagramScale } from "@/ui/DiagramViewport";
import { ConnectionPanel } from "./ConnectionStage";
import { PcaChannelMap, usesPcaChannelMap } from "./PcaChannelMap";
import connectionStyles from "./ConnectionStage.module.css";
import { HouseStage } from "./HouseStage";
import { PART_INFO, partIdOf, type PartId, type Stage } from "./steps";
import s from "./Taller.module.css";
import layout from "./Stages.module.css";

type Main = "montaje" | "ilustracion" | "shield" | "pca";

const Casa3D = lazy(() => import("./Casa3D").then(({ Casa3D }) => ({ default: Casa3D })));

const STARTER_FOCUS = ["pca", "servo"].flatMap((id) => CASA_PART_NODES[id] ?? []);

export function AssemblyStage({ stepId, stage, title, focus, moduleIds, selected, onSelect, onPick, testInPanel, openCode, connectionTarget }: {
  stepId: string;
  stage: Extract<Stage, { kind: "house" }>;
  title: string;
  /** Pieza abierta en la ficha que determina el pinout visible. */
  focus?: PartId;
  moduleIds?: readonly ModuleId[];
  selected?: ModuleId;
  onSelect: (id: ModuleId) => void;
  onPick: (id: PartId) => void;
  testInPanel?: boolean;
  openCode?: boolean;
  connectionTarget?: HTMLElement | null;
}) {
  const defaultView = moduleIds?.length ? "shield" : "ilustracion";
  const [codeVisible, setCodeVisible] = useState(true);
  useEffect(() => { if (openCode) setCodeVisible(true); }, [openCode]);
  const mapButton = useRef<HTMLButtonElement>(null);
  const [display, setDisplay] = useState<{ step: string; main: Main; flipped: boolean; scale: DiagramScale; hover?: string }>({
    step: stepId, main: defaultView, flipped: false, scale: 100,
  });
  const current: typeof display = display.step === stepId ? display : { step: stepId, main: defaultView, flipped: false, scale: 100 };
  const { main, flipped, scale, hover } = current;
  const setHover = (next?: string) => setDisplay({ ...current, hover: next });
  const setScale = (next: DiagramScale) => setDisplay({ ...current, scale: next });
  const view = flipped ? (stage.view === "front" ? "back" : "front") : stage.view;
  const modules = moduleIds?.map((id) => PART_INFO[id].module!) ?? [];
  const module = modules.find(({ id }) => id === focus) ?? modules.find(({ id }) => id === selected) ?? modules[0];
  const starter = moduleIds?.includes("pca") && moduleIds.includes("servo");
  const pcaMap = usesPcaChannelMap(module?.id);
  const showingMap = main === "shield" || main === "pca";
  const mapLabel = main === "pca" ? "Mapa del PCA9685" : "Mapa del Shield";
  const focusedPart = focus ?? (starter ? undefined : module?.id);
  const focusNodes = focusedPart ? CASA_PART_NODES[focusedPart] ?? [] : starter ? STARTER_FOCUS : [];

  const show = (next: Main) => {
    setDisplay({ ...current, main: next, hover: undefined });
  };

  const rotate = (
    <button type="button" className={s.tool} aria-pressed={flipped} aria-label="Girar la vista"
      onClick={() => setDisplay({ ...current, flipped: !flipped, hover: undefined })}>
      Girar
    </button>
  );
  const views = (
    <div className={s.viewSwitch} role="group" aria-label="Vista del paso">
      {module && <button ref={mapButton} type="button" className={s.tool} aria-pressed={main === "shield"} onClick={() => show("shield")}>Mapa del Shield</button>}
      {pcaMap && <button type="button" className={s.tool} aria-pressed={main === "pca"} onClick={() => show("pca")}>{starter ? "PCA9685 y servo" : "Mapa del PCA9685"}</button>}
      {!module && main === "montaje" && (
        <button type="button" className={s.tool} onClick={() => show("ilustracion")}>Volver al paso</button>
      )}
      {!module && main === "ilustracion" && (
        <button type="button" className={s.tool} onClick={() => show("montaje")}>Montaje 3D del paso</button>
      )}
    </div>
  );
  const illustration = (
    <HouseStage assembled={stage.assembled} view={view} scale={main === "ilustracion" ? scale : undefined} lit={stage.lit} highlight={!stage.lit}
      onPick={(pick) => onPick(partIdOf(pick))} onHover={setHover}
      label={`Montaje hasta ${title}, vista ${view === "front" ? "de frente" : "desde atrás"}`} />
  );
  const hint = hover ?? (stage.lit ? "Kit en funcionamiento" : "En amarillo, las piezas nuevas.");
  return (
    <div className={layout.reference} data-preview={module ? true : undefined} data-split={module ? true : undefined}>
      <section className={s.expandedModel} aria-label={showingMap ? mapLabel : main === "montaje" ? "Montaje 3D del paso" : "Ilustración de montaje"}>
        <header className={s.modelToolbar}>
          {views}
          {!showingMap && rotate}
          {main === "ilustracion" && <DiagramScaleControls scale={scale} onScale={setScale} />}
        </header>
        <div className={showingMap ? connectionStyles.assemblyMapWithPreview : s.modelCanvas}>
          {showingMap
            ? <>
                <div className={connectionStyles.assemblyMap}>
                  {main === "pca" ? <PcaChannelMap module={starter ? "servo" : module?.id} /> : <ShieldBoard fit module={module} />}
                </div>
                <button type="button" className={`${s.tool} ${connectionStyles.assemblyThumbnail}`} onClick={() => {
                  show("montaje");
                  mapButton.current?.focus({ preventScroll: true });
                }}>
                  <span className={connectionStyles.assemblyThumbnailImage} aria-hidden="true">
                    <HouseStage assembled={stage.assembled} view={view} lit={stage.lit} highlight={!stage.lit} label={title} />
                  </span>
                  <span>Montaje de este paso<small>{title}</small></span>
                </button>
              </>
            : main === "montaje"
              ? <Suspense fallback={<p role="status">Cargando montaje 3D…</p>}>
                  <Casa3D assembled={stage.assembled} current={stage.lit || starter ? undefined : stage.assembled.at(-1)}
                    focus={focusNodes} back={view === "back"} label={`Montaje 3D hasta ${title}`} />
                </Suspense>
              : illustration}
        </div>
        {main === "ilustracion" && <p className={s.modelHint}>{hint}</p>}
      </section>
      {module && (
        <ConnectionPanel module={module} onPart={onPick} assembly
          code={testInPanel && (
            <MicroPythonPage manifest={null} view="programas" module={module.id} visible={codeVisible}
              connectionTarget={connectionTarget} onConnect={() => setCodeVisible(true)} />
          )}
          codeVisible={testInPanel && codeVisible} onCodeChange={setCodeVisible}
          picker={modules.length > 1 && (
            <div className={connectionStyles.assemblyPicker} role="group" aria-label="Componente para conectar y probar">
              {modules.map(({ id, name }) => (
                <button key={id} className={s.tool} type="button" aria-pressed={id === module.id} onClick={() => {
                  onSelect(id);
                  if (focus) onPick(id);
                }}>{name}</button>
              ))}
            </div>
          )}
        />
      )}
    </div>
  );
}
