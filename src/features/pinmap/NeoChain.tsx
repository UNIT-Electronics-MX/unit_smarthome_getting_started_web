import { useId } from "react";
import type { ModuleInfo } from "@/content/kit";
import { partImage } from "@/content/partImages";
import { PARTS } from "./partArt";
import s from "./NeoChain.module.css";

/**
 * Cadena de tres NeoPixel WS2812: cada placa tiene 5V · DI · GND de un lado y 5V · DO · GND del otro.
 * La Shield (fila A4) alimenta al LED 1; la señal pasa DO → DI de una placa a la siguiente.
 */

const BOARD_W = 124;
const GAP = 64;
const SHIELD_W = 112;
const TOP = 34;
const ROWS = { vcc: 128, data: 160, gnd: 192 } as const;
const H = 232;
const LEDS = [1, 2, 3];

const COLOR = { vcc: "var(--w-vcc)", data: "var(--w-sig1)", gnd: "var(--w-gnd)" };
const ROW_ORDER = ["vcc", "data", "gnd"] as const;

export function NeoChain({ module }: { module: ModuleInfo }) {
  const arrow = useId();
  const gpio = module.wires.find((wire) => wire.shield?.terminal === "S")?.gpio;
  const boardX = (i: number) => SHIELD_W + GAP + i * (BOARD_W + GAP);
  const W = boardX(LEDS.length - 1) + BOARD_W + 46;
  const neo = PARTS.neo;
  const photo = partImage("neo");

  const pin = (x: number, y: number, color: string, hollow = false) => (
    <circle cx={x} cy={y} r={5.5} fill={hollow ? "var(--surface)" : color} stroke={hollow ? "var(--line-strong)" : "var(--surface)"} strokeWidth={1.5} />
  );

  // Cables: Shield → LED 1 y luego cada salida al siguiente.
  const segments = [{ x1: SHIELD_W, x2: boardX(0) }, ...LEDS.slice(1).map((_, i) => ({ x1: boardX(i) + BOARD_W, x2: boardX(i + 1) }))];

  return (
    <figure className={s.figure}>
      <div className={s.scroller} tabIndex={0} aria-label="Desliza para ver la cadena completa">
        <svg className={s.svg} viewBox={`-4 0 ${W + 8} ${H}`} role="img"
          aria-label={`Cadena NeoPixel: Shield A4 S a DI del LED 1, DO del LED 1 a DI del LED 2, DO del LED 2 a DI del LED 3. 5V y GND llegan a los tres desde la fila A4.`}>
          <defs>
            <marker id={arrow} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M0 0L10 5L0 10Z" fill="var(--w-sig1)" />
            </marker>
          </defs>

          {/* Shield, fila A4 */}
          <rect x={0} y={TOP} width={SHIELD_W} height={H - TOP - 10} rx={10} fill={PARTS.shield.pcb} stroke={PARTS.shield.edge} strokeWidth={2} />
          <text className={s.title} x={12} y={TOP + 24}>Sensor Shield</text>
          <text className={s.head} x={12} y={TOP + 46}>Fila A4</text>
          {gpio !== undefined && <text className={s.hint} x={12} y={TOP + 62}>GPIO {gpio}</text>}
          {ROW_ORDER.map((row) => (
            <text key={row} className={s.pinText} x={SHIELD_W - 14} y={ROWS[row] + 4} textAnchor="end">
              {row === "vcc" ? "V · 5V" : row === "data" ? "S · señal" : "G · tierra"}
            </text>
          ))}

          {/* Cables entre placas */}
          {segments.map(({ x1, x2 }, i) => (
            <g key={i}>
              {ROW_ORDER.map((row) => {
                const d = `M${x1} ${ROWS[row]}H${x2}`;
                return (
                  <g key={row}>
                    <path d={d} className={s.halo} />
                    <path d={d} className={s.wire} stroke={COLOR[row]} />
                  </g>
                );
              })}
              <path d={`M${x1 + 12} ${ROWS.data}H${(x1 + x2) / 2 + 4}`} className={s.wire} stroke="var(--w-sig1)" markerEnd={`url(#${arrow})`} />
              <text className={s.step} x={(x1 + x2) / 2} y={ROWS.data - 12} textAnchor="middle">{i === 0 ? "entra" : "pasa"}</text>
            </g>
          ))}

          {/* Placas NeoPixel */}
          {LEDS.map((n, i) => {
            const x = boardX(i);
            const cx = x + BOARD_W / 2;
            return (
              <g key={n}>
                <rect x={x} y={TOP} width={BOARD_W} height={H - TOP - 10} rx={10} fill={neo.pcb} stroke={neo.edge} strokeWidth={2} />
                {photo && <>
                  <rect x={x + 6} y={TOP + 6} width={BOARD_W - 12} height={54} rx={5} fill="#fff" />
                  <image href={photo.src} x={x + 10} y={TOP + 8} width={BOARD_W - 20} height={50} preserveAspectRatio="xMidYMid meet" />
                </>}
                <text className={s.ledTitle} x={cx} y={TOP + 76} textAnchor="middle">LED {n}</text>
                {ROW_ORDER.map((row) => (
                  <g key={row}>
                    <text className={s.pinText} x={x + 12} y={ROWS[row] + 4}>{row === "vcc" ? "5V" : row === "data" ? "DI" : "GND"}</text>
                    <text className={s.pinText} x={x + BOARD_W - 12} y={ROWS[row] + 4} textAnchor="end">{row === "vcc" ? "5V" : row === "data" ? "DO" : "GND"}</text>
                  </g>
                ))}
              </g>
            );
          })}

          {/* Pines encima de los cables */}
          {ROW_ORDER.map((row) => (
            <g key={row}>{pin(SHIELD_W, ROWS[row], COLOR[row])}</g>
          ))}
          {LEDS.map((n, i) => (
            <g key={n}>
              {ROW_ORDER.map((row) => (
                <g key={row}>
                  {pin(boardX(i), ROWS[row], COLOR[row])}
                  {pin(boardX(i) + BOARD_W, ROWS[row], COLOR[row], n === LEDS.length)}
                </g>
              ))}
            </g>
          ))}
          <text className={s.free} x={boardX(LEDS.length - 1) + BOARD_W + 10} y={ROWS.data + 4}>libre</text>

          <text className={s.caption} x={SHIELD_W + GAP / 2} y={18}>La señal recorre la cadena en un solo sentido: DO de un LED va al DI del siguiente.</text>
        </svg>
      </div>
      <figcaption className={s.legend}>
        <span><i style={{ background: "var(--w-vcc)" }} />5V</span>
        <span><i style={{ background: "var(--w-sig1)" }} />Datos (DI → DO)</span>
        <span><i style={{ background: "var(--w-gnd)" }} />GND</span>
        <span className={s.tip}>Si un LED no enciende y los siguientes tampoco, revisa que la señal entre por DI.</span>
      </figcaption>
    </figure>
  );
}
