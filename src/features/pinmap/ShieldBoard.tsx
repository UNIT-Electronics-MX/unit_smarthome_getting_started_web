import { useEffect, useRef, useState } from "react";
import { img, SHIELD_ROWS, type ModuleInfo, type ShieldTerminal } from "@/content/kit";
import { DiagramScaleControls, DiagramViewport, type DiagramScale } from "@/ui/DiagramViewport";
import { ExpandableImage } from "@/ui/ExpandableImage";
import { ManualDialog } from "@/ui/ManualDialog";
import buttons from "@/ui/ManualButton.module.css";
import { wireColors } from "./WiringDiagram";
import s from "./ShieldBoard.module.css";

/**
 * Sensor Shield V5 montada sobre la DualMCU ONE, vista superior con la misma orientación que la foto del kit:
 * digitales en el borde izquierdo (D0 arriba), analógicos y POWER a la derecha, USB C y jack de la DualMCU abajo.
 * Unidades: ~12.4 por mm (paso de 2.54 mm ≈ 31.5).
 * Con `module` resalta sus filas G/V/S y etiqueta cada señal con su GPIO del RP2040.
 */

const P = 31.5;
const COL_X: Record<ShieldTerminal, number> = { G: 215, V: 249, S: 283 };
const A_COL_X: Record<ShieldTerminal, number> = { G: 466, V: 500, S: 534 };
const TERMINALS: ShieldTerminal[] = ["G", "V", "S"];

// Bloques G/V/S digitales: cuatro filas cada uno, de arriba abajo.
const BLOCKS: { y: number; pins: string[] }[] = [
  { y: 122, pins: ["D0", "D1", "D2", "D3"] },
  { y: 284, pins: ["D4", "D5", "D6", "D7"] },
  { y: 446, pins: ["D8", "D9", "D10", "D11"] },
  { y: 606, pins: ["D12", "D13", "A7", "A6"] },
];
const ANALOG_TOP = 192; // A5 arriba, A0 abajo
const ROW_Y = new Map<string, number>();
for (const b of BLOCKS) b.pins.forEach((pin, i) => ROW_Y.set(pin, b.y + i * P));
for (let i = 0; i < 6; i++) ROW_Y.set(`A${i}`, ANALOG_TOP + (5 - i) * P);

// Conectores hembra de los bordes (los pines de la DualMCU entran aquí).
const EDGE_DIGITAL = [
  ...["0 RX", "1 TX", "2", "3~", "4", "5~", "6~", "7"].map((t, i) => ({ t, y: 100 + i * P })),
  ...["8", "9~", "10~", "11~", "12", "13", "GND", "AREF"].map((t, i) => ({ t, y: 372 + i * P })),
];
const EDGE_ANALOG = ["A5", "A4", "A3", "A2", "A1", "A0"].map((t, i) => ({ t, y: 92 + i * P }));
const EDGE_POWER = ["Vin", "GND", "GND", "5V", "3V3", "RESET", "EX/A7", "EX/A6"].map((t, i) => ({ t, y: 318 + i * P }));

const SHIELD = { x: 45, y: 35, w: 715, h: 730 };
const DUAL = { x: 52, y: 37, w: 700, h: 850 };
const QWIIC = { x: 150, y: 6, w: 58, h: 34 };

const FONT = 15;
const textLen = (text: string) => text.length * FONT * 0.6 + 22;

const HUB_ROUTE: Partial<Record<ModuleInfo["dest"], string>> = {
  hub: "Qwiic RP2040 → Hub I2C",
  pca: "Qwiic → Hub → PCA9685",
  hbridge: "Qwiic → Hub → PCA9685",
};

interface Props {
  module?: ModuleInfo;
  /** Filas ocupadas por algún módulo del kit (se tiñen en el mapa general). */
  usedRows?: string[];
  /** Hace clicables las filas; recibe la fila (p. ej. "D10"). */
  onPickRow?: (row: string) => void;
  fit?: boolean;
}

function Header({ x, y, n, horizontal = false }: { x: number; y: number; n: number; horizontal?: boolean }) {
  const w = horizontal ? n * P + 6 : 34;
  const h = horizontal ? 34 : n * P + 6;
  return (
    <g>
      <rect className={s.female} x={x} y={y} width={w} height={h} rx={3} />
      {Array.from({ length: n }, (_, i) => (
        <rect key={i} className={s.socket} x={horizontal ? x + 9 + i * P : x + 10} y={horizontal ? y + 10 : y + 9 + i * P} width={14} height={14} />
      ))}
    </g>
  );
}

function Male({ x, y, kind }: { x: number; y: number; kind: "G" | "V" | "S" | "Y" }) {
  return (
    <g>
      <rect className={s[`male${kind}`]} x={x - 14} y={y - 14} width={28} height={28} rx={2} />
      <rect className={s.pinTip} x={x - 3.5} y={y - 3.5} width={7} height={7} />
    </g>
  );
}

export function ShieldBoard({ module, usedRows = [], onPickRow, fit = false }: Props) {
  const [scale, setScale] = useState<DiagramScale>(100);
  const wires = module?.wires ?? [];
  const colors = wireColors(wires);
  const shieldWires = wires.flatMap((wire, i) => (wire.shield ? [{ ...wire.shield, from: wire.from, gpio: wire.gpio, color: colors[i]!.color }] : []));
  const moduleRows = new Set(shieldWires.map((wire) => wire.row));
  const power3V3 = module?.id === "rfid";
  const route = module ? HUB_ROUTE[module.dest] : undefined;

  // Una etiqueta por fila: la señal (S) con su GPIO. Digitales hacia la izquierda, analógicos a la derecha.
  const callouts = [...moduleRows].map((row) => {
    const onRow = shieldWires.filter((wire) => wire.row === row);
    const signal = onRow.find((wire) => wire.terminal === "S");
    const text = signal ? `${signal.from}${signal.gpio !== undefined ? ` · GPIO ${signal.gpio}` : ""}` : onRow.map((w) => w.from).join(" / ");
    const side = row.startsWith("A") ? "right" as const : "left" as const;
    return { row, side, y: ROW_Y.get(row)!, text, color: signal?.color ?? onRow[0]!.color, len: textLen(text) };
  });
  const leftLen = Math.max(0, ...callouts.filter((c) => c.side === "left").map((c) => c.len));
  const rightLen = Math.max(0, ...callouts.filter((c) => c.side === "right").map((c) => c.len));

  const vbLeft = leftLen ? -(leftLen + 24) : 20;
  const vbRight = rightLen ? 790 + rightLen + 10 : 780;
  const vbTop = route ? -46 : -4;
  const vbBottom = 908; // Los conectores USB C y de 12 V llegan hasta y=900.
  const width = vbRight - vbLeft;
  const height = vbBottom - vbTop;

  // En pantallas angostas la placa se desliza: centra la vista en los pines del módulo.
  const [qwiicOpen, setQwiicOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const focusX = callouts.length ? (callouts.some((c) => c.side === "left") ? 150 : 650) : route ? 180 : undefined;
  useEffect(() => {
    const el = scroller.current;
    if (!el || focusX === undefined || el.scrollWidth <= el.clientWidth) return;
    el.scrollLeft = ((focusX - vbLeft) / (vbRight - vbLeft)) * el.scrollWidth - el.clientWidth / 2;
  }, [focusX, vbLeft, vbRight]);

  const label = module
    ? `Sensor Shield sobre la DualMCU ONE con las conexiones de ${module.name}: ${shieldWires.map((w) => `${w.from} en ${w.row} ${w.terminal}`).join(", ") || route || "sin filas de la Shield"}${power3V3 ? ", alimentación en 3V3 de la DualMCU ONE" : ""}`
    : "Sensor Shield V5 sobre la DualMCU ONE";

  const row = (pin: string, cols: Record<ShieldTerminal, number>, labelX: number) => {
    const y = ROW_Y.get(pin)!;
    const info = SHIELD_ROWS.find((r) => r.pin === pin);
    const mine = moduleRows.has(pin);
    const used = usedRows.includes(pin);
    const pick = used ? onPickRow : undefined;
    return (
      <g key={pin} className={pick ? s.pickable : undefined}
        role={pick ? "button" : undefined} tabIndex={pick ? 0 : undefined} aria-label={pick ? `Revisar fila ${pin}` : undefined}
        onClick={pick ? () => pick(pin) : undefined}
        onKeyDown={pick ? (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            pick(pin);
          }
        } : undefined}>
        <rect className={`${s.rowBg} ${mine ? s.mine : used ? s.used : ""} ${info?.reserved ? s.reserved : ""}`}
          x={cols.G - 19} y={y - 16} width={labelX - cols.G + 74} height={32} rx={6} />
        {TERMINALS.map((t) => {
          const wire = shieldWires.find((w) => w.row === pin && w.terminal === t);
          return wire
            ? <circle key={t} cx={cols[t]} cy={y} r={12} fill={wire.color} className={s.hot} />
            : <Male key={t} x={cols[t]} y={y} kind={t} />;
        })}
        <text className={`${s.num} ${info?.reserved ? s.numReserved : ""}`} x={labelX} y={y + 5}>{pin.startsWith("D") ? pin.slice(1) : pin}</text>
        {info && <text className={s.gpio} x={labelX + 30} y={y + 5}>GP{info.gpio}</text>}
        {info?.reserved && <path className={s.cross} d={`M${cols.G - 9} ${y - 9}L${cols.S + 9} ${y + 9}M${cols.G - 9} ${y + 9}L${cols.S + 9} ${y - 9}`} />}
      </g>
    );
  };

  const drawing = (
        <svg className={s.svg} viewBox={`${vbLeft} ${vbTop} ${width} ${height}`} role={onPickRow ? "group" : "img"} aria-label={label}>
          {/* DualMCU ONE debajo: asoma por abajo con USB C, jack y botones; el Qwiic sale por arriba */}
          <rect className={s.dual} x={DUAL.x} y={DUAL.y} width={DUAL.w} height={DUAL.h} rx={14} />
          <rect className={s.usb} x={158} y={856} width={110} height={44} rx={14} />
          <rect className={s.jack} x={598} y={790} width={112} height={110} rx={6} />
          <circle className={s.jackHole} cx={654} cy={850} r={22} />
          <g className={s.buttons}>
            <rect x={300} y={820} width={30} height={30} rx={4} /><circle cx={315} cy={835} r={8} />
            <rect x={345} y={820} width={30} height={30} rx={4} /><circle cx={360} cy={835} r={8} />
          </g>
          <text className={s.dualSilk} x={315} y={872} textAnchor="middle">RP-RST</text>
          <text className={s.dualSilk} x={360} y={812} textAnchor="middle">BOOT</text>
          <text className={s.dualTitle} x={420} y={845}>DualMCU ONE</text>
          <text className={s.dualSilk} x={213} y={848} textAnchor="middle">USB C</text>
          <text className={s.dualSilk} x={654} y={782} textAnchor="middle">12 V</text>
          <g className={route ? s.qwiicOn : s.qwiic}>
            <rect x={QWIIC.x} y={QWIIC.y} width={QWIIC.w} height={QWIIC.h} rx={4} />
            {[0, 1, 2, 3].map((i) => <rect key={i} className={s.qwiicPin} x={QWIIC.x + 10 + i * 11} y={QWIIC.y + 6} width={5} height={7} />)}
          </g>

          {/* Sensor Shield V5 */}
          <rect className={s.shield} x={SHIELD.x} y={SHIELD.y} width={SHIELD.w} height={SHIELD.h} rx={20} />
          {[[290, 65], [655, 65], [95, 712]].map(([cx, cy]) => <circle key={`${cx}`} className={s.mount} cx={cx} cy={cy} r={19} />)}

          {/* Conectores de borde */}
          <Header x={68} y={84} n={8} />
          <Header x={68} y={356} n={8} />
          <Header x={703} y={76} n={6} />
          <Header x={703} y={302} n={8} />
          {EDGE_DIGITAL.map(({ t, y }) => <text key={t} className={s.edgeLabel} x={110} y={y + 5}>{t}</text>)}
          {EDGE_ANALOG.map(({ t, y }) => <text key={t} className={s.edgeLabel} x={694} y={y + 5} textAnchor="end">{t}</text>)}
          {EDGE_POWER.map(({ t, y }, i) => (
            <g key={i}>
              {power3V3 && t === "3V3" && <rect className={s.mine} x={649} y={y - 14} width={83} height={28} rx={5} />}
              <text className={s.edgeLabel} x={694} y={y + 5} textAnchor="end">{t}</text>
            </g>
          ))}
          <text className={s.silk} transform="translate(640 160) rotate(-90)" textAnchor="middle">ANALOG IN</text>
          <text className={s.silk} transform="translate(640 380) rotate(-90)" textAnchor="middle">POWER</text>
          <text className={s.silk} transform="translate(186 540) rotate(-90)" textAnchor="middle">DIGITAL (PWM~)</text>

          {/* Bluetooth y APC220 */}
          <Header x={365} y={40} n={6} horizontal />
          <text className={s.silk} x={460} y={95} textAnchor="middle">BLUETOOTH</text>
          <Header x={365} y={106} n={6} horizontal />
          <text className={s.silk} x={460} y={162} textAnchor="middle">APC220</text>

          {/* Bloques G/V/S digitales */}
          {BLOCKS.map((b) => (
            <g key={b.y}>
              {b.pins.map((pin) => (pin.startsWith("D")
                ? row(pin, COL_X, 305)
                : (
                  <g key={pin}>
                    {TERMINALS.map((t) => <Male key={t} x={COL_X[t]} y={ROW_Y.get(pin)!} kind={t} />)}
                    <text className={s.num} x={305} y={ROW_Y.get(pin)! + 5}>{pin}</text>
                  </g>
                )))}
              {TERMINALS.map((t) => <text key={t} className={s.letter} x={COL_X[t]} y={b.y + 3 * P + 36} textAnchor="middle">{t}</text>)}
            </g>
          ))}

          {/* Header amarillo SD, bloque analógico y URF / COM / IIC */}
          {Array.from({ length: 6 }, (_, i) => <Male key={i} x={412} y={ANALOG_TOP + i * P} kind="Y" />)}
          <text className={s.silk} x={412} y={ANALOG_TOP + 5 * P + 38} textAnchor="middle">SD</text>
          {[0, 1, 2, 3, 4, 5].map((i) => row(`A${i}`, A_COL_X, 556))}
          {TERMINALS.map((t) => <text key={t} className={s.letter} x={A_COL_X[t]} y={ANALOG_TOP + 5 * P + 38} textAnchor="middle">{t}</text>)}
          {[{ x: 412, t: "URF" }, { x: 470, t: "COM" }, { x: 530, t: "IIC" }].map(({ x, t }) => (
            <g key={t}>
              {[0, 1, 2, 3].map((i) => <Male key={i} x={x} y={418 + i * P} kind="Y" />)}
              <text className={s.silk} x={x} y={418 + 3 * P + 38} textAnchor="middle">{t}</text>
            </g>
          ))}

          {/* RESET, LED y bornera */}
          <rect className={s.resetBase} x={488} y={636} width={56} height={56} rx={6} />
          <circle className={s.resetCap} cx={516} cy={664} r={15} />
          <text className={s.silk} x={516} y={720} textAnchor="middle">RESET</text>
          <rect className={s.led} x={146} y={652} width={11} height={24} rx={2} />
          <rect className={s.led} x={170} y={652} width={11} height={24} rx={2} />
          <text className={s.silkSmall} x={164} y={644} textAnchor="middle">L  ON</text>
          <rect className={s.terminal} x={598} y={620} width={154} height={82} rx={4} />
          <circle className={s.screw} cx={636} cy={662} r={20} />
          <circle className={s.screw} cx={712} cy={662} r={20} />
          <text className={s.silk} x={636} y={612} textAnchor="middle">5V</text>
          <text className={s.silk} x={712} y={612} textAnchor="middle">GND</text>
          <text className={s.silkTitle} x={335} y={750}>Sensor Shield V5</text>

          {/* Etiquetas del módulo seleccionado */}
          {callouts.map((c) => {
            const left = c.side === "left";
            const fromX = left ? COL_X.G - 16 : A_COL_X.S + 16;
            const edge = left ? -14 : 790;
            const pillX = left ? edge - c.len : edge;
            return (
              <g key={c.row}>
                <path className={s.leader} d={`M${fromX} ${c.y}H${edge}`} stroke={c.color} />
                <rect className={s.pill} x={pillX} y={c.y - 13} width={c.len} height={26} rx={13} stroke={c.color} />
                <text className={s.pillText} x={pillX + c.len / 2} y={c.y + 5} textAnchor="middle">{c.text}</text>
              </g>
            );
          })}
          {route && (
            <g>
              <path className={s.leader} d={`M${QWIIC.x + QWIIC.w / 2} ${QWIIC.y}V-14H${QWIIC.x + QWIIC.w + 14}`} stroke="var(--w-sda)" />
              <text className={s.routeText} x={QWIIC.x + QWIIC.w + 20} y={-8}>{route}</text>
            </g>
          )}
        </svg>
  );

  return (
    <figure className={`${s.figure} ${fit ? s.fit : ""}`}>
      {fit ? (
        <>
          <div className={s.mapTools}>
            <button type="button" className={buttons.button} aria-haspopup="dialog" onClick={() => setQwiicOpen(true)}>Qwiic al Hub I²C</button>
            <DiagramScaleControls scale={scale} onScale={setScale} />
          </div>
          <DiagramViewport scale={scale} aspect={width / height} label="Explorar el mapa del Shield a esta escala">{drawing}</DiagramViewport>
        </>
      ) : (
        <div ref={scroller} className={s.scroller} tabIndex={0} aria-label="Desliza para ver toda la placa">{drawing}</div>
      )}
      <figcaption className={s.caption}>
        {!fit && <span className={s.swipe}>Desliza para ver toda la placa. </span>}
        La Shield encaja sobre la DualMCU ONE: USB C y jack quedan abajo. Junto a cada pin va el GPIO del RP2040.
        {route && " El Qwiic de la DualMCU queda bajo la Shield: conéctalo antes de montarla."}
      </figcaption>
      {qwiicOpen && <ManualDialog title="Qwiic del RP2040 al Hub I²C" onClose={() => setQwiicOpen(false)}>
        <div className={s.qwiicReference}>
          <p>Conecta el cable al RP2040 y a cualquier puerto del Hub I²C antes de montar el Shield.</p>
          <ExpandableImage src={img("armado/8-3.webp")} title="Cable Qwiic antes de colocar el Shield" />
          <ul className={s.qwiicPins} aria-label="Señales del puerto Qwiic">
            <li data-pin="gnd">GND</li>
            <li data-pin="vcc">VCC · 3.3 V</li>
            <li data-pin="sda">SDA</li>
            <li data-pin="scl">SCL</li>
          </ul>
          <p>Empareja los pines por su nombre. Los colores de las etiquetas pueden diferir de los del cable.</p>
          <ExpandableImage src={img("hub.png")} title="Diagrama del Hub I²C con la OLED, el AHT10 y el PCA9685" />
        </div>
      </ManualDialog>}
    </figure>
  );
}
