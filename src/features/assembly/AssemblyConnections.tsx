import { useState } from "react";
import { MODULES, VALIDATE, img, type ModuleId } from "@/content/kit";
import { PinoutDetail } from "@/features/pinmap/PinoutDetail";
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
  const [moduleId, setModuleId] = useState<ModuleId>("pca");
  const module = MODULES.find(({ id }) => id === moduleId);

  return (
    <div className={s.pinoutDetail}>
      <label className={s.wiringPicker}>
        <span>Componente que vas a conectar</span>
        <span className={s.selectField}>
          <select value={moduleId} onChange={(event) => {
            const selected = MODULES.find(({ id }) => id === event.target.value);
            if (selected) setModuleId(selected.id);
          }}>
            {MODULES.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </span>
      </label>
      {module && <PinoutDetail module={module} />}
      <ul className={s.compatibility}>
        {VALIDATE.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  );
}
