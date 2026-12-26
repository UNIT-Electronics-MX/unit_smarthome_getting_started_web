import type { ReactNode } from "react";
import s from "./Shell.module.css";

export type StepLink = { href: string; title: string; done?: boolean };

/** Cabecera de un paso: número, selector, título y barra de progreso. `current` empieza en 1. */
export function StepHeader({ stage, steps, current, titleId = "lesson-title", action }: {
  stage: string;
  steps: StepLink[];
  current: number;
  titleId?: string;
  /** Acción opcional bajo el progreso, por ejemplo «Marcar como terminado». */
  action?: ReactNode;
}) {
  return (
    <>
      <div className={s.stepHeading}>
        <span className={s.stepBadge} aria-hidden="true">{String(current).padStart(2, "0")}</span>
        <div>
          <label className={s.stepPicker}>
            <span aria-hidden="true">{stage} · Paso {current} de {steps.length}</span>
            <span className="visually-hidden">Ir a un paso de {stage}</span>
            <select value={current} onChange={(event) => { window.location.hash = steps[Number(event.target.value) - 1]!.href; }}>
              {steps.map(({ href, title, done }, index) => (
                <option key={href} value={index + 1}>{done ? "✓ " : ""}{index + 1}. {title}</option>
              ))}
            </select>
          </label>
          <h1 className={s.lessonTitle} id={titleId} tabIndex={-1}>{steps[current - 1]!.title}</h1>
        </div>
      </div>
      <ol className={s.progress} aria-label={`Progreso de ${stage}`}>
        {steps.map(({ href, title, done }, index) => (
          <li key={href}>
            <a href={href} title={title} aria-label={`Paso ${index + 1}: ${title}${done ? " (terminado)" : ""}`}
              aria-current={index + 1 === current ? "step" : undefined} data-done={done || undefined} />
          </li>
        ))}
      </ol>
      {action && <div className={s.headActions}>{action}</div>}
    </>
  );
}
