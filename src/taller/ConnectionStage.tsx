import { useState } from "react";
import { CASA_ALL_STEPS, CASA_PART_NODES } from "@/content/casa";
import { MODULES, moduleAtShieldRow, SHIELD_ROWS, type ModuleId } from "@/content/kit";
import { partPhoto } from "@/content/partImages";
import { PinoutDetail } from "@/features/pinmap/PinoutDetail";
import { ShieldBoard } from "@/features/pinmap/ShieldBoard";
import { Wiring } from "@/features/pinmap/Wiring";
import { ManualDialog } from "@/ui/ManualDialog";
import buttons from "@/ui/ManualButton.module.css";
import { Casa3D } from "./Casa3D";
import s from "./ConnectionStage.module.css";

const DESTINATIONS = [
  { id: "shield", label: "Sensor Shield" },
  { id: "hub", label: "Hub I2C" },
  { id: "pca", label: "PCA9685" },
  { id: "hbridge", label: "Puente H" },
] as const;
const usedRows = SHIELD_ROWS.filter(({ pin }) => moduleAtShieldRow(pin)).map(({ pin }) => pin);

export function ConnectionStage({ selected, onSelect, onPart }: {
  selected: ModuleId;
  onSelect: (id: ModuleId) => void;
  onPart: (id: ModuleId) => void;
}) {
  const [diagramOpen, setDiagramOpen] = useState(false);
  const [view, setView] = useState<"casa" | "shield">("casa");
  const module = MODULES.find(({ id }) => id === selected)!;
  const photo = partPhoto(module.id);
  const motorPhoto = module.id === "motor" ? partPhoto("dcmotor") : undefined;

  return (
    <div className={s.stage}>
      <label className={s.picker}>
        <span>Módulo a revisar</span>
        <select value={selected} onChange={(event) => {
          const next = MODULES.find(({ id }) => id === event.target.value);
          if (next) onSelect(next.id);
        }}>
          {DESTINATIONS.map((group) => (
            <optgroup key={group.id} label={group.label}>
              {MODULES.filter(({ dest }) => dest === group.id).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </optgroup>
          ))}
        </select>
        <span className={s.views} role="group" aria-label="Vista">
          <button type="button" className={buttons.button} aria-pressed={view === "casa"} onClick={() => setView("casa")}>Casa 3D</button>
          <button type="button" className={buttons.button} aria-pressed={view === "shield"} onClick={() => setView("shield")}>Mapa del Shield</button>
        </span>
      </label>

      <div className={s.panes}>
        <div className={s.map}>
          {view === "casa"
            ? <Casa3D assembled={CASA_ALL_STEPS} focus={CASA_PART_NODES[module.id] ?? []} label={`Casa en 3D con ${module.name} resaltado`} />
            : <ShieldBoard fit module={module} usedRows={usedRows} onPickRow={(row) => {
                const next = moduleAtShieldRow(row);
                if (next) onSelect(next.id);
              }} />}
        </div>
        <aside className={s.module} aria-labelledby="review-module-name">
          <header className={s.moduleHead} aria-live="polite">
            <div className={s.pictures}>
              {photo && <img src={photo} alt={motorPhoto ? "Puente H MX1508" : `Foto de ${module.name}`} />}
              {motorPhoto && <img src={motorPhoto} alt="Motor DC con hélice" />}
            </div>
            <div>
              <h3 id="review-module-name">{module.name}</h3>
              <p>{module.where}</p>
            </div>
          </header>
          <div key={selected} className={s.pins} tabIndex={0} role="region" aria-label="Destinos de los cables">
            {module.danger && <p className={s.warning}>{module.danger}</p>}
            <Wiring module={module} />
            {module.note && <p className={s.note}>{module.note}</p>}
          </div>
          <footer className={s.actions}>
            <button type="button" className={buttons.button} aria-haspopup="dialog" onClick={() => setDiagramOpen(true)}>Ampliar diagrama</button>
            <button type="button" className={buttons.button} onClick={() => onPart(selected)}>Ver ficha</button>
          </footer>
        </aside>
      </div>

      {diagramOpen && (
        <ManualDialog title={`Cableado de ${module.name}`} onClose={() => setDiagramOpen(false)}>
          <PinoutDetail module={module} />
        </ManualDialog>
      )}
    </div>
  );
}
