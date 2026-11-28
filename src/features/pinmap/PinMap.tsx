import { useState } from "react";
import { MODULES, SHIELD_ROWS, img, type ModuleInfo, type Wire } from "@/content/kit";
import s from "./PinMap.module.css";

const DEST_LABEL: Record<ModuleInfo["dest"], string> = {
  shield: "Sensor Shield", hub: "Hub I2C", pca: "PCA9685", hbridge: "Puente H",
};
const COLOR: Record<Wire["color"], string> = {
  s: "var(--w-scl)", v: "var(--w-vcc)", g: "var(--w-gnd)", sda: "var(--w-sda)", scl: "var(--w-scl)", o: "var(--w-res)",
};

function rowOwner(pin: string): ModuleInfo | undefined {
  return MODULES.find((m) => m.rows.includes(pin));
}

export function PinMap() {
  const [selId, setSelId] = useState("neo");
  const sel = MODULES.find((m) => m.id === selId) ?? MODULES[0]!;
  const used = (pin: string, col: "S" | "V" | "G") =>
    sel.wires.some((w) => w.to.startsWith(`${pin} · ${col}`));

  const rows = (side: "a" | "d") => SHIELD_ROWS.filter((r) => r.side === side).map((r) => {
    const owner = rowOwner(r.pin);
    const active = sel.rows.includes(r.pin);
    return (
      <button
        key={r.pin}
        type="button"
        className={`${s.row} ${active ? s.active : ""} ${r.reserved ? s.reserved : ""}`}
        onClick={() => owner && setSelId(owner.id)}
        disabled={!owner}
        aria-pressed={active}
      >
        <span className={s.pin}>{r.pin}</span>
        <span className={s.dots} aria-hidden="true">
          {(["S", "V", "G"] as const).map((c) => (
            <i key={c} className={`${s.dot} ${s[`d${c}`]} ${active && used(r.pin, c) ? s.on : ""}`} />
          ))}
        </span>
        <span className={s.owner}>{r.reserved ? `No usar · ${r.reserved}` : owner ? owner.name : "libre"}</span>
      </button>
    );
  });

  return (
    <div className={s.wrap}>
      <div className={s.list} role="list" aria-label="Módulos">
        {(["shield", "hub", "pca", "hbridge"] as const).map((dest) => (
          <div key={dest} className={s.group}>
            <p className={s.groupTitle}>{DEST_LABEL[dest]}</p>
            {MODULES.filter((m) => m.dest === dest).map((m) => (
              <button key={m.id} type="button" role="listitem" aria-pressed={m.id === selId}
                className={`${s.mod} ${m.id === selId ? s.modOn : ""}`} onClick={() => setSelId(m.id)}>
                <strong>{m.name}</strong><span>{m.where}</span>
              </button>
            ))}
          </div>
        ))}
      </div>

      <div className={s.board} aria-label="Sensor Shield">
        <p className={s.boardTitle}>Sensor Shield V5 <span>S señal · V 5 V · G tierra</span></p>
        <div className={s.cols}>
          <div><p className={s.side}>Analógico</p>{rows("a")}</div>
          <div><p className={s.side}>Digital</p>{rows("d")}</div>
        </div>
        {sel.dest !== "shield" && <p className={s.offShield}>{sel.name} no va a la Shield: va a {DEST_LABEL[sel.dest]}.</p>}
      </div>

      <article className={s.detail} aria-live="polite">
        <h3>{sel.name}</h3>
        <p className={s.where}>{sel.where}{sel.gpio ? ` · GPIO RP2040 ${sel.gpio}` : ""}</p>
        <table className={s.table}>
          <thead><tr><th>Pin del módulo</th><th>Va a</th></tr></thead>
          <tbody>
            {sel.wires.map((w) => (
              <tr key={w.from + w.to}>
                <td><i className={s.swatch} style={{ background: COLOR[w.color] }} />{w.from}</td>
                <td>{w.to}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {sel.danger && <p className={s.danger}>{sel.danger}</p>}
        {sel.note && <p className={s.note}>{sel.note}</p>}
        {sel.diagram && <img className={s.diagram} src={img(sel.diagram)} alt={`Diagrama de conexión: ${sel.name}`} loading="lazy" />}
      </article>
    </div>
  );
}
