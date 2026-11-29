import type { ModuleInfo } from "@/content/kit";
import { Wiring } from "./Wiring";
import { WiringDiagram } from "./WiringDiagram";
import s from "./PinoutDetail.module.css";

export function PinoutDetail({ module, showDestination = true }: { module: ModuleInfo; showDestination?: boolean }) {
  return (
    <div className={s.detail}>
      {showDestination && <p className={s.destination}>{module.where}</p>}
      <div className={s.layout} data-chain={module.id === "neo" || undefined}>
        <div className={s.assignment}>
          <Wiring module={module} />
          {module.danger && <p className={s.warning}>{module.danger}</p>}
          {module.note && <p className={s.note}>{module.note}</p>}
        </div>
        <WiringDiagram key={module.id} module={module} />
      </div>
    </div>
  );
}
