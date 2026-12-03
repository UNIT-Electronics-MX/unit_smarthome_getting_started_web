import { partPhoto } from "@/content/partImages";
import type { ModuleId, ModuleInfo } from "@/content/kit";
import { wireColors } from "@/features/pinmap/WiringDiagram";
import s from "./ConnectionStage.module.css";

type PhotoLayout = {
  crop: readonly [number, number, number, number];
  pins: readonly (readonly [name: string, x: number, y: number])[];
  labelsOnRight?: boolean;
};

// Coordenadas de los terminales sobre las fotos originales de 640 × 640.
const LAYOUTS: Partial<Record<ModuleId, PhotoLayout>> = {
  rfid: {
    crop: [125, 314, 404, 263],
    pins: [
      ["SDA (SS/CS)", 145, 384], ["SCK", 145, 400], ["MOSI", 145, 417], ["MISO", 145, 433],
      ["IRQ", 145, 449], ["GND", 145, 465], ["RST", 145, 482], ["3.3V", 145, 498],
    ],
  },
  enc: {
    crop: [29, 90, 578, 458],
    pins: [["GND", 125, 175], ["+", 107, 205], ["SW", 87, 233], ["DT", 68, 262], ["CLK", 50, 291]],
  },
  buzzer: {
    crop: [17, 89, 605, 426],
    pins: [["S", 29, 323], ["Pin central", 50, 368], ["−", 76, 407]],
  },
  ldr: {
    crop: [55, 155, 565, 372],
    pins: [["−", 602, 360], ["+", 575, 398], ["S", 545, 437]],
    labelsOnRight: true,
  },
  rain: {
    crop: [105, 65, 502, 481],
    pins: [["AO", 558, 312], ["DO", 570, 323], ["GND", 583, 333], ["VCC", 593, 346]],
    labelsOnRight: true,
  },
  flame: {
    crop: [76, 122, 489, 365],
    pins: [["DO", 489, 142], ["+", 509, 158], ["G", 532, 174], ["AO", 553, 191]],
    labelsOnRight: true,
  },
};

export function hasPhysicalPinout(moduleId: ModuleId) {
  return Boolean(LAYOUTS[moduleId]);
}

export function PhysicalPinout({ module }: { module: ModuleInfo }) {
  const layout = LAYOUTS[module.id];
  const photo = partPhoto(module.id);
  if (!layout || !photo) return null;

  const [cropX, cropY, cropWidth, cropHeight] = layout.crop;
  const photoWidth = 404;
  const scale = photoWidth / cropWidth;
  const photoHeight = cropHeight * scale;
  const photoX = layout.labelsOnRight ? 8 : 264;
  const height = Math.max(photoHeight + 20, layout.pins.length * 32 + 24);
  const photoY = (height - photoHeight) / 2;
  const colors = wireColors(module.wires);
  const pins = layout.pins.flatMap(([name, x, y]) => {
    const index = module.wires.findIndex((wire) => wire.from === name);
    const wire = module.wires[index];
    if (!wire) return [];
    return [{
      name: name.replace(" (SS/CS)", " (SS)").replace("Pin central", "Central").replace(/ \([+−]\)$/, ""),
      destination: wire.shield ? `${wire.shield.row}–${wire.shield.terminal}` : name === "3.3V" ? "3V3 · DualMCU" : "Libre",
      color: colors[index]!.color,
      x: photoX + (x - cropX) * scale,
      y: photoY + (y - cropY) * scale,
    }];
  });
  const nameX = layout.labelsOnRight ? 463 : 8;
  const destinationX = layout.labelsOnRight ? 535 : 115;
  const direction = layout.labelsOnRight ? -1 : 1;
  const lineX = layout.labelsOnRight ? 450 : module.id === "rfid" ? 256 : 173;
  const bendX = layout.labelsOnRight ? 418 : 268;

  return (
    <figure className={s.physicalPinout}>
      <svg viewBox={`0 0 676 ${height}`} role="img" aria-label={`Terminales de ${module.name}. ${pins.map(({ name, destination }) => `${name}: ${destination}`).join("; ")}.`}>
        <svg x={photoX} y={photoY} width={photoWidth} height={photoHeight} viewBox={layout.crop.join(" ")}>
          <image href={photo} width={640} height={640} />
          {module.id === "rain" && (
            <g fill="none" stroke="#007a74" strokeWidth="4">
              <ellipse cx="499" cy="148" rx="31" ry="14" transform="rotate(-31 499 148)" />
              <ellipse cx="343" cy="480" rx="31" ry="14" transform="rotate(-31 343 480)" />
            </g>
          )}
        </svg>
        {pins.map(({ name, destination, color, x, y }, index) => {
          const labelY = height / 2 + (index - (pins.length - 1) / 2) * 32;
          const labelLead = lineX + direction * 12;
          return (
            <g key={name}>
              <text x={nameX} y={labelY + 6} className={s.pinName}>{name}</text>
              <text x={destinationX} y={labelY + 6} className={s.pinDestination}>{destination}</text>
              <path d={`M${lineX} ${labelY} H${labelLead} L${bendX} ${y} H${x}`} stroke={color} strokeWidth="2.5" fill="none" />
              <circle cx={x} cy={y} r="4.5" fill={color} stroke="#fff" strokeWidth="1.5" />
            </g>
          );
        })}
      </svg>
      <figcaption>
        S = señal · V = alimentación · G = tierra.
        {module.id === "rain" && <p>Une los dos conectores marcados en verde con el cable de dos hilos. Ese cable conecta la placa detectora al comparador.</p>}
      </figcaption>
    </figure>
  );
}
