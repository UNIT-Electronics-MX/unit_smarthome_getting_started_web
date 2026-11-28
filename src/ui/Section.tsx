import type { ReactNode } from "react";
import s from "./Section.module.css";

export function Section({ id, step, title, lead, children }: { id: string; step?: string; title: string; lead?: string; children: ReactNode }) {
  return (
    <section id={id} className={s.section} aria-labelledby={`${id}-t`}>
      <header className={s.head}>
        {step && <span className={s.step}>{step}</span>}
        <h2 id={`${id}-t`}>{title}</h2>
      </header>
      {lead && <p className={s.lead}>{lead}</p>}
      {children}
    </section>
  );
}
