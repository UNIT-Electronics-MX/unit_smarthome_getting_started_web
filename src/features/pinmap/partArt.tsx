import type { ReactNode } from "react";
import type { PartKey } from "@/content/partImages";

/**
 * Dibujos SVG de cada pieza del kit (colores de la placa real y su componente distintivo).
 * `art(cx, top)` dibuja centrado en `cx`, ocupando ~70 de alto desde `top`.
 * Colores fijos a propósito: representan el hardware, no el tema de la página.
 */

export interface Part { pcb: string; edge: string; art?: (cx: number, top: number) => ReactNode }

const metal = "#c9ced6";
const gold = "#d4b062";

export const PARTS: Record<PartKey, Part> = {
  ldr: {
    pcb: "#16181d", edge: "#3a3f4a",
    art: (cx, t) => (
      <g>
        <path d={`M${cx - 8} ${t + 58}V${t + 70}M${cx + 8} ${t + 58}V${t + 70}`} stroke={metal} strokeWidth={2.5} />
        <circle cx={cx} cy={t + 34} r={24} fill="#d9b37c" stroke="#8a6a3a" strokeWidth={2} />
        <path d={`M${cx - 15} ${t + 20}h30v7h-30v7h30v7h-30v7h30`} fill="none" stroke="#8b2c1a" strokeWidth={3} strokeLinejoin="round" />
      </g>
    ),
  },
  enc: {
    pcb: "#16181d", edge: "#3a3f4a",
    art: (cx, t) => (
      <g>
        <rect x={cx - 27} y={t + 8} width={54} height={54} rx={4} fill="#8f98a3" stroke="#5b636d" strokeWidth={2} />
        <circle cx={cx} cy={t + 35} r={19} fill={metal} stroke="#7d8590" strokeWidth={2} />
        <circle cx={cx} cy={t + 35} r={11} fill="#eef0f3" stroke="#9aa2ad" strokeWidth={1.5} />
        <path d={`M${cx - 11} ${t + 30}H${cx + 11}`} stroke="#7d8590" strokeWidth={2} />
      </g>
    ),
  },
  neo: {
    pcb: "#c8202a", edge: "#8e141b",
    art: (cx, t) => (
      <g>
        <rect x={cx - 20} y={t + 14} width={40} height={40} rx={4} fill="#f6f4ee" stroke="#b9b4a8" strokeWidth={2} />
        <circle cx={cx} cy={t + 34} r={12} fill="#fff6cf" stroke="#d8cfa5" strokeWidth={1.5} />
        <circle cx={cx - 5} cy={t + 31} r={2.5} fill="#e53935" />
        <circle cx={cx + 5} cy={t + 31} r={2.5} fill="#43a047" />
        <circle cx={cx} cy={t + 39} r={2.5} fill="#1e88e5" />
      </g>
    ),
  },
  touch: {
    pcb: "#1565c0", edge: "#0d4687",
    art: (cx, t) => (
      <g fill="none" stroke="#d7ecff" strokeWidth={2.5}>
        {[6, 13, 20, 27].map((r) => <circle key={r} cx={cx} cy={t + 36} r={r} />)}
      </g>
    ),
  },
  buzzer: {
    pcb: "#16181d", edge: "#3a3f4a",
    art: (cx, t) => (
      <g>
        <circle cx={cx} cy={t + 35} r={29} fill="#0d0d0f" stroke="#34363c" strokeWidth={3} />
        <circle cx={cx} cy={t + 35} r={6} fill="#000" stroke="#4a4d55" strokeWidth={2} />
        <text x={cx - 20} y={t + 22} fill="#9aa0aa" fontSize={14} fontWeight={700}>+</text>
      </g>
    ),
  },
  rfid: {
    pcb: "#0d4f8f", edge: "#083463",
    art: (cx, t) => (
      <g fill="none" stroke="#b9d3f0" strokeWidth={2.5}>
        {[0, 8, 16].map((d) => <rect key={d} x={cx - 40 + d} y={t + 6 + d} width={80 - 2 * d} height={58 - 2 * d} rx={10 - d / 3} />)}
        <rect x={cx - 6} y={t + 30} width={12} height={10} fill="#1b1b1b" stroke="none" />
      </g>
    ),
  },
  pir: {
    pcb: "#2e7d32", edge: "#1c5520",
    art: (cx, t) => (
      <g>
        <circle cx={cx} cy={t + 35} r={31} fill="#f4f4f1" stroke="#cfcfca" strokeWidth={2} />
        {[[0, -14], [-12, -6], [12, -6], [-12, 8], [12, 8], [0, 15], [0, 0]].map(([dx, dy]) => (
          <circle key={`${dx}${dy}`} cx={cx + dx!} cy={t + 35 + dy!} r={7} fill="none" stroke="#dededa" strokeWidth={1.5} />
        ))}
      </g>
    ),
  },
  flame: {
    pcb: "#c62828", edge: "#8a1717",
    art: (cx, t) => (
      <g>
        <rect x={cx - 44} y={t + 34} width={22} height={6} fill={metal} />
        <circle cx={cx - 46} cy={t + 37} r={11} fill="#111" stroke="#333" strokeWidth={2} />
        <rect x={cx - 4} y={t + 16} width={36} height={36} rx={3} fill="#2059c8" stroke="#123b8a" strokeWidth={2} />
        <circle cx={cx + 14} cy={t + 34} r={8} fill="#f1f1f1" />
        <path d={`M${cx + 9} ${t + 34}h10M${cx + 14} ${t + 29}v10`} stroke="#999" strokeWidth={2} />
      </g>
    ),
  },
  rain: {
    pcb: "#1d4fa8", edge: "#123576",
    art: (cx, t) => (
      <g>
        <rect x={cx - 38} y={t + 18} width={34} height={34} rx={3} fill="#2a6ae0" stroke="#173f8a" strokeWidth={2} />
        <circle cx={cx - 21} cy={t + 35} r={8} fill="#f1f1f1" />
        <rect x={cx + 6} y={t + 22} width={32} height={26} rx={2} fill="#141414" />
        {[0, 1, 2, 3].map((i) => <path key={i} d={`M${cx + 10 + i * 8} ${t + 18}v4M${cx + 10 + i * 8} ${t + 48}v4`} stroke={metal} strokeWidth={2} />)}
      </g>
    ),
  },
  ir: {
    pcb: "#16181d", edge: "#3a3f4a",
    art: (cx, t) => (
      <g>
        <rect x={cx - 18} y={t + 10} width={36} height={46} rx={4} fill="#0b0b0c" stroke="#3a3d44" strokeWidth={2} />
        <circle cx={cx} cy={t + 30} r={11} fill="#1d1f24" stroke="#50545c" strokeWidth={2} />
        <path d={`M${cx - 8} ${t + 56}V${t + 68}M${cx} ${t + 56}V${t + 68}M${cx + 8} ${t + 56}V${t + 68}`} stroke={metal} strokeWidth={2.5} />
      </g>
    ),
  },
  oled: {
    pcb: "#0f2f6b", edge: "#091d44",
    art: (cx, t) => (
      <g>
        <rect x={cx - 46} y={t + 8} width={92} height={56} rx={3} fill="#050608" stroke="#2b2f38" strokeWidth={2} />
        <text x={cx - 38} y={t + 26} fill="#5fd3ff" fontSize={10} fontFamily="monospace">UNIT 21.4°C</text>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => <rect key={i} x={cx - 38 + i * 11} y={t + 54 - (i % 4 + 1) * 5} width={7} height={(i % 4 + 1) * 5} fill="#3fa9f5" />)}
      </g>
    ),
  },
  aht: {
    pcb: "#2c3e9e", edge: "#1c2a72",
    art: (cx, t) => (
      <g>
        <rect x={cx - 16} y={t + 18} width={32} height={32} rx={3} fill="#eceae4" stroke="#b5b1a6" strokeWidth={2} />
        <circle cx={cx} cy={t + 34} r={5} fill="#7b7b7b" />
        <text x={cx} y={t + 66} fill="#e6ebff" fontSize={11} fontFamily="monospace" textAnchor="middle">AHT10</text>
      </g>
    ),
  },
  pca: {
    pcb: "#1e4fa6", edge: "#123574",
    art: (cx, t) => (
      <g>
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <rect x={cx - 44 + i * 23} y={t + 6} width={18} height={6} fill="#f5d33d" />
            <rect x={cx - 44 + i * 23} y={t + 13} width={18} height={6} fill="#e0352b" />
            <rect x={cx - 44 + i * 23} y={t + 20} width={18} height={6} fill="#1a1b1f" />
          </g>
        ))}
        <rect x={cx - 20} y={t + 36} width={40} height={22} rx={2} fill="#111" />
        {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${cx - 16 + i * 6.5} ${t + 32}v4M${cx - 16 + i * 6.5} ${t + 58}v4`} stroke={metal} strokeWidth={2} />)}
        <rect x={cx + 28} y={t + 38} width={18} height={18} rx={2} fill="#2e9c4a" />
      </g>
    ),
  },
  servo: {
    pcb: "#1f4fae", edge: "#14367a",
    art: (cx, t) => (
      <g>
        <rect x={cx - 48} y={t + 26} width={96} height={12} rx={3} fill="#3d7fe6" opacity={0.9} />
        <rect x={cx - 34} y={t + 14} width={68} height={50} rx={4} fill="#2f6fd6" stroke="#1d4fa8" strokeWidth={2} />
        <circle cx={cx - 14} cy={t + 14} r={10} fill="#f2f2f2" />
        <path d={`M${cx - 14} ${t + 14}L${cx + 18} ${t + 4}`} stroke="#f2f2f2" strokeWidth={7} strokeLinecap="round" />
        <text x={cx} y={t + 50} fill="#fff" fontSize={11} fontWeight={700} textAnchor="middle">SG90</text>
      </g>
    ),
  },
  motor: {
    pcb: "#c62828", edge: "#8a1717",
    art: (cx, t) => (
      <g>
        {[-28, 28].map((dx) => (
          <g key={dx}>
            <circle cx={cx + dx} cy={t + 24} r={15} fill="#a9b0ba" stroke="#6f7680" strokeWidth={2} />
            <path d={`M${cx + dx - 15} ${t + 24}a15 15 0 0 1 8 -13`} stroke="#3c4048" strokeWidth={5} fill="none" />
          </g>
        ))}
        <rect x={cx - 15} y={t + 46} width={30} height={18} rx={2} fill="#111" />
      </g>
    ),
  },
  hub: {
    pcb: "#0b0b0d", edge: "#33353b",
    art: (cx, t) => (
      <g>
        {[0, 1, 2, 3, 4].map((i) => {
          const x = cx - 74 + i * 31;
          return (
            <g key={i}>
              <rect x={x} y={t + 8} width={24} height={34} rx={2} fill="#efe6d2" stroke="#b6aa90" strokeWidth={1.5} />
              <rect x={x + 6} y={t + 12} width={12} height={8} rx={1} fill="#d2c6aa" />
              {[0, 1, 2, 3].map((p) => <rect key={p} x={x - 5} y={t + 16 + p * 6} width={5} height={3} fill={metal} />)}
            </g>
          );
        })}
        <text x={cx} y={t + 62} fill="#f2f2f2" fontSize={11} fontFamily="monospace" textAnchor="middle">5 puertos QW/ST</text>
      </g>
    ),
  },
  shield: { pcb: "#1f6fbf", edge: "#135496" },
  plate: {
    pcb: "#24262b", edge: "#454951",
    art: (cx, t) => (
      <g fill="none" stroke={gold} strokeWidth={2}>
        <rect x={cx - 44} y={t + 8} width={88} height={56} rx={3} />
        {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${cx - 38} ${t + 15 + i * 8.5}H${cx + (i % 2 ? 38 : 30)}`} />)}
      </g>
    ),
  },
  dcmotor: {
    pcb: "#2d323b", edge: "#4a505a",
    art: (cx, t) => (
      <g>
        <rect x={cx - 34} y={t + 20} width={52} height={32} rx={14} fill="#b9c0c9" stroke="#7c838f" strokeWidth={2} />
        <path d={`M${cx + 18} ${t + 36}H${cx + 34}`} stroke={metal} strokeWidth={4} />
        <ellipse cx={cx + 40} cy={t + 20} rx={6} ry={18} fill="#f2c230" />
        <ellipse cx={cx + 40} cy={t + 52} rx={6} ry={18} fill="#f2c230" />
        <circle cx={cx + 40} cy={t + 36} r={5} fill="#e0a800" />
      </g>
    ),
  },
  dualmcu: {
    pcb: "#07090e", edge: "#2a2f3a",
    art: (cx, t) => (
      <g>
        <rect x={cx - 30} y={t + 10} width={46} height={50} rx={3} fill="#bfc5ce" />
        <rect x={cx + 22} y={t + 22} width={22} height={22} rx={2} fill="#1b1d22" />
        <text x={cx} y={t + 72} fill="#fff" fontSize={11} fontWeight={800} textAnchor="middle">DualMCU ONE</text>
      </g>
    ),
  },
};

/** Pieza que representa cada destino de la columna derecha. */
export function partForTarget(title: string): PartKey | undefined {
  if (title === "Sensor Shield" || title === "Shield") return "shield";
  if (title === "Hub") return "hub";
  if (title === "PCA9685") return "pca";
  if (title === "MX1508") return "motor";
  if (title.startsWith("Servo")) return "servo";
  if (title.startsWith("Placa detectora")) return "plate";
  if (title.includes("cables del motor")) return "dcmotor";
  if (title.includes("DualMCU")) return "dualmcu";
  if (title.startsWith("DIN del LED")) return "neo";
  return undefined;
}

/** Nombre de la pieza que recibe la conexión. */
export function targetTitle(title: string) {
  return title === "Hub" ? "Hub I2C" : title;
}
