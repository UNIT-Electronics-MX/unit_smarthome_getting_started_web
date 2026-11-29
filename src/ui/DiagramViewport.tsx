import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import s from "./DiagramViewport.module.css";

const LEVELS = [75, 90, 100, 125, 150, 175, 200, 250] as const;

export type DiagramScale = (typeof LEVELS)[number];

export function DiagramScaleControls({ scale, onScale }: { scale: DiagramScale; onScale: (scale: DiagramScale) => void }) {
  const index = LEVELS.indexOf(scale);
  const smaller = LEVELS[index - 1];
  const larger = LEVELS[index + 1];
  return (
    <div className={s.controls} role="group" aria-label="Escala de la vista">
      <button type="button" aria-label="Alejar" disabled={!smaller} onClick={() => smaller && onScale(smaller)}>−</button>
      <output aria-live="polite">{scale} %</output>
      <button type="button" aria-label="Acercar" disabled={!larger} onClick={() => larger && onScale(larger)}>+</button>
      <button type="button" onClick={() => onScale(100)}>Ajustar al cuadro</button>
    </div>
  );
}

export function DiagramViewport({ scale, aspect, label, children }: {
  scale: DiagramScale; aspect: number; label: string; children: ReactNode;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = viewport.current;
    if (el) el.scrollTo({ left: (el.scrollWidth - el.clientWidth) / 2, top: (el.scrollHeight - el.clientHeight) / 2 });
  }, [scale, aspect]);

  return (
    <div ref={viewport} className={s.viewport} tabIndex={0} role="region" aria-label={label}
      style={{ "--diagram-scale": scale / 100, "--diagram-aspect": aspect } as CSSProperties}>
      <div className={s.center}>
        <div className={s.drawing}>{children}</div>
      </div>
    </div>
  );
}
