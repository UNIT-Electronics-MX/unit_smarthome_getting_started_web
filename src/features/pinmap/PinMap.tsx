import { useRef, useState } from "react";
import { MODULES, SHIELD_ROWS, SHIELD_TERMINALS, type ShieldRow } from "@/content/kit";
import buttons from "@/ui/ManualButton.module.css";
import { PinoutDetail } from "./PinoutDetail";
import { ShieldBoard } from "./ShieldBoard";
import s from "./PinMap.module.css";

const SIDES = [{ id: "a", name: "Analógico" }, { id: "d", name: "Digital" }] as const;
const TERMINALS = { S: "S · Señal", V: "V · VCC", G: "G · GND" };

function moduleAt(pin: string) {
  return MODULES.find((module) => module.wires.some((wire) => wire.shield?.row === pin));
}

function rowLabel(row: ShieldRow) {
  return `${row.pin} · ${row.reserved ?? moduleAt(row.pin)?.name ?? "Libre"}`;
}

export function PinMap({ showComponentLink = true }: { showComponentLink?: boolean }) {
  const [pin, setPin] = useState("A4");
  const detail = useRef<HTMLElement>(null);
  const row = SHIELD_ROWS.find((entry) => entry.pin === pin);
  const module = moduleAt(pin);
  const usedRows = SHIELD_ROWS.filter(({ pin }) => moduleAt(pin)).map(({ pin }) => pin);

  function pickFromBoard(pin: string) {
    setPin(pin);
    requestAnimationFrame(() => {
      detail.current?.focus({ preventScroll: true });
      detail.current?.scrollIntoView({ block: "start" });
    });
  }

  return (
    <div className={s.wrap}>
      <fieldset className={s.picker}>
        <legend>Fila de la Sensor Shield</legend>
        <label className={s.mobile}>
          <span className="visually-hidden">Seleccionar fila</span>
          <select value={pin} onChange={(event) => setPin(event.target.value)}>
            {SIDES.map(({ id, name }) => (
              <optgroup key={id} label={name}>
                {SHIELD_ROWS.filter(({ side }) => side === id).map((row) => (
                  <option key={row.pin} value={row.pin}>{rowLabel(row)}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className={s.rows}>
          {SIDES.map(({ id, name }) => (
            <div className={s.group} key={id} role="group" aria-label={name}>
              <span>{name}</span>
              <div>
                {SHIELD_ROWS.filter(({ side }) => side === id).map((row) => (
                  <button
                    key={row.pin}
                    type="button"
                    className={`${buttons.button} ${s.pinButton}`}
                    aria-label={rowLabel(row)}
                    aria-pressed={row.pin === pin}
                    onClick={() => setPin(row.pin)}
                  >
                    {row.pin}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </fieldset>

      <article ref={detail} id="shield-pin-detail" className={s.detail} tabIndex={-1} aria-labelledby="selected-shield-pin">
        <header className={s.head} aria-live="polite">
          <span>{pin} · GPIO {row?.gpio}</span>
          <h3 id="selected-shield-pin">{module?.name ?? (row?.reserved ? `Reservado · ${row.reserved}` : "Fila libre")}</h3>
        </header>
        {module && (
          <>
            <dl className={s.terminals}>
              {SHIELD_TERMINALS.map((terminal) => (
                <div key={terminal}>
                  <dt>{TERMINALS[terminal]}</dt>
                  <dd>{module.wires.find((wire) => wire.shield?.row === pin && wire.shield.terminal === terminal)?.from ?? "Sin conexión"}</dd>
                </div>
              ))}
            </dl>
            <PinoutDetail module={module} showDestination={false} />
            {showComponentLink && <a className={`${buttons.button} ${s.componentLink}`} href={`#componentes/${module.id}`}>Ver ficha del componente</a>}
          </>
        )}
      </article>

      <ShieldBoard module={module} usedRows={usedRows} onPickRow={pickFromBoard} />
    </div>
  );
}
