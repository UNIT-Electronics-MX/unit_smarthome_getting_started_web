import type { CadId } from "@/content/cad";
import type { ModuleId } from "@/content/kit";

export type AssemblyStep = {
  id: string;
  title: string;
  views: readonly [string, string, ...string[]];
  instructions: string[];
  hardware?: string;
  note?: string;
  modules?: ModuleId[];
  connections?: string[];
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
    connections: ["Enchufa el servo al canal 0 del PCA9685 de la pared Q. Sujeta el cable lejos del brazo y deja holgura para mover la puerta."],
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
    modules: ["neo"],
    connections: ["Enchufa el cable de tres vías al lado DIN del LED 3 y deja su otro extremo a mano. Lo unirás al DOUT del LED 2 al montar la planta alta, junto con 5 V y GND."],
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
    connections: ["Lleva el cable Qwiic a Dupont de la OLED a cualquier puerto libre del Hub I2C. Empareja GND, SDA y SCL por nombre y conecta VCC a 3V3."],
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
    connections: ["Presenta la pared D cerca de su posición en la base. Conecta cada módulo a su fila del Shield y guía los cables hacia el interior. Para el RC522, lleva la alimentación al pin 3V3 y comparte tierra con el Shield."],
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
    connections: ["Conecta el PIR a D6 y el botón táctil a A5. Deja holgura en los cables para encajar la pared E en la base."],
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
    connections: [
      "Conecta el comparador de lluvia a D8, el receptor IR a D9 y el fotoresistor a A0 antes de asentar el panel F.",
      "Alimenta el MX1508 desde V y G del Shield. Lleva PWM de CH1 a IN1 y PWM de CH2 a IN2. Reserva la salida MOTOR A para el ventilador de la planta alta.",
    ],
    models: ["mx1508"],
  },
  {
    id: "8",
    title: "Pared Q",
    views: [
      "DualMCU ONE y Hub I2C fijados a la pared Q",
      "PCA9685 atornillado en la parte alta de la pared Q",
      "Cable Qwiic del RP2040 al Hub I2C, con el conector aún accesible",
      "Sensor Shield V5 encajado sobre la DualMCU ONE, con el Qwiic ya conectado",
      "Pared Q armada con la lógica del PCA9685 conectada al Hub y la bornera V+ al Shield",
    ],
    instructions: [
      "Con todo desenchufado, retira el Shield y el Qwiic de la prueba del servo. Atornilla la DualMCU ONE sobre los separadores de latón y fija el Hub I2C a su lado.",
      "Fija el PCA9685 en la parte alta de la pared Q, con su bornera accesible.",
      "Conecta el cable Qwiic al puerto I2C del RP2040 y a cualquier puerto del Hub I2C.",
      "Alinea las hileras de pines del Sensor Shield V5 con los conectores de la DualMCU ONE. Presiona parejo hasta que quede asentado.",
    ],
    hardware: "M3×6 para la DualMCU ONE, 2 M3×10 para el Hub, 4 M2.5×8 para el PCA9685.",
    modules: ["pca"],
    connections: [
      "Conecta la lógica del PCA9685 al Hub I2C con un Qwiic a Dupont. 3V3 del Hub va a VCC y las señales GND, SDA y SCL coinciden por nombre.",
      "Conecta V y G del Shield a V+ y GND de la bornera del PCA9685. Verifica que V suministre 5 V para el servo.",
    ],
    models: ["dualmcu", "hub", "pca9685"],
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
    connections: ["Guía los cables que ya conectaste por dentro de la planta baja, con holgura junto a cada conector. Deja accesibles el Hub, la fila A4 y la salida MOTOR A para la planta alta. Puedes levantar el panel F para pasar los cables."],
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
    modules: ["aht", "neo", "motor"],
    connections: [
      "Con la planta alta apoyada junto a la base, conecta el AHT10 a un puerto libre del Hub I2C.",
      "Conecta A4 del Shield al DIN del LED 1. Une DOUT del LED 1 con DIN del LED 2, y DOUT del LED 2 con el cable que dejaste en el LED 3 del panel J. Conserva 5 V y GND a lo largo de la cadena.",
      "Conecta los dos cables del ventilador a la salida MOTOR A del puente H en el panel F.",
    ],
  },
  {
    id: "11",
    title: "Cierre de la casa",
    views: ["Llaves de MDF en la unión de las plantas", "Panel trasero B listo para cerrar"],
    instructions: [
      "Coloca la planta alta sobre la baja y une los pisos con las cuatro llaves de MDF restantes.",
      "Encaja el panel trasero B con sus llaves. Puedes retirarlo para acceder a la electrónica.",
    ],
    note: "Acomoda el cableado entre las dos plantas antes de unirlas. Deja los cables fuera de las ranuras y de las llaves de MDF.",
    wiring: "review",
  },
];
