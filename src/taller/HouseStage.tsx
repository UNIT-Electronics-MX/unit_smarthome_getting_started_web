import { useId, useMemo, type KeyboardEvent, type ReactNode } from "react";
import { DiagramViewport, type DiagramScale } from "@/ui/DiagramViewport";
import { Board } from "./Board";
import { PIECES, type Decal, type Pick, type Piece } from "./house";
import { facePoints, faceLight, faceFrame, faceMatrix, moved, paintOrder, project, shade, type Box, type FaceId, type Vec, type View } from "./iso";
import { partIdOf, type PartId } from "./steps";
import s from "./HouseStage.module.css";

const FACES: FaceId[] = ["+x", "-x", "+y", "-y", "+z"];

/** Incluye el contorno de las piezas y los módulos que sobresalen de sus caras. */
function frameOf(placed: readonly { box: Box; piece: Piece }[], view: View) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const include = (point: Vec) => {
    const [x, y] = project(point, view);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  for (const { box, piece } of placed) {
    for (const x of [box.x0, box.x1]) {
      for (const y of [box.y0, box.y1]) {
        include([x, y, box.z0]);
        include([x, y, box.z1]);
      }
    }
    for (const { face, x, y, w, h } of piece.decals ?? []) {
      if (faceLight(face, view) === undefined) continue;
      const { o, u, v } = faceFrame(box, face);
      for (const dx of [x, x + w]) {
        for (const dy of [y, y + h]) {
          include([o[0] + u[0] * dx + v[0] * dy, o[1] + u[1] * dx + v[1] * dy, o[2] + u[2] * dx + v[2] * dy]);
        }
      }
    }
  }
  const pad = 1.5;
  const width = maxX - minX + 2 * pad;
  const height = maxY - minY + 2 * pad;
  return { viewBox: `${minX - pad} ${minY - pad} ${width} ${height}`, aspect: width / height };
}

interface Props {
  /** Números de los conjuntos montados, en el orden de la guía. */
  assembled: readonly number[];
  view: View;
  scale?: DiagramScale;
  /** Casa encendida: LEDs, pantalla y ventilador. */
  lit?: boolean;
  /** Resalta las piezas del paso actual. */
  highlight?: boolean;
  focus?: PartId;
  onPick?: (pick: Pick) => void;
  onHover?: (label: string | undefined) => void;
  label: string;
}

export function HouseStage({ assembled, view, scale, lit = false, highlight = true, focus, onPick, onHover, label }: Props) {
  const shadowId = useId();
  const glowId = useId();
  const placed = useMemo(() => {
    return PIECES.filter((p) => assembled.includes(p.step)).map((p) => {
      const dz = p.float && !assembled.includes(p.float.until) ? p.float.dz : 0;
      return { piece: p, box: moved(p.box, dz), floating: dz > 0 };
    });
  }, [assembled]);
  const pieces = useMemo(() => paintOrder(placed, view), [placed, view]);
  const { viewBox, aspect } = useMemo(() => frameOf(placed, view), [placed, view]);
  const last = assembled.at(-1);
  const showContrast = focus !== undefined || highlight;

  const [sx, sy] = project([10, 8, -0.7], view);

  const drawing = (
    <svg className={s.svg} viewBox={viewBox} role={onPick ? "group" : "img"} aria-label={label} data-lit={lit || undefined}>
      <defs>
        <radialGradient id={shadowId}>
          <stop offset="0" stopColor="#13203a" stopOpacity=".22" />
          <stop offset="1" stopColor="#13203a" stopOpacity="0" />
        </radialGradient>
        <filter id={glowId} x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation=".5" /></filter>
      </defs>
      {assembled.includes(2) && <ellipse cx={sx} cy={sy + 1.4} rx={19} ry={6} fill={`url(#${shadowId})`} />}
      {pieces.map(({ piece, box, floating }) => {
        const pick = piece.pick;
        const selected = focus ? !!pick && partIdOf(pick) === focus : highlight && piece.step === last;
        const interactive = pick && onPick ? {
          role: "button", tabIndex: 0, "aria-label": `${piece.label}: ver detalles`,
          onClick: () => onPick(pick),
          onKeyDown: (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(pick); } },
          onPointerEnter: () => onHover?.(piece.label), onPointerLeave: () => onHover?.(undefined),
        } : {};
        return (
          <g key={`${piece.id}-${view}`} className={`${s.piece} ${floating ? s.floating : ""} ${pick ? s.pickable : ""}`} {...interactive}>
            {FACES.map((face) => {
              const light = faceLight(face, view);
              if (light === undefined) return null;
              return (
                <g key={face}>
                  <polygon points={facePoints(box, face, view)} fill={shade(piece.color, light)} stroke={shade(piece.color, 0.5)} className={s.face} data-highlighted={selected || undefined} data-context={(showContrast && !selected) || undefined} />
                  {piece.decals?.filter((d) => d.face === face).map((d, i) => (
                    <g key={i} transform={faceMatrix(box, face, view)} data-context={(showContrast && !(focus && d.pick ? partIdOf(d.pick) === focus : selected)) || undefined}>
                      <DecalArt decal={d} piece={piece} lit={lit} glowId={glowId} onPick={onPick} onHover={onHover} />
                    </g>
                  ))}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );

  if (scale === undefined) return drawing;
  return <DiagramViewport scale={scale} aspect={aspect} label="Explorar el montaje a esta escala">{drawing}</DiagramViewport>;
}

const NAMES: Partial<Record<Pick, string>> = {
  servo: "Servo SG90", neo: "NeoPixel", oled: "Pantalla OLED", buzzer: "Buzzer", rfid: "Lector RFID", enc: "Encoder",
  flame: "Sensor de flama", touch: "Botón táctil", rain: "Sensor de lluvia",
  ldr: "Fotoresistor", dualmcu: "DualMCU ONE", shield: "Sensor Shield", hub: "Hub I2C", pca: "PCA9685", aht: "AHT10", motor: "Ventilador",
};

function DecalArt({ decal, piece, lit, glowId, onPick, onHover }: {
  decal: Decal; piece: Piece; lit: boolean; glowId: string; onPick?: (p: Pick) => void; onHover?: (label: string | undefined) => void;
}) {
  const { x, y, w, h } = decal;
  let art: ReactNode;
  switch (decal.kind) {
    case "board":
      art = (
        <>
          <Board part={decal.part} x={x} y={y} w={w} h={h} />
          {lit && decal.part === "neo" && <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.55} className={s.led} filter={`url(#${glowId})`} />}
          {lit && decal.part === "oled" && <rect x={x + w * 0.12} y={y + h * 0.12} width={w * 0.76} height={h * 0.74} className={s.screen} />}
        </>
      );
      break;
    case "letter":
      art = <text x={x + w / 2} y={y + h} fontSize={h * 1.15} textAnchor="middle" className={s.letter}>{decal.text}</text>;
      break;
    case "window": {
      const cw = w / decal.cols, rh = h / decal.rows;
      art = (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={decal.arch ? 0.3 : 0.1} className={s.glass} data-lit={lit || undefined} />
          {Array.from({ length: decal.cols - 1 }, (_, i) => <rect key={`c${i}`} x={x + cw * (i + 1) - 0.12} y={y} width={0.24} height={h} fill={shade(piece.color, 0.85)} />)}
          {Array.from({ length: decal.rows - 1 }, (_, i) => <rect key={`r${i}`} x={x} y={y + rh * (i + 1) - 0.12} width={w} height={0.24} fill={shade(piece.color, 0.85)} />)}
          {decal.arch && Array.from({ length: decal.cols }, (_, i) => (
            <path key={`a${i}`} d={`M${x + cw * i} ${y + 0.9}a${cw / 2} 0.9 0 0 1 ${cw} 0V${y}H${x + cw * i}Z`} fill={shade(piece.color, 0.9)} />
          ))}
        </g>
      );
      break;
    }
    case "door":
      art = (
        <g className={s.doorArt}>
          <rect x={x + 0.4} y={y + 0.4} width={w - 0.8} height={h - 0.8} rx={0.2} />
          {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${x + 0.9} ${y + 1.2 + i * 1.2}h${w - 1.8}`} />)}
          <circle cx={x + w - 0.9} cy={y + h * 0.55} r={0.22} className={s.knob} />
        </g>
      );
      break;
    case "fan": {
      const cx = x + w / 2, cy = y + h / 2;
      art = (
        <g>
          <g>
            {lit && <animateTransform attributeName="transform" type="rotate" from={`0 ${cx} ${cy}`} to={`360 ${cx} ${cy}`} dur=".4s" repeatCount="indefinite" />}
            {[0, 120, 240].map((a) => (
              <ellipse key={a} cx={cx} cy={cy - h * 0.24} rx={w * 0.13} ry={h * 0.25} transform={`rotate(${a} ${cx} ${cy})`} className={s.blade} />
            ))}
          </g>
          <circle cx={cx} cy={cy} r={w * 0.08} className={s.hubCap} />
        </g>
      );
      break;
    }
    case "qwiic": {
      const route = `M${x} ${y}C${x + w * 0.4} ${y},${x + w * 0.6} ${y + h},${x + w} ${y + h}`;
      art = <g className={s.qwiic}><path d={route} /><path d={route} /></g>;
      break;
    }
    case "slots": {
      const tabs = [[0.18, 0], [0.5, 0], [0.82, 0], [0.18, 1], [0.5, 1], [0.82, 1]] as const;
      art = <g className={s.slot}>{tabs.map(([fx, fy]) => <rect key={`${fx}${fy}`} x={x + w * fx - 0.5} y={y + h * fy - 0.15} width={1} height={0.3} />)}</g>;
      break;
    }
  }
  const pick = decal.pick;
  if (!pick || !onPick) return <g pointerEvents="none">{art}</g>;
  const name = NAMES[pick] ?? piece.label;
  return (
    <g className={s.decalPick} role="button" tabIndex={0} aria-label={`${name}: ver detalles`}
      onClick={(e) => { e.stopPropagation(); onPick(pick); }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); onPick(pick); } }}
      onPointerEnter={(e) => { e.stopPropagation(); onHover?.(name); }}
      onPointerLeave={() => onHover?.(piece.pick ? piece.label : undefined)}>
      {art}
      <rect x={x - 0.15} y={y - 0.15} width={w + 0.3} height={h + 0.3} rx={0.3} className={s.pickRing} />
    </g>
  );
}
