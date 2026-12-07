import { useCallback, useEffect, useState } from "react";

const KEY = "unit-smarthome:progreso";

interface Saved {
  /** Último paso de la guía que se abrió. */
  last?: string;
  /** Pasos marcados como terminados. */
  done: string[];
}

function load(): Saved {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!raw || typeof raw !== "object") return { done: [] };
    const { last, done } = raw as Partial<Saved>;
    return {
      last: typeof last === "string" ? last : undefined,
      done: Array.isArray(done) ? done.filter((id): id is string => typeof id === "string") : [],
    };
  } catch {
    return { done: [] };
  }
}

/** Recuerda dónde se quedó la persona y qué pasos terminó, entre visitas. */
export function useProgress() {
  const [saved, setSaved] = useState<Saved>(load);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* almacenamiento bloqueado */ }
  }, [saved]);

  const visit = useCallback((id: string) => setSaved((s) => (s.last === id ? s : { ...s, last: id })), []);
  const setDone = useCallback((id: string, done: boolean) => setSaved((s) => {
    if (s.done.includes(id) === done) return s;
    return { ...s, done: done ? [...s.done, id] : s.done.filter((item) => item !== id) };
  }), []);
  const reset = useCallback(() => setSaved({ done: [] }), []);

  return { last: saved.last, done: new Set(saved.done), visit, setDone, reset };
}
