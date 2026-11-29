import { useState } from "react";
import { CHECKLIST } from "@/content/kit";
import s from "./Checklist.module.css";

const KEY = "smarthome-checklist-v1";
function load(): boolean[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? CHECKLIST.map((_, i) => v[i] === true) : CHECKLIST.map(() => false);
  } catch { return CHECKLIST.map(() => false); }
}

export function Checklist({ readyText = "Todo revisado. Ya puedes conectar el eliminador." }: { readyText?: string }) {
  const [done, setDone] = useState<boolean[]>(load);
  const toggle = (i: number) => {
    const next = done.map((d, j) => (j === i ? !d : d));
    setDone(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* sin almacenamiento: solo en memoria */ }
  };
  const count = done.filter(Boolean).length;
  const ready = count === CHECKLIST.length;
  return (
    <div className={s.box}>
      <ul className={s.list}>
        {CHECKLIST.map((item, i) => (
          <li key={item}>
            <label className={done[i] ? s.on : ""}>
              <input type="checkbox" checked={done[i] ?? false} onChange={() => toggle(i)} />
              <span>{item}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className={ready ? s.ready : s.pending} aria-live="polite">
        {ready ? readyText : `${count} de ${CHECKLIST.length} revisados. No enchufes hasta completar la lista.`}
      </p>
    </div>
  );
}
