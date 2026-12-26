import { createElement, useEffect, useRef, useState, type ReactNode } from "react";
import type { ModelViewerElement } from "@google/model-viewer";
import { FullscreenButton } from "./FullscreenButton";
import { ViewerAxes } from "./ViewerAxes";
import { ViewerLook, useViewerLook } from "./ViewerLook";
import { ViewerZoom } from "./ViewerZoom";
import s from "./Viewer.module.css";

/** Visor de un GLB. `src` es la URL completa del modelo. */
export function ModelViewer({ src, label, orbit = "35deg 50deg auto", children }: {
  src: string;
  label: string;
  orbit?: string;
  /** Etiquetas ancladas al modelo (hotspots de model-viewer). */
  children?: ReactNode;
}) {
  const look = useViewerLook();
  const ref = useRef<ModelViewerElement>(null);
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
    viewer.setAttribute("src", src);
    return () => {
      viewer.removeEventListener("load", loaded);
      viewer.removeEventListener("error", failed);
    };
  }, [engine, src]);

  return (
    <div ref={stageRef} className={s.canvas} data-bg={look.background}>
      <ViewerLook />
      <FullscreenButton target={stageRef} floating />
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
        exposure: look.exposure,
        "tone-mapping": "neutral",
        "environment-image": "neutral",
        loading: "eager",
      }, children)}
      <ViewerAxes viewer={ref} ready={model === "ready"} below />
      <ViewerZoom viewer={ref} ready={model === "ready"} />
      {model !== "ready" && (
        <p className={s.status} role="status">
          {engine === "error" || model === "error" ? "No se pudo cargar el modelo 3D." : "Cargando modelo 3D…"}
        </p>
      )}
    </div>
  );
}
