import { useState } from "react";
import { MODULES, VALIDATE, img, type ModuleInfo } from "@/content/kit";
import { PinoutDetail } from "@/features/pinmap/PinoutDetail";
import { ShieldBoard } from "@/features/pinmap/ShieldBoard";
import s from "./AssemblyGuide.module.css";

export function HubConnection() {
  return (
    <div className={s.pinoutDetail}>
      <p className={s.destination}>Usa un cable Qwiic a Qwiic del conector RP2040 de la DualMCU ONE a un puerto del Hub I2C. Pásalo antes de colocar la Sensor Shield.</p>
      <img className={s.hubDiagram} src={img("hub.png")} alt="Conexiones del Hub I2C hacia la DualMCU ONE, la pantalla OLED, el AHT10 y el PCA9685" />
    </div>
  );
}

export function AssemblyWiringReview() {
  return (
    <div className={s.pinoutDetail}>
      <ModuleWiring modules={MODULES} initialId="pca" />
      <ul className={s.compatibility}>
        {VALIDATE.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  );
}

export function ModuleWiring({ modules, initialId, showStepRows = false }: {
  modules: readonly ModuleInfo[];
  initialId?: ModuleInfo["id"];
  showStepRows?: boolean;
}) {
  const [moduleId, setModuleId] = useState(initialId);
  const module = modules.find(({ id }) => id === moduleId) ?? modules[0];

  if (!module) return null;

  const shieldRows = new Map<string, ModuleInfo["id"]>();
  if (showStepRows) {
    for (const item of modules) {
      for (const wire of item.wires) {
        if (wire.shield) shieldRows.set(wire.shield.row, item.id);
      }
    }
  }

  return (
    <div className={s.pinoutDetail}>
      {modules.length > 1 && (
        <label className={s.wiringPicker}>
          <span>Componente que vas a conectar</span>
          <span className={s.selectField}>
            <select value={module.id} onChange={(event) => {
              const selected = modules.find(({ id }) => id === event.target.value);
              if (selected) setModuleId(selected.id);
            }}>
              {modules.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </span>
        </label>
      )}
      <div className={s.wiringLayout}>
        <section className={s.shieldMap} aria-label="Mapa de la Sensor Shield">
          <h4>Mapa de la Sensor Shield</h4>
          {shieldRows.size > 1 && modules.length > 1 && (
            <p className={s.destination}>Selecciona una fila marcada para ver el cableado de su componente.</p>
          )}
          <ShieldBoard
            module={module}
            usedRows={[...shieldRows.keys()]}
            onPickRow={shieldRows.size > 0 ? (row) => setModuleId(shieldRows.get(row)) : undefined}
          />
        </section>
        <PinoutDetail module={module} />
      </div>
    </div>
  );
}
