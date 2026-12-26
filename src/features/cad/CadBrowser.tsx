import { createElement, useEffect, useRef, useState } from "react";
import type { ModelViewerElement } from "@google/model-viewer";
import {
  CAD_MODELS, COMPONENT_CAD, SHIELD_COMMUNITY_MODEL, SHIELD_PINOUT, cadPreview, cadUrl, type CadId, type CadModel,
} from "@/content/cad";
import { PcaPowerLabels } from "./PcaPowerLabels";
import { MODULES } from "@/content/kit";
import { AssemblyWiringReview, HubConnection, ModuleWiring } from "@/features/assembly/AssemblyConnections";
import { ManualDialog } from "@/ui/ManualDialog";
import buttons from "@/ui/ManualButton.module.css";
import { ViewerAxes } from "@/ui/ViewerAxes";
import { ViewerLook, useViewerLook } from "@/ui/ViewerLook";
import { ViewerZoom } from "@/ui/ViewerZoom";
import viewerStyles from "@/ui/Viewer.module.css";
import s from "./CadBrowser.module.css";

function Model({ id, label, showTitle }: { id: CadId; label: string; showTitle: boolean }) {
  const front = id === "pca9685" ? 180 : 0;
  const startOrbit = `${front + 35}deg 48deg auto`;
  const topOrbit = `${front}deg 1deg auto`;
  const [engine, setEngine] = useState<"loading" | "ready" | "error">("loading");
  const [model, setModel] = useState<"loading" | "ready" | "error">("loading");
  // El MDF claro de la casa se distingue mejor sobre fondo oscuro.
  const fallback = id === "casa" ? "oscuro" : undefined;
  const look = useViewerLook(fallback);
  const ref = useRef<ModelViewerElement>(null);

  useEffect(() => {
    let disposed = false;
    void import("@google/model-viewer").then(
      () => { if (!disposed) setEngine("ready"); },
      () => { if (!disposed) setEngine("error"); },
    );
    return () => { disposed = true; };
  }, []);

  useEffect(() => {
    const viewer = ref.current;
    if (!viewer || engine !== "ready") return;
    const loaded = () => setModel("ready");
    const failed = () => setModel("error");
    viewer.addEventListener("load", loaded);
    viewer.addEventListener("error", failed);
    viewer.setAttribute("src", cadUrl(`${id}.glb`));
    return () => {
      viewer.removeEventListener("load", loaded);
      viewer.removeEventListener("error", failed);
    };
  }, [engine, id]);

  function setView(orbit: string) {
    const viewer = ref.current;
    if (!viewer) return;
    viewer.cameraOrbit = orbit;
    viewer.cameraTarget = "auto auto auto";
    viewer.fieldOfView = "auto";
    viewer.jumpCameraToGoal();
  }

  const failed = engine === "error" || model === "error";
  const ready = model === "ready";

  return (
    <>
      <div className={s.modelHeader}>
        {showTitle && <h2>{label}</h2>}
        <div className={s.controls} aria-label="Vistas del modelo">
          <button type="button" className={buttons.button} onClick={() => setView(startOrbit)} disabled={!ready}>Vista inicial</button>
          <button type="button" className={buttons.button} onClick={() => setView(topOrbit)} disabled={!ready}>Vista superior</button>
        </div>
      </div>
      <div className={s.stage}><div className={viewerStyles.canvas} data-bg={look.background}>
        <ViewerLook fallback={fallback} />
        {engine === "ready" && !failed && createElement("model-viewer", {
          ref,
          className: s.viewer,
          alt: `Modelo en 3D de ${label}`,
          "camera-controls": "",
          "camera-orbit": startOrbit,
          "touch-action": "pan-y",
          "interaction-prompt": "none",
          "shadow-intensity": ".25",
          exposure: look.exposure,
          "environment-image": "neutral",
          loading: "eager",
        }, id === "pca9685" ? <PcaPowerLabels /> : undefined)}
        {!ready && (
          <div className={s.preview}>
            <img src={cadPreview(id)} alt={failed ? `Vista CAD de ${label}` : ""} />
            <p className={s.status} role="status">
              {failed ? "Puedes descargar el STEP para abrirlo en tu programa CAD." : "Cargando vista interactiva…"}
            </p>
          </div>
        )}
        <ViewerAxes viewer={ref} ready={ready} />
        <ViewerZoom viewer={ref} ready={ready} />
      </div></div>
      {ready && <p className={s.help}>Arrastra para girar y usa el zoom para acercarte.</p>}
    </>
  );
}

function CadModelPanel({ model, inDialog = false }: { model: CadModel; inDialog?: boolean }) {
  const modules = MODULES.filter(({ id, dest }) => (
    COMPONENT_CAD[id] === model.id || (model.id === "shield" && dest === "shield")
  ));
  const showHub = model.id === "hub" || model.id === "dualmcu";

  return (
    <div className={s.panel}>
      <Model id={model.id} label={model.label} showTitle={!inDialog} />
      {(modules.length > 0 || showHub || model.id === "casa") && (
        <details className={buttons.disclosure}>
          <summary>Revisar conexiones</summary>
          <div className={s.wiring}>
            {model.id === "casa" && <AssemblyWiringReview />}
            {showHub && <HubConnection />}
            {modules.length > 0 && <ModuleWiring modules={modules} />}
          </div>
        </details>
      )}
      <div className={s.links}>
        {!model.noStep && <a className={`${buttons.button} ${buttons.primary}`} href={cadUrl(`${model.id}-step.zip`)} download>Descargar STEP (.zip)</a>}
        <a className={buttons.button} href={model.source} target={inDialog ? "_blank" : undefined} rel={inDialog ? "noreferrer" : undefined}>{model.sourceLabel ?? "Fuente del modelo"}</a>
        {model.id === "shield" && <a className={buttons.button} href={SHIELD_PINOUT}>Pinout oficial</a>}
        {model.id === "shield" && <a className={buttons.button} href={SHIELD_COMMUNITY_MODEL}>STEP comunitario en GrabCAD</a>}
        {!inDialog && <a className={buttons.button} href={model.back}>{model.back === "#pines" ? "Mapa de pines" : model.id === "casa" ? "Ver el armado por pasos" : "Volver a la ficha"}</a>}
      </div>
      {model.id === "shield" && <p className={s.help}>Modelo aproximado hecho con las medidas de la ficha (54 × 58 mm). No hay STEP oficial; el de GrabCAD también es aproximado. Contrasta las medidas con tu placa antes de diseñar un soporte.</p>}
    </div>
  );
}

export function CadModelButton({ model, label }: { model: CadModel; label?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={buttons.button}
        aria-label={label ? `Ver ${label} en 3D` : `Ver modelo 3D de ${model.label}`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {label ?? "Ver modelo 3D"}
      </button>
      {open && <ManualDialog title={model.label} onClose={() => setOpen(false)}><CadModelPanel model={model} inDialog /></ManualDialog>}
    </>
  );
}

export function CadBrowser({ modelId }: { modelId?: string }) {
  const model = CAD_MODELS.find((entry) => entry.id === modelId) ?? CAD_MODELS[0];

  return (
    <div className={s.browser}>
      <label className={s.picker}>
        <span>Pieza</span>
        <span className={s.select}>
          <select value={model.id} onChange={(event) => {
            window.location.hash = `modelos/${event.target.value}`;
          }}>
            {CAD_MODELS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
          </select>
        </span>
      </label>
      <nav className={s.library} aria-label="Piezas con modelo 3D">
        {CAD_MODELS.map((entry) => (
          <a key={entry.id} href={`#modelos/${entry.id}`} aria-current={entry.id === model.id ? "true" : undefined}>
            <img src={cadPreview(entry.id)} alt="" width="56" height="44" />
            <span>{entry.label}</span>
          </a>
        ))}
      </nav>
      <CadModelPanel key={model.id} model={model} />
    </div>
  );
}
