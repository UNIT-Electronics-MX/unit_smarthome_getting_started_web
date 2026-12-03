import { useLayoutEffect, useRef, useState } from "react";
import { type ModuleId } from "@/content/kit";
import { PcaPowerLabels } from "@/features/cad/PcaPowerLabels";
import { ShieldBoard } from "@/features/pinmap/ShieldBoard";
import { CASA_PART_NODES } from "@/content/casa";
import { DiagramScaleControls, type DiagramScale } from "@/ui/DiagramViewport";
import { ConnectionPanel } from "./ConnectionStage";
import { PcaChannelMap, usesPcaChannelMap } from "./PcaChannelMap";
import { hasPhysicalPinout } from "./PhysicalPinout";
import connectionStyles from "./ConnectionStage.module.css";
import { Casa3D } from "./Casa3D";
import { HouseStage } from "./HouseStage";
import { ReferenceStage } from "./Stages";
import { Viewer3D } from "./Viewer3D";
import { PART_INFO, partIdOf, type PartId, type Stage } from "./steps";
import s from "./Taller.module.css";

type Main = "casa" | "renders" | "ilustracion" | "shield" | "pca";

const STARTER_FOCUS = ["pca", "servo"].flatMap((id) => CASA_PART_NODES[id] ?? []);

export function AssemblyStage({ stage, title, focus, moduleIds, selected, onSelect, onPick }: {
  stage: Extract<Stage, { kind: "house" }>;
  title: string;
  /** Pieza abierta en la ficha: se resalta y encuadra en la casa 3D. */
  focus?: PartId;
  moduleIds?: readonly ModuleId[];
  selected?: ModuleId;
  onSelect: (id: ModuleId) => void;
  onPick: (id: PartId) => void;
}) {
  const [chosenView, setMain] = useState<Main>();
  const [flipped, setFlipped] = useState(false);
  const [scale, setScale] = useState<DiagramScale>(100);
  const [hover, setHover] = useState<string>();
  const swapButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const view = flipped ? (stage.view === "front" ? "back" : "front") : stage.view;
  const modules = moduleIds?.map((id) => PART_INFO[id].module!) ?? [];
  const module = modules.find(({ id }) => id === focus) ?? modules.find(({ id }) => id === selected) ?? modules[0];
  const starter = moduleIds?.includes("pca") && moduleIds.includes("servo");
  const pcaMap = usesPcaChannelMap(module?.id);
  const mapLabel = starter ? "PCA9685 y servo" : pcaMap ? "Mapa del PCA9685" : "Mapa del Shield";
  const main = chosenView ?? (module && (pcaMap || module.id === "neo" || hasPhysicalPinout(module.id)) ? "shield" : "casa");
  const focusedPart = focus ?? (starter ? selected : module?.id);
  const focusNodes = focusedPart ? CASA_PART_NODES[focusedPart] ?? [] : starter ? STARTER_FOCUS : [];

  useLayoutEffect(() => {
    if (restoreFocus.current) swapButton.current?.focus({ preventScroll: true });
    restoreFocus.current = false;
  }, [main]);

  const show = (next: Main) => {
    restoreFocus.current = true;
    setMain(next);
    setHover(undefined);
  };

  const rotate = (
    <button type="button" className={s.tool} aria-pressed={flipped} aria-label="Girar la vista"
      onClick={() => { setFlipped((value) => !value); setHover(undefined); }}>
      Girar
    </button>
  );
  const views = (
    <div className={s.viewSwitch} role="group" aria-label="Vista del paso">
      {module && <button type="button" className={s.tool} aria-pressed={main === "shield"} onClick={() => show("shield")}>{mapLabel}</button>}
      <button type="button" className={s.tool} aria-pressed={main === "casa"} onClick={() => show("casa")}>Casa 3D</button>
      {starter && <button type="button" className={s.tool} aria-pressed={main === "pca"} onClick={() => show("pca")}>PCA9685 en 3D</button>}
      <button type="button" className={s.tool} aria-pressed={main === "renders"} onClick={() => show("renders")}>Renders</button>
      <button type="button" className={s.tool} aria-pressed={main === "ilustracion"} onClick={() => show("ilustracion")}>Ilustración</button>
    </div>
  );
  const illustration = (
    <HouseStage assembled={stage.assembled} view={view} scale={main === "ilustracion" ? scale : undefined} lit={stage.lit} highlight={!stage.lit}
      onPick={(pick) => onPick(partIdOf(pick))} onHover={setHover}
      label={`Montaje hasta ${title}, vista ${view === "front" ? "de frente" : "desde atrás"}`} />
  );
  const hint = hover ?? (stage.lit ? "Kit en funcionamiento" : "En amarillo, las piezas nuevas.");
  const casaHint = focusedPart && focusNodes.length
    ? `En azul, ${PART_INFO[focusedPart].name} y su cable.`
    : starter ? "En azul, el PCA9685 en la pared Q y el SG90 en la base A."
    : stage.lit ? "Casa completa." : "Con color pleno, las piezas de este paso; lo anterior se ve más oscuro.";

  return (
    <ReferenceStage images={stage.images} split={Boolean(module)}
      preview={module ? (
        <ConnectionPanel module={module} onPart={onPick} assembly
          picker={modules.length > 1 && (
            <label className={connectionStyles.assemblyPicker}>
              <span>Componente</span>
              <select value={module.id} onChange={(event) => {
                const next = modules.find(({ id }) => id === event.target.value);
                if (next) {
                  onSelect(next.id);
                  if (focus) onPick(next.id);
                }
              }}>
                {modules.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
          )}
        />
      ) : main !== "ilustracion" && (
        <aside className={s.preview} aria-label="Selector de piezas">
          <header className={s.previewHead}><h3>Toca una pieza</h3>{rotate}</header>
          <div className={s.previewModel}>{illustration}</div>
          <p className={s.previewHint}>{hint}</p>
          <button ref={main === "renders" ? swapButton : undefined} className={`${s.tool} ${s.previewExpand}`} type="button"
            onClick={() => show(main === "casa" ? "renders" : "casa")}>
            {main === "casa" ? "Ver renders" : "Ver casa 3D"}
          </button>
        </aside>
      )}
      toolbar={module && main === "renders" ? views : undefined}
      main={main === "renders" ? undefined : (
        <section className={s.expandedModel} aria-label={main === "shield" ? mapLabel : main === "casa" ? "Casa en 3D" : main === "pca" ? "PCA9685 en 3D" : "Ilustración ampliada"}>
          <header className={s.modelToolbar}>
            {views}
            {(main === "casa" || main === "ilustracion") && rotate}
            {main === "ilustracion" && <DiagramScaleControls scale={scale} onScale={setScale} />}
          </header>
          <div className={main === "shield" ? connectionStyles.assemblyMap : s.modelCanvas}>
            {main === "shield" ? (pcaMap ? <PcaChannelMap module={starter ? "servo" : module?.id} /> : <ShieldBoard fit module={module} />) : main === "casa"
              ? <Casa3D assembled={stage.assembled} current={stage.lit || starter ? undefined : stage.assembled.at(-1)} focus={focusNodes}
                  back={view === "back"} label={`Casa en 3D hasta ${title}`} />
              : main === "pca" ? (
                <Viewer3D file="pca9685.glb" label="PCA9685 con VCC y V+ marcados a 3.3 V" orbit="205deg 35deg auto">
                  <PcaPowerLabels />
                </Viewer3D>
              ) : illustration}
          </div>
          {(main === "casa" || main === "ilustracion") && <p className={s.modelHint}>{main === "casa" ? `${casaHint} Arrastra para girar y usa el zoom.` : hint}</p>}
        </section>
      )}
    />
  );
}
