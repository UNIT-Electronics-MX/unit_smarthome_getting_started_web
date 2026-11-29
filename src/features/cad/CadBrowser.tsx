import { createElement, useEffect, useRef, useState } from "react";
import {
  CAD_MODELS, SHIELD_COMMUNITY_MODEL, SHIELD_PINOUT, SHIELD_REFERENCE, cadPreview, cadUrl, type CadId, type CadModel,
} from "@/content/cad";
import { img } from "@/content/kit";
import { ManualDialog } from "@/ui/ManualDialog";
import buttons from "@/ui/ManualButton.module.css";
import s from "./CadBrowser.module.css";

interface ViewerElement extends HTMLElement {
  cameraOrbit: string;
  cameraTarget: string;
  fieldOfView: string;
  jumpCameraToGoal: () => void;
}

function Model({ id, label, showTitle }: { id: CadId; label: string; showTitle: boolean }) {
  const front = id === "pca9685" ? 180 : 0;
  const startOrbit = `${front + 35}deg 48deg auto`;
  const topOrbit = `${front}deg 1deg auto`;
  const [engine, setEngine] = useState<"loading" | "ready" | "error">("loading");
  const [model, setModel] = useState<"loading" | "ready" | "error">("loading");
  const ref = useRef<ViewerElement>(null);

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
      <div className={s.stage}>
        {engine === "ready" && !failed && createElement("model-viewer", {
          ref,
          className: s.viewer,
          alt: `Modelo en 3D de ${label}`,
          "camera-controls": "",
          "camera-orbit": startOrbit,
          "touch-action": "pan-y",
          "interaction-prompt": "none",
          "shadow-intensity": ".25",
          "environment-image": "neutral",
          loading: "eager",
        })}
        {!ready && (
          <div className={s.preview}>
            <img src={cadPreview(id)} alt={failed ? `Vista CAD de ${label}` : ""} />
            <p className={s.status} role="status">
              {failed ? "Puedes descargar el STEP para abrirlo en tu programa CAD." : "Cargando vista interactiva…"}
            </p>
          </div>
        )}
      </div>
      {ready && <p className={s.help}>Arrastra para girar y usa el zoom para acercarte.</p>}
    </>
  );
}

function CadModelPanel({ model, inDialog = false }: { model: CadModel; inDialog?: boolean }) {
  return (
    <div className={s.panel}>
      <Model key={model.id} id={model.id} label={model.label} showTitle={!inDialog} />
      <div className={s.links}>
        <a className={`${buttons.button} ${buttons.primary}`} href={cadUrl(`${model.id}-step.zip`)} download>Descargar STEP (.zip)</a>
        <a className={buttons.button} href={model.source} target={inDialog ? "_blank" : undefined} rel={inDialog ? "noreferrer" : undefined}>{model.sourceLabel ?? "Fuente del modelo"}</a>
        {!inDialog && <a className={buttons.button} href={model.back}>{model.back === "#pines" ? "Mapa de pines" : "Volver a la ficha"}</a>}
      </div>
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
  const shield = modelId === "shield";
  const model = CAD_MODELS.find((entry) => entry.id === modelId) ?? CAD_MODELS[0];

  return (
    <div className={s.browser}>
      <label className={s.picker}>
        <span>Pieza</span>
        <span className={s.select}>
          <select value={shield ? "shield" : model.id} onChange={(event) => {
            window.location.hash = `modelos/${event.target.value}`;
          }}>
            {CAD_MODELS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            <option value="shield">Sensor Shield V5.0</option>
          </select>
        </span>
      </label>
      <nav className={s.library} aria-label="Piezas con modelo 3D">
        {CAD_MODELS.map((entry) => (
          <a key={entry.id} href={`#modelos/${entry.id}`} aria-current={!shield && entry.id === model.id ? "true" : undefined}>
            <img src={cadPreview(entry.id)} alt="" width="56" height="44" />
            <span>{entry.label}</span>
          </a>
        ))}
        <a href="#modelos/shield" aria-current={shield ? "true" : undefined}>
          <img src={img("componentes/shield.webp")} alt="" width="56" height="44" />
          <span>Sensor Shield V5.0</span>
        </a>
      </nav>

      {shield ? (
        <div className={s.reference}>
          <img src={img("componentes/shield.webp")} alt="Sensor Shield V5.0 para Arduino UNO R3" width="640" height="640" />
          <div>
            <h2>Sensor Shield V5.0 · AR5150</h2>
            <p>La ficha de UNIT publica el pinout y las dimensiones. El STEP de Tijani Jouini en GrabCAD es un modelo aproximado. Contrasta sus medidas con tu placa antes de diseñar un soporte.</p>
            <div className={s.links}>
              <a className={buttons.button} href={SHIELD_REFERENCE}>Ficha UNIT Electronics</a>
              <a className={buttons.button} href={SHIELD_PINOUT}>Pinout oficial</a>
              <a className={buttons.button} href={SHIELD_COMMUNITY_MODEL}>STEP comunitario en GrabCAD</a>
              <a className={buttons.button} href="#pines">Mapa de pines del kit</a>
            </div>
          </div>
        </div>
      ) : <CadModelPanel model={model} />}
    </div>
  );
}
