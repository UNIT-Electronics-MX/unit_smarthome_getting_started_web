import { createElement, useEffect, useRef, useState, type ReactNode } from "react";
import { cadUrl } from "@/content/cad";
import s from "./Casa3D.module.css";
import { FullscreenButton } from "./Fullscreen";
import t from "./Taller.module.css";

/** Visor de un GLB suelto de public/modelos (DualMCU, Shield…) con el mismo fondo que la casa. */
export function Viewer3D({ file, label, orbit = "35deg 50deg auto", children }: { file: string; label: string; orbit?: string; children?: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<"loading" | "ready" | "error">("loading");
  const [model, setModel] = useState<"loading" | "ready" | "error">("loading");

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
    viewer.setAttribute("src", cadUrl(file));
    return () => {
      viewer.removeEventListener("load", loaded);
      viewer.removeEventListener("error", failed);
    };
  }, [engine, file]);

  return (
    <div ref={stageRef} className={s.stage}>
      <FullscreenButton target={stageRef} />
      {engine === "ready" && createElement("model-viewer", {
        ref,
        className: s.viewer,
        alt: label,
        "camera-controls": "",
        "camera-orbit": orbit,
        "min-camera-orbit": "auto 2deg auto",
        "max-camera-orbit": "auto 178deg auto",
        "touch-action": "none",
        "interaction-prompt": "none",
        "shadow-intensity": ".8",
        exposure: "0.95",
        "tone-mapping": "neutral",
        "environment-image": "neutral",
        loading: "eager",
      }, children)}
      {model !== "ready" && (
        <p className={s.status} role="status">
          {engine === "error" || model === "error" ? "No se pudo cargar el modelo 3D." : "Cargando modelo 3D…"}
        </p>
      )}
    </div>
  );
}

export interface StageTab { id: string; label: string; hint?: string; content: ReactNode }

/** Alterna entre el modelo 3D de un paso y su vista original (diagrama, banco, renders). */
export function StageTabs({ tabs, initial = 0 }: { tabs: StageTab[]; initial?: number }) {
  const [active, setActive] = useState(initial);
  const tab = tabs[active] ?? tabs[0]!;
  return (
    <section className={`${t.expandedModel} ${t.tabsFill}`} aria-label={tab.label}>
      <header className={t.modelToolbar}>
        <div className={t.viewSwitch} role="group" aria-label="Vista del paso">
          {tabs.map((item, i) => (
            <button key={item.id} type="button" className={t.tool} aria-pressed={i === active} onClick={() => setActive(i)}>{item.label}</button>
          ))}
        </div>
      </header>
      <div className={`${t.modelCanvas} ${t.tabBody}`}>{tab.content}</div>
      {tab.hint && <p className={t.modelHint}>{tab.hint}</p>}
    </section>
  );
}
