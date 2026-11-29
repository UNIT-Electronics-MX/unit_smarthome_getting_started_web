import { useLayoutEffect, useMemo, useState } from "react";
import { MODULES, img, type Dest, type ModuleInfo } from "@/content/kit";
import { CAD_MODELS, COMPONENT_CAD } from "@/content/cad";
import { partImage } from "@/content/partImages";
import { MODULE_CODE } from "@/content/firmwareSources";
import { SourceCode } from "@/features/source/SourceCode";
import { CadModelButton } from "@/features/cad/CadBrowser";
import { PinoutDetail } from "@/features/pinmap/PinoutDetail";
import { ShieldBoard } from "@/features/pinmap/ShieldBoard";
import { ExpandableImage } from "@/ui/ExpandableImage";
import { ManualDialog } from "@/ui/ManualDialog";
import buttons from "@/ui/ManualButton.module.css";
import s from "./ComponentGuide.module.css";

const KEY = "smarthome-components-reviewed-v1";

const DEST: Record<Dest, string> = {
  shield: "Sensor Shield", hub: "Hub I2C", pca: "Controlador PCA9685", hbridge: "Puente H",
};

function photo(name: string) {
  return img(`componentes/${name}.webp`);
}

function diagrams(module: ModuleInfo) {
  if (module.id === "rfid" || module.id === "servo") return module.diagram ? [img(module.diagram)] : [];
  const main = photo(`${module.id}-pinout`);
  if (module.id === "pca") return [main, photo("pca-power-pinout")];
  if (module.id === "neo") return [main, img("neopixel.png")];
  return [main];
}

function loadReviewed(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? MODULES.filter((module) => value.includes(module.id)).map((module) => module.id) : [];
  } catch {
    return [];
  }
}

function searchText(module: ModuleInfo) {
  const pins = module.wires.map((wire) => {
    const destination = wire.shield ? wire.shield.row : wire.to;
    return `${wire.from} ${destination} ${wire.gpio === undefined ? "" : `GPIO ${wire.gpio}`}`;
  });
  return normalize([module.name, module.where, module.summary, DEST[module.dest], ...pins].join(" "));
}

function normalize(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function ModuleSource({ module }: { module: ModuleInfo }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ranges = MODULE_CODE[module.id];
  const range = ranges[active]!;

  return (
    <details className={buttons.disclosure} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Código del kit</summary>
      {open && (
        <div className={s.codePanel}>
          {ranges.length > 1 && (
            <div className={s.filters} role="group" aria-label="Fragmentos del firmware">
              {ranges.map((snippet, index) => (
                <button key={snippet.label} type="button" className={buttons.button} aria-pressed={active === index} onClick={() => setActive(index)}>
                  {snippet.label}
                </button>
              ))}
            </div>
          )}
          <SourceCode file={range.file} range={range} />
          <a href="#codigo">Ver todos los archivos de Arduino</a>
        </div>
      )}
    </details>
  );
}

export function ComponentGuide({ moduleId }: { moduleId?: string }) {
  const [filter, setFilter] = useState<Dest | "all">("all");
  const [query, setQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [reviewed, setReviewed] = useState<string[]>(loadReviewed);

  const filtered = useMemo(() => {
    const normalized = normalize(query.trim());
    return MODULES.filter((module) =>
      (filter === "all" || module.dest === filter) &&
      (!normalized || searchText(module).includes(normalized)),
    );
  }, [filter, query]);

  const selected = filtered.find((module) => module.id === moduleId) ?? filtered[0];
  const selectedId = selected?.id;
  const isReviewed = selected !== undefined && reviewed.includes(selected.id);
  const currentIndex = MODULES.findIndex((module) => module.id === selected?.id);
  const laterModules = [...MODULES.slice(currentIndex + 1), ...MODULES.slice(0, Math.max(0, currentIndex))];
  const next = laterModules.find((module) => !reviewed.includes(module.id));

  useLayoutEffect(() => {
    const detail = document.getElementById("component-detail");
    if (!detail) return;
    if (detail.getBoundingClientRect().top < parseFloat(getComputedStyle(detail).scrollMarginBlockStart)) {
      detail.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [selectedId]);

  function toggleReviewed() {
    if (!selected) return;
    const next = isReviewed ? reviewed.filter((id) => id !== selected.id) : [...reviewed, selected.id];
    setReviewed(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // El avance sigue disponible durante la sesión.
    }
  }

  function showNextPending() {
    if (next) {
      setFilter("all");
      setQuery("");
      window.location.hash = `componentes/${next.id}`;
      document.getElementById("component-detail")?.scrollIntoView({ block: "start" });
    }
  }

  return (
    <div className={s.guide}>
      <div className={s.toolbar} data-filters-open={filtersOpen || undefined}>
        <label className={s.mobilePicker}>
          <span className="visually-hidden">Componente</span>
          <span className={s.select}>
            <select value={selectedId ?? ""} disabled={!selected} onChange={(event) => {
              setFiltersOpen(false);
              window.location.hash = `componentes/${event.target.value}`;
            }}>
              {!selected && <option value="">Sin resultados</option>}
              {filtered.map((module) => <option key={module.id} value={module.id}>{module.name}</option>)}
            </select>
          </span>
        </label>
        <button
          type="button"
          className={`${buttons.button} ${s.mobileFilters}`}
          aria-expanded={filtersOpen}
          aria-controls="component-filters"
          onClick={() => setFiltersOpen((open) => !open)}
        >
          Filtrar
        </button>
        <div id="component-filters" className={s.filterFields}>
          <label className={s.search}>
            <span>Buscar componente</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="RFID, A4, GPIO…"
            />
          </label>
          <label className={s.field}>
            <span>Conexión</span>
            <span className={s.select}>
              <select value={filter} onChange={(event) => setFilter(event.target.value as Dest | "all")}>
                <option value="all">Todas</option>
                {(Object.keys(DEST) as Dest[]).map((dest) => (
                  <option key={dest} value={dest}>{DEST[dest]}</option>
                ))}
              </select>
            </span>
          </label>
        </div>
      </div>

      <div className={s.workspace}>
        {filtered.length > 0 ? <nav className={s.catalog} aria-label="Catálogo de componentes">
          {filtered.map((module) => (
            <a
              key={module.id}
              className={`${buttons.catalogItem} ${s.product}`}
              href={`#componentes/${module.id}`}
              aria-current={module.id === selected?.id ? "true" : undefined}
            >
              <strong>{module.name}</strong>
              {reviewed.includes(module.id) && <span className={s.done}>Revisado</span>}
            </a>
          ))}
        </nav> : <p className={s.empty} role="status">Sin resultados. Prueba con otro nombre, pin o filtro.</p>}

        {selected && <article id="component-detail" className={s.detail} tabIndex={-1} aria-labelledby="module-name">
          <ComponentPinout key={`pinout-${selected.id}`} module={selected} />
          <ModuleSource key={`code-${selected.id}`} module={selected} />

          <div className={s.test}>
            <span>Prueba rápida</span>
            <p>{selected.test}</p>
          </div>

          <footer className={s.actions}>
            <button type="button" className={`${buttons.button} ${isReviewed ? buttons.success : buttons.primary}`} onClick={toggleReviewed}>
              {isReviewed ? "Marcar como pendiente" : "Marcar como revisado"}
            </button>
            {next && <button type="button" className={buttons.button} onClick={showNextPending}>Siguiente pendiente</button>}
            <a className={buttons.button} href="#checklist">Primer encendido</a>
            <span className={s.progress} role="status">{reviewed.length} de {MODULES.length} revisados</span>
          </footer>
        </article>}
      </div>
    </div>
  );
}

function ComponentPinout({ module }: { module: ModuleInfo }) {
  const [showBoard, setShowBoard] = useState(false);
  const preview = partImage(module.id);
  const model = CAD_MODELS.find(({ id }) => id === COMPONENT_CAD[module.id]);
  const illustrations = diagrams(module);

  return (
    <>
      <header className={s.detailHead}>
        {preview && <div className={s.partPhoto}><ExpandableImage src={preview.src} title={module.name} compact /></div>}
        <div>
          <h2 id="module-name">{module.name}</h2>
          <p className={s.route}>{module.where}</p>
        </div>
        <div className={s.detailActions}>
          <button type="button" className={buttons.button} aria-haspopup="dialog" onClick={() => setShowBoard(true)}>Ver la Shield</button>
          {model && <CadModelButton model={model} />}
        </div>
      </header>

      <PinoutDetail module={module} showDestination={false} />
      <p className={s.summary}>{module.summary}</p>
      {illustrations.length > 0 && (
        <section aria-labelledby="module-illustrations">
          <h3 id="module-illustrations" className={s.illustrationsTitle}>Ilustraciones de montaje</h3>
          <div className={s.diagrams}>
            {illustrations.map((url, index) => (
              <div key={url}><ExpandableImage src={url} title={`Ilustración ${illustrations.length > 1 ? `${index + 1} ` : ""}de ${module.name}`} /></div>
            ))}
            {module.id === "motor" && <div><ExpandableImage src={photo("dcmotor_propeller")} title="Motor DC con hélice" /></div>}
          </div>
        </section>
      )}
      {showBoard && <ManualDialog title={`Sensor Shield · ${module.name}`} onClose={() => setShowBoard(false)}><ShieldBoard module={module} /></ManualDialog>}
    </>
  );
}
