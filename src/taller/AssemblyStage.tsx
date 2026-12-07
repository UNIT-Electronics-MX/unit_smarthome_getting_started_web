import { useEffect, useMemo, useState } from "react";
import { STRUCTURE_ASSEMBLY, STRUCTURE_COMPONENTS, STRUCTURE_PARTS, type StructureSelection } from "@/content/physicalAssembly";
import { CAD_MODELS } from "@/content/cad";
import { CadModelButton } from "@/features/cad/CadBrowser";
import { CASA_PART_NODES } from "@/content/casa";
import type { ModuleId } from "@/content/kit";
import { ShieldBoard } from "@/features/pinmap/ShieldBoard";
import { DiagramScaleControls, type DiagramScale } from "@/ui/DiagramViewport";
import { Casa3D, type ModelStatus } from "./Casa3D";
import { PcaChannelMap, usesPcaChannelMap } from "./PcaChannelMap";
import { PartsStage } from "./Stages";
import { HouseStage } from "./HouseStage";
import { PART_INFO, partIdOf, type PartId, type Stage } from "./steps";
import s from "./Taller.module.css";
import layout from "./Stages.module.css";

type ViewMode = "montaje" | "ilustracion" | "shield" | "pca" | "piezas";

const SLOW_LOAD_MS = 4000;
const EXTERNAL_PARTS = [...STRUCTURE_PARTS, ...STRUCTURE_COMPONENTS];
const RFID_ACCESSORIES = CAD_MODELS.filter(({ id }) => id === "tarjeta" || id === "llavero");

export function AssemblyStage({ stepId, stage, title, focus, moduleId, onPick, structureStep }: {
  stepId: string;
  stage: Extract<Stage, { kind: "house" }>;
  title: string;
  focus?: PartId;
  structureStep?: number;
  moduleId?: ModuleId;
  onPick: (id: PartId) => void;
}) {
  const home = stepId === "piezas";
  const [preferIllustration, setPreferIllustration] = useState(false);
  const [modelStatus, setModelStatus] = useState<ModelStatus>("loading");
  const [slowLoad, setSlowLoad] = useState(false);
  const initial = { step: stepId, mode: (preferIllustration && !stage.structure ? "ilustracion" : "montaje") as ViewMode, flipped: false, scale: 100 as DiagramScale };
  const [display, setDisplay] = useState(initial);
  const current = display.step === stepId ? display : initial;
  const { flipped, scale } = current;
  const [installedPart, setInstalledPart] = useState<PartId>();
  const selectedPart = home && focus ? PART_INFO[focus] : undefined;
  const canSeparate = Boolean(selectedPart && focus && CASA_PART_NODES[focus]?.length);
  const [structureSelection, setStructureSelection] = useState<StructureSelection>();
  const [structureSeparated, setStructureSeparated] = useState(false);
  const recommended = stage.structure && structureStep !== undefined ? STRUCTURE_ASSEMBLY[structureStep] : undefined;
  const [showComponents, setShowComponents] = useState(false);
  const structureParts = recommended?.paths ?? stage.structure;
  const structurePaths = useMemo(() => {
    if (!structureParts || !showComponents) return structureParts;
    return [...structureParts, ...STRUCTURE_COMPONENTS.filter(({ support }) => structureParts.includes(support)).map(({ path }) => path)];
  }, [structureParts, showComponents]);
  const activeStructure = structureSelection && structurePaths?.includes(structureSelection.path)
    ? structureSelection : recommended?.selection;
  const structurePart = EXTERNAL_PARTS.find(({ path }) => path === activeStructure?.path);

  useEffect(() => {
    setStructureSelection(undefined);
    setStructureSeparated(false);
  }, [structureStep]);
  const separated = stage.structure ? Boolean(structurePart && structureSeparated) : canSeparate && installedPart !== focus;

  function pickStructure(selection: StructureSelection | undefined) {
    setStructureSelection(selection);
    setStructureSeparated(Boolean(selection));
  }
  const requestedMode = selectedPart && current.mode === "piezas" ? "montaje" : current.mode;
  const failed = requestedMode === "montaje" && modelStatus === "error";
  const mode = failed ? "ilustracion" : requestedMode;

  useEffect(() => { setInstalledPart(undefined); }, [focus]);

  useEffect(() => {
    if (mode !== "montaje" || modelStatus !== "loading") return;
    const timeout = window.setTimeout(() => setSlowLoad(true), SLOW_LOAD_MS);
    return () => window.clearTimeout(timeout);
  }, [mode, modelStatus]);

  function selectMode(next: ViewMode) {
    if (next === "montaje" || next === "ilustracion") setPreferIllustration(next === "ilustracion");
    if (mode === "montaje" || next === "montaje") {
      setModelStatus("loading");
      setSlowLoad(false);
    }
    setDisplay({ ...current, mode: next });
  }
  const initialView = recommended?.back ? "back" : stage.view;
  const view = flipped ? (initialView === "front" ? "back" : "front") : initialView;
  const module = moduleId ? PART_INFO[moduleId].module : undefined;
  const mapModule = moduleId;

  return (
    <div className={layout.reference}>
      <section className={s.assemblyCanvas} aria-label="Vista del paso">
        <div className={s.modelCanvas} data-view={mode}>
          {mode === "montaje" && (
            <Casa3D assembled={stage.assembled} structure={structurePaths} current={stage.lit || stepId === "armado-9" ? undefined : stage.assembled.at(-1)}
              focus={focus ? CASA_PART_NODES[focus] : undefined} separated={separated}
              structureSelection={stage.structure ? activeStructure : undefined} structureBelow={recommended?.below} onPickStructure={stage.structure ? pickStructure : undefined} onPick={stage.structure ? undefined : onPick} onStatus={setModelStatus}
              back={view === "back"} label={home ? "Casa con sensores en 3D" : stage.structure ? `Ensamble 3D ${showComponents ? "con sensores y módulos" : "de la estructura"}` : `Montaje 3D hasta ${title}`} />
          )}
          {mode === "ilustracion" && stage.structure && (
            <p className={s.modelHint} role="status">El modelo de la estructura no pudo cargar. Selecciona Montaje 3D para volver a intentarlo.</p>
          )}
          {mode === "ilustracion" && !stage.structure && (
            <HouseStage assembled={stage.assembled} view={view} scale={scale} lit={stage.lit} highlight={!stage.lit}
              onPick={(pick) => onPick(partIdOf(pick))} label={`Ilustración de ${title}`} />
          )}
          {mode === "shield" && <ShieldBoard fit module={module} />}
          {mode === "pca" && <PcaChannelMap module={mapModule} />}
          {mode === "piezas" && <PartsStage onPick={onPick} />}
        </div>
        <div className={s.canvasControls}>
          {selectedPart && <strong className={s.viewerPart} role="status">{selectedPart.name}</strong>}
          {mode === "montaje" && stage.structure && (
            <label>
              <span className="visually-hidden">Vista de sensores y módulos</span>
              <select value={showComponents ? "con" : "sin"} onChange={(event) => {
                setShowComponents(event.target.value === "con");
                setStructureSelection(undefined);
                setStructureSeparated(false);
              }}>
                <option value="sin">Solo estructura</option>
                <option value="con">Con sensores y módulos</option>
              </select>
            </label>
          )}
          {mode === "montaje" && stage.structure && (
            <label>
              <span className="visually-hidden">Pieza de la estructura</span>
              <select value={activeStructure?.path ?? ""} onChange={(event) => {
                const path = event.target.value;
                pickStructure(path ? { path } : undefined);
              }}>
                <option value="">{recommended ? "Piezas de esta etapa" : "Ver toda la estructura"}</option>
                {EXTERNAL_PARTS.filter(({ path }) => structurePaths?.includes(path)).map(({ path, label }) => <option key={path} value={path}>{label}</option>)}
              </select>
            </label>
          )}
          {mode === "montaje" && showComponents && structurePaths?.some((path) => path === CASA_PART_NODES.rfid?.[0]) &&
            RFID_ACCESSORIES.map((model) => <CadModelButton key={model.id} model={model} label={model.label} />)}
          {mode === "montaje" && (canSeparate || structurePart) && (
            <button type="button" className={s.tool} onClick={() => {
              if (structurePart) setStructureSeparated(!separated);
              else setInstalledPart(separated ? focus : undefined);
            }}>
              {separated ? "Ver en su sitio" : "Separar pieza"}
            </button>
          )}
          {(home || module || mode !== "montaje") && <label>
            <span className="visually-hidden">Vista del montaje</span>
            <select value={mode} onChange={(event) => selectMode(event.target.value as ViewMode)}>
              <option value="montaje">Montaje 3D</option>
              {mode === "ilustracion" && <option value="ilustracion">{stage.structure ? "Modelo no disponible" : "Ilustración de respaldo"}</option>}
              {home && !selectedPart && <option value="piezas">Banco de piezas</option>}
              {module && <option value="shield">Mapa del Shield</option>}
              {(usesPcaChannelMap(mapModule) || mode === "pca") && <option value="pca">Mapa del PCA9685</option>}
            </select>
          </label>}
          {!separated && (mode === "montaje" || mode === "ilustracion") && (
            <button type="button" className={s.tool} onClick={() => setDisplay({ ...current, flipped: !flipped })}>
              {home ? (flipped ? "Ver fachada" : "Ver parte trasera") : (flipped ? "Vista inicial" : "Vista opuesta")}
            </button>
          )}
          {mode === "montaje" && !stage.structure && modelStatus === "loading" && slowLoad && (
            <button type="button" className={s.tool} onClick={() => selectMode("ilustracion")}>Usar ilustración</button>
          )}
          {failed && !stage.structure && <span className={s.modelHint} role="status">No se pudo cargar el 3D. Se muestra la ilustración.</span>}
          {mode === "ilustracion" && !stage.structure && <DiagramScaleControls scale={scale} onScale={(next) => setDisplay({ ...current, scale: next })} />}
        </div>
      </section>
    </div>
  );
}
