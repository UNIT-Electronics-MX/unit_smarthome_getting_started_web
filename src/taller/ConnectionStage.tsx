import { useId, useState, type ReactNode } from "react";
import { CASA_ALL_STEPS, CASA_PART_NODES } from "@/content/casa";
import { MODULES, moduleAtShieldRow, SHIELD_ROWS, type ModuleId, type ModuleInfo } from "@/content/kit";
import { PcaInputWiring, PinoutDetail } from "@/features/pinmap/PinoutDetail";
import { ShieldBoard } from "@/features/pinmap/ShieldBoard";
import { WiringDiagram } from "@/features/pinmap/WiringDiagram";
import { ManualDialog } from "@/ui/ManualDialog";
import buttons from "@/ui/ManualButton.module.css";
import { Casa3D } from "./Casa3D";
import { PcaChannelMap, usesPcaChannelMap } from "./PcaChannelMap";
import { NeoPinout } from "./NeoPinout";
import { hasPhysicalPinout, PhysicalPinout } from "./PhysicalPinout";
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
  const [view, setView] = useState<"casa" | "shield">("shield");
  const module = MODULES.find(({ id }) => id === selected)!;
  const pcaMap = usesPcaChannelMap(selected);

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
          <button type="button" className={buttons.button} aria-pressed={view === "shield"} onClick={() => setView("shield")}>{pcaMap ? "Mapa del PCA9685" : "Mapa del Shield"}</button>
        </span>
      </label>

      <div className={s.panes}>
        <div className={s.map}>
          {view === "casa"
            ? <Casa3D assembled={CASA_ALL_STEPS} focus={CASA_PART_NODES[module.id] ?? []} label={`Casa en 3D con ${module.name} resaltado`} />
            : pcaMap ? <PcaChannelMap module={selected} /> : <ShieldBoard fit module={module} usedRows={usedRows} onPickRow={(row) => {
                const next = moduleAtShieldRow(row);
                if (next) onSelect(next.id);
              }} />}
        </div>
        <ConnectionPanel module={module} onPart={onPart} />
      </div>
    </div>
  );
}

export function ConnectionPanel({ module, onPart, picker, assembly }: {
  module: ModuleInfo;
  onPart: (id: ModuleId) => void;
  picker?: ReactNode;
  assembly?: boolean;
}) {
  const [diagramOpen, setDiagramOpen] = useState(false);
  const heading = useId();
  const physical = hasPhysicalPinout(module.id);
  const pinout = module.id === "pca" ? <PcaInputWiring />
    : module.id === "neo" ? <NeoPinout />
    : physical ? <PhysicalPinout module={module} />
    : <WiringDiagram module={module} />;

  return (
    <aside id={assembly ? "assembly-pinout" : undefined} className={s.module} aria-labelledby={heading} tabIndex={assembly ? -1 : undefined} data-picker={picker ? true : undefined}>
      {picker}
      <header className={s.moduleHead}>
        <h3 id={heading}>{module.id === "pca" ? "Conecta el PCA9685" : `Pinout · ${module.name}`}</h3>
      </header>
      <div key={module.id} className={s.pins} tabIndex={0} role="region" aria-label="Pinout y destino de cada cable">
        {module.id === "rfid" && <p className={s.warning}>Alimenta el RC522 desde el pin 3V3 de la DualMCU ONE.</p>}
        {pinout}
        {module.id !== "rfid" && module.danger && <p className={s.warning}>{module.danger}</p>}
        {module.note && <p className={s.note}>{module.note}</p>}
      </div>
      <footer className={s.actions}>
        <button type="button" className={buttons.button} aria-haspopup="dialog" onClick={() => setDiagramOpen(true)}>{module.id === "pca" ? "Ampliar conexiones" : "Ampliar diagrama"}</button>
        <button type="button" className={buttons.button} onClick={() => onPart(module.id)}>Ver ficha</button>
      </footer>

      {diagramOpen && (
        <ManualDialog title={`Cableado de ${module.name}`} onClose={() => setDiagramOpen(false)}>
          {physical ? pinout : <PinoutDetail module={module} />}
        </ManualDialog>
      )}
    </aside>
  );
}
