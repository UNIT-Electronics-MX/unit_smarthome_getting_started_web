import type { ReactNode } from "react";
import s from "./Section.module.css";

export function Section({ id, step, eyebrow, title, lead, primary = false, children }: { id: string; step?: string; eyebrow?: string; title: string; lead?: string; primary?: boolean; children: ReactNode }) {
  const Heading = primary ? "h1" : "h2";
  return (
    <section id={id} className={s.section} aria-labelledby={`${id}-t`}>
      <header className={s.head}>
        {step && <span className={s.step}>{step}</span>}
        <div>
          {eyebrow && <p className={s.eyebrow}>{eyebrow}</p>}
          <Heading id={`${id}-t`}>{title}</Heading>
        </div>
      </header>
      {lead && <p className={s.lead}>{lead}</p>}
      {children}
    </section>
  );
}
