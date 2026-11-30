import { ASSEMBLY_STEPS, type AssemblyStep } from "@/features/assembly/assemblySteps";
import { MODULES, img, type ModuleId, type ModuleInfo } from "@/content/kit";
import type { PartKey } from "@/content/partImages";
import { STEP_VIEW } from "./house";
import type { View } from "./iso";

export type Phase = "Prepara" | "Arma y conecta" | "Revisa";

export type Stage =
  | { kind: "parts" }
  | { kind: "board" }
  | { kind: "house"; assembled: readonly number[]; view: View; lit?: boolean; images: readonly StageImage[] }
  | { kind: "reference"; images: readonly StageImage[] }
  | { kind: "shield" };

export interface StageImage {
  src: string;
  caption: string;
}

export interface Step {
  id: string;
  phase: Phase;
  title: string;
  stage: Stage;
  assembly?: AssemblyStep;
}

const CONNECTIONS: Step = { id: "conexiones", phase: "Revisa", title: "Revisa las conexiones", stage: { kind: "shield" } };
const CONTROL_WALL = "8";
// La pared Q se arma por separado. Tenerla lista permite cablear los demás módulos conforme se montan.
const buildOrder = [
  ...ASSEMBLY_STEPS.filter((assembly) => assembly.id === CONTROL_WALL),
  ...ASSEMBLY_STEPS.filter((assembly) => assembly.id !== CONTROL_WALL),
];
const houseSteps = buildOrder.map((assembly) => Number(assembly.id));

export const STEPS: Step[] = [
  { id: "piezas", phase: "Prepara", title: "Reúne las piezas", stage: { kind: "parts" } },
  { id: "programa", phase: "Prepara", title: "Carga el programa", stage: { kind: "board" } },
  {
    id: "shield-3v3", phase: "Prepara", title: "Adapta el Shield a 3.3 V",
    stage: {
      kind: "reference",
      images: [
        { src: img("armado/shield-3v3.svg"), caption: "Corta el pin 5V del header POWER y puentea su pad al pin 3V3. La fila V queda en 3.3 V y aislada de los 5 V de la DualMCU ONE." },
      ],
    },
  },
  {
    id: "servo", phase: "Prepara", title: "Monta el Shield y centra el servo",
    stage: {
      kind: "reference",
      images: [
        { src: img("armado/8-4.webp"), caption: "Así encaja el Sensor Shield V5 sobre la DualMCU ONE. El cable Qwiic sale hacia el Hub I2C." },
        { src: img("armado/servo.webp"), caption: "Conexiones para centrar el servo. El diagrama separa el Shield para que se vean los cables." },
      ],
    },
  },
  ...buildOrder.flatMap((assembly, i): Step[] => {
    const n = Number(assembly.id);
    const closing = i === buildOrder.length - 1;
    const images = assembly.views.map((caption, i) => ({ src: img(`armado/${assembly.id}-${i + 1}.webp`), caption }));
    const step: Step = {
      id: `armado-${assembly.id}`, phase: closing ? "Revisa" : "Arma y conecta", title: assembly.title, assembly,
      stage: { kind: "house", assembled: houseSteps.slice(0, i + 1), view: STEP_VIEW[n] ?? "front", images },
    };
    return closing ? [CONNECTIONS, step] : [step];
  }),
  {
    id: "enciende", phase: "Revisa", title: "Enciende y prueba",
    stage: {
      kind: "house", assembled: houseSteps, view: "front", lit: true,
      images: [{ src: img("foto_casa.jpg"), caption: "Kit Smart Home con las dos plantas y el panel trasero en su sitio." }],
    },
  },
];

export const stepIndex = (id: string | undefined) => Math.max(0, STEPS.findIndex((step) => step.id === id));

/** Piezas que se pueden inspeccionar: los módulos del kit y las placas de control. */
export type PartId = ModuleId | "dualmcu" | "shield" | "hub";

export function partIdOf(pick: PartKey): PartId {
  if (pick === "plate") return "rain";
  if (pick === "dcmotor") return "motor";
  return pick;
}

export interface PartInfo {
  id: PartId;
  name: string;
  summary: string;
  where: string;
  qty: number;
  art: PartKey;
  module?: ModuleInfo;
  /** Paso en el que se monta. */
  step: string;
}

const BOARDS: Record<"dualmcu" | "shield" | "hub", Omit<PartInfo, "id" | "art" | "qty">> = {
  dualmcu: {
    name: "DualMCU ONE",
    summary: "La placa principal tiene dos microcontroladores: el ESP32 maneja el WiFi y la app, y el RP2040 lee los sensores y controla la pantalla, el servo y el ventilador. Se alimenta por su jack con el eliminador de 12 V.",
    where: "Pared Q, sobre separadores de latón",
    step: "armado-8",
  },
  shield: {
    name: "Sensor Shield V5",
    summary: "Encaja encima de la DualMCU ONE una vez conectado el cable Qwiic. Cada fila de A0 a A5 y D0 a D13 tiene tres pines. G es tierra, V es alimentación y S es señal.",
    where: "Encima de la DualMCU ONE",
    step: "armado-8",
  },
  hub: {
    name: "Hub I2C",
    summary: "Reparte el bus I2C del RP2040 a la pantalla OLED, al sensor AHT10 y al PCA9685 por conectores Qwiic. Cada puerto tiene GND, 3V3, SDA y SCL.",
    where: "Pared Q, junto a la DualMCU ONE",
    step: "armado-8",
  },
};

function mountStep(id: ModuleId) {
  if (id === "servo") return "servo";
  const found = ASSEMBLY_STEPS.find((step) => step.modules?.includes(id));
  return found ? `armado-${found.id}` : "conexiones";
}

export const PART_INFO: Record<PartId, PartInfo> = {
  ...Object.fromEntries(MODULES.map((module) => [module.id, {
    id: module.id, name: module.name, summary: module.summary, where: module.where, module,
    qty: module.id === "neo" ? 3 : 1, art: module.id, step: mountStep(module.id),
  } satisfies PartInfo])) as Record<ModuleId, PartInfo>,
  ...Object.fromEntries((Object.keys(BOARDS) as (keyof typeof BOARDS)[]).map((id) => [id, { id, art: id, qty: 1, ...BOARDS[id] } satisfies PartInfo])) as Record<keyof typeof BOARDS, PartInfo>,
};

/** Orden del banco de piezas del paso 1: control primero, luego módulos por zona de la casa. */
export const BENCH: PartId[] = [
  "dualmcu", "shield", "hub", "pca", "servo", "motor",
  "oled", "aht", "rfid", "enc", "buzzer", "flame",
  "pir", "touch", "rain", "ir", "ldr", "neo",
];
