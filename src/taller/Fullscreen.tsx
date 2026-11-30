import { useEffect, useState, type RefObject } from "react";
import s from "./Casa3D.module.css";

/** Botón que pone en pantalla completa el contenedor del visor 3D. Esc o el mismo botón salen. */
export function FullscreenButton({ target }: { target: RefObject<HTMLElement | null> }) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const sync = () => setActive(document.fullscreenElement === target.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [target]);

  if (!document.fullscreenEnabled) return null;
  return (
    <button type="button" className={s.fullscreen} aria-pressed={active}
      aria-label={active ? "Salir de pantalla completa" : "Ver en pantalla completa"}
      onClick={() => {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void target.current?.requestFullscreen();
      }}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {active
          ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
          : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
      </svg>
      <span>{active ? "Salir" : "Pantalla completa"}</span>
    </button>
  );
}
