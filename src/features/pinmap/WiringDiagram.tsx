import { useSyncExternalStore, useState } from "react";
import { PCA9685_TOP } from "@/content/cad";
import { SHIELD_ROWS, SHIELD_TERMINALS, type ModuleInfo, type ShieldTerminal, type Wire } from "@/content/kit";
import { PARTS, partForTarget, targetTitle } from "./partArt";
import { partImage, partPhoto, type PartKey } from "@/content/partImages";
import { NeoChain } from "./NeoChain";
import s from "./WiringDiagram.module.css";

/**
 * Diagrama de cableado en SVG generado a partir de `module.wires`.
 * Izquierda: pines del módulo. Derecha: destino (filas S/V/G de la Shield, Hub, PCA9685…).
 * Los colores vienen de los tokens, así que funciona en tema claro y oscuro.
 */

type Role = "gnd" | "vcc" | "sda" | "scl" | "sig" | "bundle";

const PAD = 5;
const LINE = 14;
const GAP = 6;
const GROUP_GAP = 12;
const ART_LEFT = 84;   // alto del dibujo del módulo
const ART_RIGHT = 76;  // alto del dibujo de cada destino

// Dos tamaños: en pantallas angostas las columnas y el hueco se reducen para que el texto no quede diminuto.
const WIDE = { W: 480, COL: 172, wrap: 22, titleWrap: 20, bend: 80 };
const COMPACT = { W: 340, COL: 148, wrap: 17, titleWrap: 16, bend: 30 };
type Layout = typeof WIDE;

const NARROW = "(max-width: 560px)";
function subscribe(onChange: () => void) {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const useCompact = () => useSyncExternalStore(subscribe, () => window.matchMedia(NARROW).matches, () => false);

const TERM_LABEL: Record<ShieldTerminal, string> = { S: "S · señal", V: "V · alimentación", G: "G · tierra" };
const SIGNAL_COLORS = ["var(--w-sig1)", "var(--w-sig2)", "var(--w-sig3)", "var(--w-sig4)", "var(--w-sig5)"];
const ROLE_COLOR: Record<Exclude<Role, "sig">, string> = {
  gnd: "var(--w-gnd)", vcc: "var(--w-vcc)", sda: "var(--w-sda)", scl: "var(--w-scl)", bundle: "var(--muted)",
};

function wrap(text: string, max: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && (line + " " + word).length > max) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roleOf(text: string): Role | undefined {
  const t = text.toLowerCase();
  if (/\bsda\b/.test(t) && !t.includes("ss/cs")) return "sda";
  if (/\bscl\b/.test(t)) return "scl";
  if (/^(g|gnd|−|-)\b|^−$|gnd|tierra|café/.test(t)) return "gnd";
  if (/^(v|\+)\b|^\+$|vcc|3v3|3\.3v|\+5v|v\+|alimentación|rojo|pin central/.test(t)) return "vcc";
  return undefined;
}

function wireRole(wire: Wire, targetPin?: string): Role {
  if (wire.shield) return wire.shield.terminal === "G" ? "gnd" : wire.shield.terminal === "V" ? "vcc" : "sig";
  if (wire.from.includes("/")) return "bundle";
  return (targetPin ? roleOf(targetPin) : undefined) ?? roleOf(wire.from) ?? "sig";
}

export const isFree = (wire: Wire) => wire.to === "Sin conexión";

/** Color de cada cable, igual en el diagrama de cableado y en la placa. */
export function wireColors(wires: Wire[]) {
  let sig = 0;
  return wires.map((wire) => {
    if (isFree(wire)) return { role: undefined, color: "var(--line-strong)" };
    const cut = wire.to?.indexOf(" · ") ?? -1;
    const role = wireRole(wire, wire.to && cut >= 0 ? wire.to.slice(cut + 3) : undefined);
    return { role, color: role === "sig" ? SIGNAL_COLORS[sig++ % SIGNAL_COLORS.length]! : ROLE_COLOR[role] };
  });
}

interface Slot { key: string; y: number; h: number; lines: string[] }
interface Group { key: string; title: string[]; shield: boolean; part?: PartKey; art: number; y: number; h: number; heads: { text: string; y: number }[]; slots: Slot[]; anchor: number }

function slotHeight(lines: number, hint: boolean) {
  return Math.max(24, lines * LINE + (hint ? 12 : 0) + 10);
}

function buildRight(wires: Wire[], L: Layout) {
  const targets = new Map<number, string>();
  const groups: Group[] = [];
  let y = 0;

  const shieldWires = wires.filter((wire) => wire.shield);
  if (shieldWires.length > 0) {
    const g: Group = { key: "shield", title: ["Sensor Shield"], shield: true, part: "shield", art: ART_RIGHT, y, h: 0, heads: [], slots: [], anchor: 0 };
    let cy = y + g.art + 30;
    // Filas en el orden de los pines del módulo: menos cruces que el orden físico de la Shield.
    const rows = SHIELD_ROWS.map(({ pin }) => pin)
      .filter((pin) => shieldWires.some((wire) => wire.shield?.row === pin))
      .sort((a, b) => wires.findIndex((wire) => wire.shield?.row === a) - wires.findIndex((wire) => wire.shield?.row === b));
    for (const pin of rows) {
      g.heads.push({ text: `Fila ${pin}`, y: cy + 12 });
      cy += 20;
      for (const terminal of SHIELD_TERMINALS) {
        const key = `sh:${pin}:${terminal}`;
        if (!wires.some((wire) => wire.shield?.row === pin && wire.shield.terminal === terminal)) continue;
        g.slots.push({ key, y: cy, h: 22, lines: [TERM_LABEL[terminal]] });
        cy += 22 + 2;
      }
      cy += 6;
    }
    wires.forEach((wire, i) => { if (wire.shield) targets.set(i, `sh:${wire.shield.row}:${wire.shield.terminal}`); });
    g.h = cy - y + 4;
    groups.push(g);
    y += g.h + GROUP_GAP;
  }

  // Agrupa los destinos "Grupo · pin"; un texto sin "·" es un destino propio sin pines.
  const order: string[] = [];
  const byGroup = new Map<string, { pins: string[]; wires: { i: number; pin?: string }[] }>();
  wires.forEach((wire, i) => {
    if (!wire.to || isFree(wire)) return;
    const cut = wire.to.indexOf(" · ");
    const title = cut >= 0 ? wire.to.slice(0, cut) : wire.to;
    const pin = cut >= 0 ? wire.to.slice(cut + 3) : undefined;
    if (!byGroup.has(title)) { byGroup.set(title, { pins: [], wires: [] }); order.push(title); }
    const entry = byGroup.get(title)!;
    if (pin && !entry.pins.includes(pin)) entry.pins.push(pin);
    entry.wires.push({ i, pin });
  });

  for (const title of order) {
    const entry = byGroup.get(title)!;
    const titleLines = wrap(targetTitle(title), L.titleWrap);
    const part = partForTarget(title);
    const art = part && (partImage(part) || PARTS[part].art) ? ART_RIGHT : 0;
    const g: Group = { key: `g:${title}`, title: titleLines, shield: false, part, art, y, h: 0, heads: [], slots: [], anchor: 0 };
    let cy = y + art + titleLines.length * 16 + 12;
    for (const pin of entry.pins) {
      const lines = wrap(pin, L.wrap);
      const h = slotHeight(lines.length, false);
      g.slots.push({ key: `${g.key}:${pin}`, y: cy, h, lines });
      cy += h + 2;
    }
    g.h = Math.max(cy - y + 4, 34);
    g.anchor = y + g.h / 2;
    for (const { i, pin } of entry.wires) targets.set(i, pin ? `${g.key}:${pin}` : g.key);
    groups.push(g);
    y += g.h + GROUP_GAP;
  }

  return { groups, targets, height: Math.max(0, y - GROUP_GAP) };
}

export function WiringDiagram({ module }: { module: ModuleInfo }) {
  // El NeoPixel son tres placas encadenadas (DO → DI), no un módulo con tres salidas.
  if (module.id === "neo") return <NeoChain module={module} />;
  return <ModuleWiring module={module} />;
}

function ModuleWiring({ module }: { module: ModuleInfo }) {
  const [active, setActive] = useState<number | null>(null);
  const { wires } = module;
  const L = useCompact() ? COMPACT : WIDE;
  const { W, COL } = L;
  const RIGHT_X = W - COL;

  // Columna izquierda: el módulo con sus pines en el orden físico de la tabla.
  const title = wrap(module.name, L.titleWrap);
  let ly = ART_LEFT + title.length * 16 + 14;
  const left = wires.map((wire) => {
    const lines = wrap(wire.from, L.wrap);
    const hint = isFree(wire) ? "sin conexión" : wire.gpio !== undefined ? `GPIO ${wire.gpio}` : undefined;
    const h = slotHeight(lines.length, hint !== undefined);
    const slot = { y: ly, h, lines, hint };
    ly += h + GAP;
    return slot;
  });
  const leftH = ly + 4;

  const right = buildRight(wires, L);
  const H = Math.max(leftH, right.height);
  const lOff = (H - leftH) / 2;
  const rOff = (H - right.height) / 2;

  const rightY = new Map<string, number>();
  for (const g of right.groups) {
    rightY.set(g.key, g.anchor + rOff);
    for (const slot of g.slots) rightY.set(slot.key, slot.y + slot.h / 2 + rOff);
  }

  const colors = wireColors(wires);
  const lines = wires.map((_, i) => {
    const key = right.targets.get(i);
    const { role, color } = colors[i]!;
    const y1 = left[i]!.y + left[i]!.h / 2 + lOff;
    const y2 = key !== undefined ? rightY.get(key) : undefined;
    return { i, color, role, y1, y2, key };
  });

  const activeKey = active !== null ? lines[active]?.key : undefined;
  const dimWire = (i: number) => active !== null && active !== i;
  const hover = (i: number | null) => ({
    onPointerEnter: () => setActive(i),
    onPointerLeave: () => setActive(null),
    onClick: () => setActive((current) => (current === i ? null : i)),
  });

  const summary = wires.map((wire) =>
    `${wire.from} → ${wire.shield ? `Shield ${wire.shield.row} ${wire.shield.terminal}` : wire.to}`).join("; ");

  return (
    <figure className={s.figure}>
      <svg
        className={s.svg}
        viewBox={`-2 -2 ${W + 4} ${H + 4}`}
        role="img"
        aria-label={`Cableado de ${module.name}: ${summary}`}
        data-active={active !== null || undefined}
      >
        {/* Módulo */}
        <g transform={`translate(0 ${lOff})`}>
          <Board part={module.id} x={0} y={0} w={COL} h={leftH} art={ART_LEFT} />
          {title.map((text, n) => <text key={n} className={`${s.title} ${s.onPcb}`} x={12} y={ART_LEFT + 18 + n * 16}>{text}</text>)}
        </g>

        {/* Destinos */}
        {right.groups.map((g) => (
          <g key={g.key} transform={`translate(0 ${rOff})`}>
            {g.part
              ? <Board part={g.part} x={RIGHT_X} y={g.y} w={COL} h={g.h} art={g.art} />
              : <rect className={s.box} x={RIGHT_X} y={g.y} width={COL} height={g.h} rx={10} />}
            {g.title.map((text, n) => (
              <text key={n} className={`${s.title} ${g.part ? s.onPcb : ""}`} x={RIGHT_X + 14} y={g.y + g.art + 20 + n * 16}>{text}</text>
            ))}
            {g.heads.map((head) => <text key={head.text} className={s.head} x={RIGHT_X + 14} y={head.y}>{head.text}</text>)}
            {g.slots.map((slot) => (
              <g key={slot.key} className={activeKey && activeKey !== slot.key ? s.faded : undefined}>
                {slot.lines.map((text, n) => (
                  <text key={n} className={`${s.pin} ${g.part ? s.onPcb : ""}`} x={RIGHT_X + 14}
                    y={slot.y + slot.h / 2 + 4 + (n - (slot.lines.length - 1) / 2) * LINE}>{text}</text>
                ))}
              </g>
            ))}
          </g>
        ))}

        {/* Cables */}
        {lines.map(({ i, color, role, y1, y2 }) => {
          if (y2 === undefined) return null;
          const d = `M${COL} ${y1} C${COL + L.bend} ${y1}, ${RIGHT_X - L.bend} ${y2}, ${RIGHT_X} ${y2}`;
          return (
            <g key={i} className={`${s.wire} ${dimWire(i) ? s.faded : ""}`} {...hover(i)}>
              <path className={s.hit} d={d} />
              <path className={s.halo} d={d} />
              <path d={d} stroke={color} strokeWidth={role === "bundle" ? 6 : 3.5} strokeDasharray={role === "bundle" ? "1 7" : undefined} />
              <circle cx={RIGHT_X} cy={y2} r={PAD} fill={color} className={s.pad} />
            </g>
          );
        })}

        {/* Pines del módulo (encima de los cables para que el área de toque sea el texto) */}
        {left.map((slot, i) => {
          const wire = lines[i]!;
          const cy = slot.y + slot.h / 2 + lOff;
          const textTop = cy - ((slot.lines.length - 1) * LINE + (slot.hint ? 12 : 0)) / 2 + 4;
          return (
            <g key={i} className={`${s.slot} ${dimWire(i) ? s.faded : ""}`} {...hover(i)}>
              <rect className={s.slotHit} x={4} y={slot.y + lOff} width={COL - 4} height={slot.h} rx={6} />
              {slot.lines.map((text, n) => (
                <text key={n} className={`${s.pin} ${s.onPcb}`} x={COL - 14} y={textTop + n * LINE} textAnchor="end">{text}</text>
              ))}
              {slot.hint && <text className={`${s.hint} ${s.hintPcb}`} x={COL - 14} y={textTop + slot.lines.length * LINE} textAnchor="end">{slot.hint}</text>}
              <circle cx={COL} cy={cy} r={PAD} fill={wire.y2 === undefined ? "var(--surface)" : wire.color}
                stroke={wire.y2 === undefined ? "var(--line-strong)" : undefined} className={s.pad} />
            </g>
          );
        })}
      </svg>
      <figcaption className={s.legend}>
        <span><i style={{ background: "var(--w-gnd)" }} />Tierra</span>
        <span><i style={{ background: "var(--w-vcc)" }} />Alimentación</span>
        {lines.some((l) => l.role === "sig") && <span><i style={{ background: "var(--w-sig1)" }} />Señal</span>}
        {lines.some((l) => l.role === "sda") && <span><i style={{ background: "var(--w-sda)" }} />SDA</span>}
        {lines.some((l) => l.role === "scl") && <span><i style={{ background: "var(--w-scl)" }} />SCL</span>}
        <span className={s.tip}>Toca un cable o pin para resaltarlo</span>
      </figcaption>
    </figure>
  );
}

/** Identificación visual de la pieza y lista de terminales del diagrama. */
function Board({ part, x, y, w, h, art }: { part: PartKey; x: number; y: number; w: number; h: number; art: number }) {
  const { pcb, art: draw } = PARTS[part];
  const photo = part === "rfid" ? partPhoto(part) : undefined;
  const picture = photo ? { src: photo, kind: "photo" } : partImage(part);
  const k = Math.min(1, w / 172);
  const cx = x + w / 2;
  return (
    <g>
      <rect className={s.box} x={x} y={y} width={w} height={h} rx={10} />
      {art > 0 && <>
        <rect className={s.artFrame} data-kind={picture?.kind} x={x + 6} y={y + 6} width={w - 12} height={art - 6} rx={6} />
        {photo ? (
          <svg x={x + 15} y={y + 9} width={w - 30} height={art - 12} viewBox="125 313 397 265">
            <image href={photo} width={640} height={640} />
          </svg>
        ) : picture
          ? <image href={part === "pca" ? PCA9685_TOP : picture.src} x={x + 15} y={y + 9} width={w - 30} height={art - 12} preserveAspectRatio="xMidYMid meet" />
          : draw && <g transform={`translate(${cx} ${y + 4}) scale(${k}) translate(${-cx} ${-(y + 4)})`}>{draw(cx, y + 4)}</g>}
      </>}
      <rect x={x + 6} y={y + (art || 5)} width={3} height={art ? 17 : 19} rx={1.5} fill={pcb} />
    </g>
  );
}
