import { useEffect, useRef, useSyncExternalStore } from "react";
import s from "./Viewer.module.css";

const BACKGROUNDS = [
  { id: "claro", label: "Claro" },
  { id: "gris", label: "Gris" },
  { id: "pizarra", label: "Pizarra" },
  { id: "oscuro", label: "Oscuro" },
] as const;
export type ViewerBackground = (typeof BACKGROUNDS)[number]["id"];
/** `light` es un porcentaje: 100 es la luz normal. */
type Look = { background?: ViewerBackground; light: number };

const isBackground = (value: unknown): value is ViewerBackground => BACKGROUNDS.some(({ id }) => id === value);
const INITIAL: Look = { light: 100 };
const LIGHT = { min: 40, max: 200 };
// La ruta separa las guías: en GitHub Pages todas comparten el almacenamiento.
const KEY = `visor:${window.location.pathname}`;

function load(): Look {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Look> | null;
    const light = Number(saved?.light);
    return {
      background: isBackground(saved?.background) ? saved.background : undefined,
      light: light >= LIGHT.min && light <= LIGHT.max ? light : INITIAL.light,
    };
  } catch {
    return INITIAL;
  }
}

let look = load();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
function change(next: Look) {
  look = next;
  try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* almacenamiento bloqueado */ }
  listeners.forEach((listener) => listener());
}

/**
 * Fondo y luz elegidos, iguales en todos los visores de la guía.
 * Sin elección se usa `fallback` y, si no hay, el fondo de `<html data-viewer="…">`.
 */
export function useViewerLook(fallback?: ViewerBackground) {
  const { background, light } = useSyncExternalStore(subscribe, () => look);
  const initial = document.documentElement.dataset.viewer;
  return {
    background: background ?? fallback ?? (isBackground(initial) ? initial : "claro"),
    light,
    /** Propiedad `exposure` de model-viewer. */
    exposure: 0.95 * light / 100,
  };
}

/** Botón «Fondo y luz» sobre la esquina del visor. Va dentro de `canvas`. */
export function ViewerLook({ fallback }: { fallback?: ViewerBackground }) {
  const { background, light } = useViewerLook(fallback);
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) ref.current?.removeAttribute("open");
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !ref.current?.open) return;
      ref.current.removeAttribute("open");
      ref.current.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return (
    <details ref={ref} className={s.look}>
      <summary aria-label="Fondo y luz del visor" title="Fondo y luz">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
        </svg>
        <span>Fondo y luz</span>
      </summary>
      <div className={s.lookPanel}>
        <div role="group" aria-label="Fondo" className={s.swatches}>
          {BACKGROUNDS.map(({ id, label }) => (
            <button key={id} type="button" data-bg={id} aria-pressed={id === background}
              onClick={() => change({ ...look, background: id })}><i aria-hidden="true" />{label}</button>
          ))}
        </div>
        <label>
          <span>Luz <output>{light}%</output></span>
          <input type="range" min={LIGHT.min} max={LIGHT.max} step="10" value={light}
            onChange={(event) => change({ ...look, light: event.target.valueAsNumber })} />
        </label>
        <button type="button" className={s.lookReset} onClick={() => change(INITIAL)}>Restablecer</button>
      </div>
    </details>
  );
}
