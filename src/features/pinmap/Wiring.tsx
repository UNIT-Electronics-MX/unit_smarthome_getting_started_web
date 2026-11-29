import { SHIELD_ROWS, SHIELD_TERMINALS, type ModuleInfo } from "@/content/kit";
import s from "./Wiring.module.css";

export function Wiring({ module }: { module: ModuleInfo }) {
  const shieldWires = module.wires.filter((wire) => wire.shield !== undefined);
  const connections = module.wires.filter((wire) => wire.to !== undefined);
  const rows = SHIELD_ROWS.filter(({ pin }) => shieldWires.some((wire) => wire.shield.row === pin));
  const otherGpio = connections.some((wire) => wire.gpio !== undefined);

  return (
    <div className={s.wiring}>
      {rows.length > 0 && (
        <table>
          <caption>Sensor Shield</caption>
          <thead>
            <tr>
              <th scope="col">Fila</th>
              <th scope="col">Señal (S)</th>
              <th scope="col">VCC (V)</th>
              <th scope="col">GND (G)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ pin }) => (
              <tr key={pin}>
                <th scope="row"><code>{pin}</code></th>
                {SHIELD_TERMINALS.map((terminal) => {
                  const wire = shieldWires.find((wire) => wire.shield.row === pin && wire.shield.terminal === terminal);
                  return (
                    <td key={terminal}>
                      {wire?.from ?? <span className={s.muted}>—</span>}
                      {wire?.gpio !== undefined && <> <small>GPIO {wire.gpio}</small></>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {connections.length > 0 && (
        <table>
          <caption>{rows.length > 0 ? "Otras conexiones" : "Pinout del módulo"}</caption>
          <thead>
            <tr>
              <th scope="col">Pin o cable</th>
              <th scope="col">Destino</th>
              {otherGpio && <th scope="col">GPIO</th>}
            </tr>
          </thead>
          <tbody>
            {connections.map((wire) => (
              <tr key={wire.from}>
                <th scope="row">{wire.from}</th>
                <td>{wire.to}</td>
                {otherGpio && <td>{wire.gpio ?? "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {module.wires.some((wire) => wire.gpio !== undefined) && (
        <p>GPIO del RP2040.{rows.length > 1 && " «—» indica un terminal sin conexión en esa fila."}</p>
      )}
    </div>
  );
}
