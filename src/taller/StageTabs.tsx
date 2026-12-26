import { useState, type ReactNode } from "react";
import t from "./Taller.module.css";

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
