import type { FirmwareManifest } from "@/features/flasher/manifest";
import { MicroPythonPage } from "@/features/micropython/MicroPythonPage";
import { useId, useState, type ReactNode } from "react";
import { MODULES, moduleAtShieldRow, SHIELD_ROWS, type ModuleId, type ModuleInfo } from "@/content/kit";
import { PcaInputWiring, PinoutDetail } from "@/features/pinmap/PinoutDetail";
import { ShieldBoard } from "@/features/pinmap/ShieldBoard";
import { WiringDiagram } from "@/features/pinmap/WiringDiagram";
import { ManualDialog } from "@/ui/ManualDialog";
import buttons from "@/ui/ManualButton.module.css";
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

export function ConnectionStage({ selected, onSelect, onPart, manifest, openTest }: {
  selected: ModuleId;
  manifest: FirmwareManifest | null;
  openTest?: boolean;
  onSelect: (id: ModuleId) => void;
  onPart: (id: ModuleId) => void;
}) {
  const module = MODULES.find(({ id }) => id === selected)!;
  const pcaMap = usesPcaChannelMap(selected);
  const [showPinout, setShowPinout] = useState(false);
  const [showTest, setShowTest] = useState(openTest);

  return (
    <div className={s.stage}>
      <div className={s.stageTools}>
        <label className={s.picker}>
          <span>Módulo</span>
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
        </label>
        <div className={s.quickPick} role="group" aria-label="Conexiones del servo">
          <button type="button" className={buttons.button} aria-pressed={!pcaMap} onClick={() => { setShowPinout(false); if (pcaMap) onSelect("ldr"); }}>Sensor Shield</button>
          <button type="button" className={buttons.button} aria-pressed={selected === "pca"} onClick={() => { setShowPinout(false); onSelect("pca"); }}>PCA9685</button>
          <button type="button" className={buttons.button} aria-pressed={selected === "servo"} onClick={() => { setShowPinout(false); onSelect("servo"); }}>Servo CH0</button>
        </div>
      </div>

      <div className={s.panes}>
        <section className={s.diagramPane} aria-label={`Conexiones de ${module.name}`}>
          <div className={s.diagramHead}>
            <h3>{module.name}</h3>
            <div className={s.views} role="group" aria-label="Vista de conexiones">
              <button type="button" className={buttons.button} aria-pressed={!showPinout} onClick={() => setShowPinout(false)}>Mapa</button>
              <button type="button" className={buttons.button} aria-pressed={showPinout} onClick={() => setShowPinout(true)}>Cableado</button>
            </div>
          </div>
          {showPinout
            ? <ConnectionPanel module={module} onPart={onPart} />
            : <div className={s.map}>
                {pcaMap ? <PcaChannelMap module={selected} /> : <ShieldBoard fit module={module} usedRows={usedRows} onPickRow={(row) => {
                  const next = moduleAtShieldRow(row);
                  if (next) onSelect(next.id);
                }} />}
              </div>}
        </section>
        <section className={s.optionalTest} aria-label="Pruebas USB">
          <button type="button" className={buttons.button} aria-expanded={showTest} onClick={() => setShowTest((open) => !open)}>
            {showTest ? "Ocultar prueba" : "Probar el módulo"}
          </button>
          {showTest && <MicroPythonPage manifest={manifest} view="programas" module={selected} onShowWiring={() => { setShowTest(false); setShowPinout(true); }} />}
        </section>
      </div>
    </div>
  );
}

export function ConnectionPanel({ module, onPart, code, codeVisible, onCodeChange }: {
  module: ModuleInfo;
  onPart: (id: ModuleId) => void;
  code?: ReactNode;
  codeVisible?: boolean;
  onCodeChange?: (show: boolean) => void;
}) {
  const [diagramOpen, setDiagramOpen] = useState(false);
  const heading = useId();
  const physical = hasPhysicalPinout(module.id);
  const pinout = module.id === "pca" ? <PcaInputWiring />
    : module.id === "neo" ? <NeoPinout />
    : physical ? <PhysicalPinout module={module} />
    : <WiringDiagram module={module} />;

  return (
    <aside className={s.module} aria-labelledby={heading}>
      <header className={s.moduleHead}>
        <h3 id={heading}>{codeVisible ? `Prueba paso a paso · ${module.name}` : module.id === "pca" ? "Conecta el PCA9685" : `Pinout · ${module.name}`}</h3>
        {code && <div className={s.views} role="group" aria-label="Panel del módulo">
          <button type="button" className={buttons.button} aria-pressed={!codeVisible} onClick={() => onCodeChange?.(false)}>Cableado</button>
          <button type="button" className={buttons.button} aria-pressed={!!codeVisible} onClick={() => onCodeChange?.(true)}>Probar</button>
        </div>}
      </header>
      <div key={module.id} className={s.pins} hidden={codeVisible} tabIndex={0} role="region" aria-label="Pinout y destino de cada cable">
        {module.id === "rfid" && <p className={s.warning}>Alimenta el RC522 desde el pin 3V3 de la DualMCU ONE.</p>}
        {pinout}
        {module.id !== "rfid" && module.danger && <p className={s.warning}>{module.danger}</p>}
        {module.note && <p className={s.note}>{module.note}</p>}
      </div>
      {code && <div className={s.pins} hidden={!codeVisible}>
        {code}
      </div>}
      <footer className={s.actions} hidden={codeVisible}>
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
