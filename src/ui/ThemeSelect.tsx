import { useState, type ChangeEvent } from "react";

type Theme = "light" | "dark" | "system";
const STORAGE_KEY = "unit-smarthome-theme";

export function ThemeSelect({ className }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>(() => {
    const current = document.documentElement.dataset.theme;
    return current === "light" || current === "dark" ? current : "system";
  });

  function changeTheme(event: ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value as Theme;
    setTheme(next);
    if (next === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = next;

    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // La elección se mantiene en esta pestaña.
    }
  }

  return (
    <label className={className}>
      <span className="visually-hidden">Tema del sitio</span>
      <select value={theme} onChange={changeTheme}>
        <option value="system">Sistema</option>
        <option value="light">Claro</option>
        <option value="dark">Oscuro</option>
      </select>
    </label>
  );
}
