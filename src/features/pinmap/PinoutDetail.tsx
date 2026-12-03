import { PCA_INPUTS, type ModuleInfo } from "@/content/kit";
import { Wiring } from "./Wiring";
import { WiringDiagram } from "./WiringDiagram";
import s from "./PinoutDetail.module.css";

export function PcaInputWiring() {
  return (
    <div className={s.pcaInputs}>
      {PCA_INPUTS.map(({ source, connector, pins }) => (
        <table className={s.inputTable} key={source}>
          <caption>{source} → {connector}</caption>
          <thead>
            <tr><th scope="col">Pin de origen</th><th scope="col">Pin en el PCA9685</th></tr>
          </thead>
          <tbody>
            {pins.map((pin) => (
              <tr key={pin.source}>
                <td>{pin.source}</td>
                <td>{pin.target}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}

export function PinoutDetail({ module, showDestination = true }: { module: ModuleInfo; showDestination?: boolean }) {
  return (
    <div className={s.detail}>
      {showDestination && <p className={s.destination}>{module.where}</p>}
      {module.id === "pca" ? (
        <>
          <PcaInputWiring />
          {module.note && <p className={s.note}>{module.note}</p>}
        </>
      ) : (
        <div className={s.layout} data-chain={module.id === "neo" || undefined}>
          <div className={s.assignment}>
            <Wiring module={module} />
            {module.danger && <p className={s.warning}>{module.danger}</p>}
            {module.note && <p className={s.note}>{module.note}</p>}
          </div>
          <WiringDiagram key={module.id} module={module} />
        </div>
      )}
    </div>
  );
}
