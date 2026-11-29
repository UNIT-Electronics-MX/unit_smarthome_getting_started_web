import type { CadId } from "@/content/cad";
import type { ModuleId } from "@/content/kit";

export type AssemblyStep = {
  id: string;
  title: string;
  views: readonly [string, string];
  instructions: string[];
  hardware?: string;
  note?: string;
  modules?: ModuleId[];
  models?: CadId[];
  wiring?: "control" | "review";
};

export const ASSEMBLY_STEPS: [AssemblyStep, ...AssemblyStep[]] = [
  {
    id: "2",
    title: "Base A y puerta",
    views: ["Posición de la puerta y las patas en la base A", "Puerta unida al brazo del servo SG90"],
    instructions: [
      "Fija las cuatro patas de goma en las esquinas de la base A.",
      "Fija la puerta y el soporte a la base. Instala el servo ya centrado con el tornillo del propio servo.",
      "Con la puerta cerrada, atornilla el brazo a la puerta sin girar el eje del servo.",
    ],
    hardware: "4 M3×8 para las patas, 2 M2×8 para la puerta y el soporte, 2 M3×10 para el brazo.",
    modules: ["servo"],
  },
  {
    id: "3",
    title: "Pared C y panel J",
    views: ["Soporte del panel J en la pared C", "Tornillos y terminales del NeoPixel en el panel J"],
    instructions: [
      "Atornilla el acrílico inferior y el anclaje impreso del panel J a la pared C.",
      "Coloca el NeoPixel 3 en el panel J y deja accesibles sus terminales para el cableado.",
    ],
    hardware: "4 M3×8 para la pared C, 2 M2.5 y 2 M3×6 para el panel J.",
    note: "Al unir las plantas, conecta DOUT del LED 2 al DIN del LED 3, que va en el panel J.",
    modules: ["neo"],
  },
  {
    id: "4",
    title: "Paredes H, I y base G",
    views: ["Ubicación de la pantalla OLED en el conjunto", "Posición de las cuatro llaves de MDF"],
    instructions: [
      "Encaja las dos piezas H con la pared I y la base G.",
      "Fija la pantalla OLED sin forzar la placa. Asegura las uniones con las cuatro llaves de MDF.",
    ],
    hardware: "4 M2×8 con sus tuercas y 4 llaves de MDF.",
    modules: ["oled"],
    models: ["oled"],
  },
  {
    id: "5",
    title: "Pared D",
    views: ["Ubicación de los cuatro módulos en la pared D", "Cara interior con los cables de los módulos"],
    instructions: [
      "Coloca el encoder, el lector RFID RC522, el buzzer y el sensor de flama en las posiciones del render.",
      "Pasa el tornillo por el módulo. Añade una tuerca separadora, el panel de MDF y la tuerca final.",
    ],
    hardware: "9 M2.5×8 y 18 tuercas M2.5.",
    note: "Deja espacio bajo el RC522 para que la placa quede separada de la tornillería.",
    modules: ["enc", "rfid", "buzzer", "flame"],
    models: ["rfid"],
  },
  {
    id: "6",
    title: "Pared E",
    views: ["Pared E con el botón táctil y el soporte del PIR", "Pared E colocada junto al cableado interior"],
    instructions: [
      "Fija el soporte del PIR a la pared E y coloca el sensor en él.",
      "Monta el botón táctil con tuercas separadoras y deja los conectores hacia el interior.",
    ],
    hardware: "2 M3×8 para el PIR y 4 M2×8 para el botón.",
    modules: ["pir", "touch"],
  },
  {
    id: "7",
    title: "Panel F",
    views: ["Sensores en la cara exterior del panel F", "Cara interior con los cables y el puente H"],
    instructions: [
      "Fija la placa de detección de lluvia y su módulo de control al panel F.",
      "Coloca el receptor IR, el fotoresistor y el puente H en sus perforaciones.",
      "Une las dos partes del sensor de lluvia con su cable de dos conductores.",
    ],
    hardware: "M3×8 y M3×10 para el sensor de lluvia, M2×8 para el IR, M2.5×8 para el fotoresistor y el puente H.",
    modules: ["rain", "ir", "ldr", "motor"],
    models: ["mx1508"],
  },
  {
    id: "8",
    title: "Pared Q",
    views: ["DualMCU ONE y Hub I2C en la pared Q", "Posición del PCA9685 sobre la DualMCU ONE"],
    instructions: [
      "Atornilla la DualMCU ONE sobre sus separadores de latón. Fija también el Hub I2C y el PCA9685.",
      "Conecta el cable Qwiic entre la DualMCU ONE y el Hub I2C. Después coloca la Sensor Shield encima.",
    ],
    hardware: "M3×6 para la DualMCU ONE, 2 M3×10 para el Hub, 4 M2.5×8 para el PCA9685.",
    modules: ["pca"],
    models: ["dualmcu", "hub"],
    wiring: "control",
  },
  {
    id: "9",
    title: "Planta baja",
    views: ["Planta baja abierta con la electrónica a la vista", "Planta baja con el panel F en su sitio"],
    instructions: [
      "Reúne los conjuntos de las paredes, el panel F y la base A. Orienta cada pieza como en las vistas.",
      "Encaja la base A a presión con las ranuras alineadas. Deja el panel F accesible para llevar los cables hacia la pared Q.",
    ],
    wiring: "review",
  },
  {
    id: "10",
    title: "Planta alta",
    views: ["Planta alta con el acrílico superior y el motor", "NeoPixel exterior en la cara P"],
    instructions: [
      "Fija el acrílico superior en el panel O y el sensor AHT10 en el panel M.",
      "Monta los dos NeoPixel en el panel P. Aprieta parejo las tuercas del NeoPixel que apunta hacia afuera.",
      "Fija el soporte, el motor y la hélice en la cara marcada N. Guía los cables lejos del borde del MDF.",
    ],
    hardware: "2 M3×8 para el acrílico, 1 M2.5×8 para el AHT10, 4 M2.5 para los NeoPixel y 2 M3×8 para el soporte del motor.",
    note: "El panel P lleva los LED 1 y 2. La señal entra desde A4 al LED 1 y continúa hacia el panel J.",
    modules: ["aht", "neo", "motor"],
  },
  {
    id: "11",
    title: "Cierre de la casa",
    views: ["Llaves de MDF en la unión de las plantas", "Panel trasero B listo para cerrar"],
    instructions: [
      "Coloca la planta alta sobre la baja y une los pisos con las cuatro llaves de MDF restantes.",
      "Encaja el panel trasero B con sus llaves. Puedes retirarlo para acceder a la electrónica.",
    ],
    note: "Termina el cableado entre las dos plantas antes de unirlas.",
    wiring: "review",
  },
];
