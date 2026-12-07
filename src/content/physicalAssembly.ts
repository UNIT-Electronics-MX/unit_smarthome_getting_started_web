import { CASA_PART_NODES } from "./casa";

export type StructureSelection = { path: string; instance?: string };

/** Piezas del modelo correspondientes a MDF, acrílico y soportes impresos. */
export const STRUCTURE_PARTS = [
  { id: "A", path: "MDF/MDF- A - Base", label: "A · Base" },
  { id: "B", path: "MDF/MDF- B - Atras", label: "B · Panel trasero" },
  { id: "C", path: "MDF/MDF- C - Frente", label: "C · Frente" },
  { id: "D", path: "MDF/MDF- D - Lateral-Der", label: "D · Lateral derecho" },
  { id: "E", path: "MDF/MDF- E - Lateral-Izq", label: "E · Lateral izquierdo" },
  { id: "F", path: "MDF/MDF - F - Techo", label: "F · Techo de la planta baja" },
  { id: "G", path: "MDF/MDF - G - Balcon-Base", label: "G · Base del balcón" },
  { id: "H", path: "MDF/MDF - H - Balcon-Lateral", label: "H · Laterales del balcón" },
  { id: "I", path: "MDF/MDF - I - Balcon-Frente", label: "I · Frente del balcón" },
  { id: "J", path: "MDF/MDF - J - TechoEntrada", label: "J · Techo de entrada" },
  { id: "L", path: "MDF/MDF - L - CS-Izq", label: "L · Lateral izquierdo del piso superior" },
  { id: "M", path: "MDF/MDF - M - CS-Der", label: "M · Lateral derecho del piso superior" },
  { id: "N", path: "MDF/MDF - N - CS-Techo", label: "N · Techo del piso superior" },
  { id: "O", path: "MDF/MDF - O - CS-Frente", label: "O · Frente del piso superior" },
  { id: "P", path: "MDF/MDF - P - CS-Atras", label: "P · Panel trasero del piso superior" },
  { id: "Q", path: "MDF/MDF - Q - ParedIntermedia", label: "Q · Pared intermedia" },
  { id: "keys", path: "MDF/Llaves", label: "Llaves de MDF" },
  { id: "acrylicLower", path: "Acrilico/AcVentanaInferior", label: "Acrílico de la ventana inferior" },
  { id: "acrylicUpper", path: "Acrilico/AcVentanaSuperior", label: "Acrílico de la ventana superior" },
  { id: "servoBase", path: "Impresion3D/BaseSG90", label: "Base del servomotor" },
  { id: "door", path: "Impresion3D/PuertaV2", label: "Puerta" },
  { id: "feet", path: "Impresion3D/Regaton", label: "Regatones" },
  { id: "anchorJ", path: "Impresion3D/MontajeTechitoV2", label: "Anclaje del techo J" },
  { id: "pirSupport", path: "Impresion3D/MontajePIR", label: "Soporte del PIR" },
  { id: "motorSupport", path: "Impresion3D/MontajeMotorDC", label: "Soporte del motor DC" },
] as const;

export const STRUCTURE_PATHS = STRUCTURE_PARTS.map(({ path }) => path);

/** Piezas electrónicas y paneles o soportes donde se montan. */
const COMPONENT_MOUNTS: readonly [module: string, panel: string, label: string, node?: number][] = [
  ["flame", "D", "Sensor de flama"],
  ["enc", "D", "Encoder"],
  ["rfid", "D", "Lector RFID"],
  ["touch", "E", "Botón táctil"],
  ["ldr", "F", "Fotoresistor"],
  ["rain", "F", "Sensor de lluvia"],
  ["aht", "M", "Sensor de temperatura y humedad"],
  ["dualmcu", "Q", "DualMCU ONE"],
  ["shield", "Q", "Sensor Shield V5"],
  ["hub", "Q", "Hub I2C"],
  ["pca", "Q", "PCA9685"],
  ["motor", "F", "Puente H MX1508"],
  ["servo", "servoBase", "Servomotor SG90"],
  ["motor", "motorSupport", "Motor DC", 1],
  ["oled", "I", "Pantalla OLED"],
  ["buzzer", "D", "Buzzer"],
  ["neo", "J", "NeoPixel de la entrada"],
  ["neo", "P", "NeoPixel del piso superior", 1],
];

const mountedComponents = COMPONENT_MOUNTS.flatMap(([id, panel, label, node = 0]) => {
  const path = CASA_PART_NODES[id]?.[node];
  const support = STRUCTURE_PARTS.find(({ id }) => id === panel)?.path;
  return path && support ? [{ path, support, label }] : [];
});

export const STRUCTURE_COMPONENTS = [
  ...mountedComponents,
  { path: "Plastico/Turbina", support: "Impresion3D/MontajeMotorDC", label: "Hélice" },
];

type StructurePartId = (typeof STRUCTURE_PARTS)[number]["id"];
type AssemblyEntry = { piece: StructurePartId; title?: string; instruction: string; back?: boolean };

const ORDER: readonly AssemblyEntry[] = [
  { piece: "A", instruction: "Coloca la base A en la mesa y orienta el lado de la puerta hacia el frente." },
  { piece: "servoBase", instruction: "Fija el soporte impreso del servomotor sobre la base A, junto al lugar de la puerta. Monta el servo con el eje centrado y deja el brazo suelto." },
  { piece: "feet", title: "Regatones (4)", instruction: "Fija un regatón debajo de cada esquina de la base A." },
  { piece: "door", instruction: "Instala la puerta en la base A antes de colocar los laterales." },
  { piece: "C", instruction: "Presenta el panel C sobre la base A. Alinea la abertura del frente con la puerta." },
  { piece: "D", instruction: "Une el lateral D al lado derecho del frente C." },
  { piece: "E", instruction: "Une el lateral E al lado izquierdo del frente C.", back: true },
  { piece: "Q", instruction: "Encaja la pared intermedia Q entre D y E. Alinea las ranuras y fija el conjunto de paredes a la base A. Deja acceso al interior para las conexiones.", back: true },
  { piece: "anchorJ", instruction: "Fija el anclaje impreso sobre la puerta, en el frente C." },
  { piece: "J", instruction: "Coloca el techo J sobre su anclaje." },
  { piece: "H", title: "H · Laterales del balcón (2)", instruction: "Presenta un lateral H a cada lado del balcón." },
  { piece: "G", instruction: "Coloca la base G entre los dos laterales H." },
  { piece: "I", instruction: "Encaja el frente I en los laterales H y la base G." },
  { piece: "keys", title: "Llaves del balcón (4)", instruction: "Asegura el balcón con cuatro llaves de MDF." },
  { piece: "pirSupport", instruction: "Fija el soporte impreso del PIR en la pared E.", back: true },
  { piece: "F", instruction: "Presenta F sobre la planta baja y alinea las ranuras con las paredes." },
  { piece: "keys", title: "Llaves de la planta baja (4)", instruction: "Fija las uniones de la planta baja con cuatro llaves de MDF.", back: true },
  { piece: "O", instruction: "Coloca O hacia el frente de la casa." },
  { piece: "M", instruction: "Encaja M a la derecha del piso superior." },
  { piece: "P", instruction: "Encaja P en la parte trasera del piso superior.", back: true },
  { piece: "N", instruction: "Presenta el techo N y deja libre el lado izquierdo para colocar L." },
  { piece: "motorSupport", instruction: "Fija el soporte impreso del motor DC sobre N." },
  { piece: "L", instruction: "Encaja el lateral L en el lado izquierdo del piso superior.", back: true },
  { piece: "keys", title: "Llaves entre pisos (4)", instruction: "Une los dos pisos con cuatro llaves de MDF." },
  { piece: "B", instruction: "Encaja B en la parte trasera. Puedes retirarlo para acceder al cableado.", back: true },
  { piece: "keys", title: "Llaves del panel trasero (2)", instruction: "Asegura el panel B con dos llaves de MDF.", back: true },
];

const assembledPaths: string[] = [];
export const STRUCTURE_ASSEMBLY = ORDER.map(({ piece, title, instruction, back }) => {
  const part = STRUCTURE_PARTS.find(({ id }) => id === piece)!;
  // El GLB muestra las llaves juntas, sin los cuatro grupos del instructivo.
  const path = piece === "keys" ? undefined : part.path;
  if (path) assembledPaths.push(path);
  return { label: title ?? part.label, instruction, path, selection: path ? { path } : undefined, paths: [...assembledPaths], back };
});
