import { PCA9685_TOP } from "@/content/cad";
import { PARTS } from "@/features/pinmap/partArt";
import type { PartKey } from "@/content/partImages";

/** Lienzo interno de una placa: 120 × 84. El dibujo de partArt ocupa ~100 × 70 centrado. */
export const BOARD_W = 120;
export const BOARD_H = 84;

/** Placa plana de un módulo dibujada en el rectángulo (x, y, w, h), en cualquier unidad. */
export function Board({ part, x = 0, y = 0, w, h }: { part: PartKey; x?: number; y?: number; w: number; h: number }) {
  if (part === "pca") return <image href={PCA9685_TOP} x={x} y={y} width={w} height={h} />;

  const p = PARTS[part];
  return (
    <g transform={`translate(${x} ${y}) scale(${w / BOARD_W} ${h / BOARD_H})`}>
      <rect width={BOARD_W} height={BOARD_H} rx={7} fill={p.pcb} stroke={p.edge} strokeWidth={3} />
      {[[8, 8], [BOARD_W - 8, 8], [8, BOARD_H - 8], [BOARD_W - 8, BOARD_H - 8]].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={3.2} fill="#d9c08a" opacity={0.85} />
      ))}
      {part === "shield" ? <ShieldArt /> : part === "hub" ? <g transform="translate(16 4) scale(.8)">{p.art?.(60, 6)}</g> : p.art?.(BOARD_W / 2, 7)}
    </g>
  );
}

function ShieldArt() {
  return (
    <g>
      {[0, 1].map((side) => (
        <g key={side}>
          {Array.from({ length: 8 }, (_, i) => (
            <g key={i}>
              <rect x={side ? 74 + 0 : 14} y={10 + i * 8} width={7} height={6} fill="#1a1b1f" />
              <rect x={side ? 82 : 22} y={10 + i * 8} width={7} height={6} fill="#e0352b" />
              <rect x={side ? 90 : 30} y={10 + i * 8} width={7} height={6} fill="#f3f3f1" />
            </g>
          ))}
        </g>
      ))}
      <text x={60} y={50} fill="#fff" fontSize={10} fontWeight={700} textAnchor="middle">V5</text>
    </g>
  );
}
