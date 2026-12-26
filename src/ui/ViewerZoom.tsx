import type { RefObject } from "react";
import type { ModelViewerElement } from "@google/model-viewer";
import s from "./Viewer.module.css";

const ZOOM_STEP = 4;

export function ViewerZoom({ viewer, ready }: {
  viewer: RefObject<ModelViewerElement | null>;
  ready: boolean;
}) {
  if (!ready) return null;

  return (
    <div className={s.zoom} role="group" aria-label="Zoom del visor">
      <button type="button" aria-label="Acercar" title="Acercar" onClick={() => viewer.current?.zoom(ZOOM_STEP)}>+</button>
      <button type="button" aria-label="Alejar" title="Alejar" onClick={() => viewer.current?.zoom(-ZOOM_STEP)}>−</button>
    </div>
  );
}
