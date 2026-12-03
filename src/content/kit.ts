/**
 * Todo el contenido de la página. Los componentes solo dibujan lo que hay aquí.
 * Pines: software/RP2040/Smart_Home_RP_V1/parametros.h (GPIO) + pinout oficial de la DualMCU ONE (etiqueta del header).
 */

export const REPO = "https://github.com/UNIT-Electronics-MX/unit_kit_smarthome";
export const WIKI = "https://wiki.uelectronics.com/wiki/unit-smart-home";
export const DUALMCU_REPO = "https://github.com/UNIT-Electronics/DualMCU-ONE";
export const SHOP = "https://uelectronics.com/producto/unit-kit-smart-home-diy-unit-electronics/";
export const SOLDERING_KITS = "https://uelectronics.com/?s=kit+cautin+&post_type=product&dgwt_wcas=1";

export const img = (name: string) => `${import.meta.env.BASE_URL}img/${name}`;

export interface NavItem { id: string; label: string }
export const NAV: NavItem[] = [
  { id: "antes", label: "Antes de empezar" },
  { id: "firmware", label: "0 · Programa" },
  { id: "servo", label: "1 · Servo" },
  { id: "armado", label: "2 a 10 · Armado" },
  { id: "pines", label: "Pines y conexiones" },
  { id: "cuidado", label: "Módulos delicados" },
  { id: "checklist", label: "Checklist" },
  { id: "fallas", label: "Si algo falla" },
  { id: "codigo", label: "Código" },
];

export const HERO = {
  kicker: "UNIT Electronics · DevLab",
  title: "Arma tu Smart Home sin quemar nada",
  lead: "Una casa inteligente con 21 módulos, controlada por la DualMCU ONE (ESP32 + RP2040). Esta guía va en el orden que funciona: primero el programa, luego el servo, al final los cables.",
  facts: ["21 módulos", "ESP32 + RP2040", "App Android por WiFi", "Modo sin internet"],
};

export const NEEDS = [
  "El kit completo: DualMCU ONE, Sensor Shield V5, Hub I2C, PCA9685, puente H MX1508, módulos, cables y tornillería.",
  "Desarmador plano y de cruz, pinzas finas y cautín: hay que soldar pines al NeoPixel, puente H, AHT10 y RC522.",
  "Una computadora con Chrome o Edge y un cable USB C con datos (no solo de carga).",
  "El adaptador de 12 V y 2 A del kit, conectado únicamente al jack de la DualMCU ONE.",
];

export interface Rule { n: string; title: string; text: string }
export const RULES: Rule[] = [
  { n: "1", title: "Nada se conecta con corriente", text: "Desenchufa el eliminador y el USB antes de poner o quitar cualquier cable." },
  { n: "2", title: "Lee las etiquetas de los pines", text: "G es tierra, V es alimentación y S es señal. Comprueba el voltaje y guíate por la serigrafía del módulo." },
  { n: "3", title: "Deja libres D0 a D3", text: "D0 y D1 son del enlace entre el ESP32 y el RP2040. D2 y D3 comparten las señales del Hub I2C." },
];

export const VALIDATE = [
  "El lector RC522 requiere 3.3 V. Localiza un pin 3V3 de la DualMCU ONE y comprueba su voltaje.",
  "Comprueba la fila V de la Shield y la posición de SEL en tu revisión de la placa. Las entradas GPIO del RP2040 no admiten señales de 5 V.",
  "Los 12 V del adaptador entran por el jack. Comprueba la alimentación de cada módulo antes de conectarlo.",
];

/* ---------- Paso 0: firmware ---------- */
export const FIRMWARE = {
  intro: "Programa el RP2040 con la DualMCU ONE sobre la mesa, antes de montar la puerta. Esta versión del taller se maneja desde la pantalla y el encoder.",
  esp32: {
    title: "ESP32 · WiFi y app",
    text: "Conecta la DualMCU por USB C y presiona el botón. El navegador carga el programa y los archivos de la página de configuración WiFi.",
    hold: "Si se queda en \"Conectando\", mantén presionado FLASH (el botón del ESP32, junto a RST) hasta que empiece.",
  },
  rp2040: {
    title: "RP2040 · sensores, pantalla y servo",
    steps: [
      "Descarga el archivo .uf2.",
      "Mantén presionado BOOT, presiona y suelta RP-RST, y suelta BOOT.",
      "Aparece una unidad USB llamada RPI-RP2. Arrastra el .uf2 a esa unidad.",
      "La unidad desaparece sola: el programa ya quedó cargado.",
    ],
  },
  check: "Para comprobar la carga, desconecta el USB, conecta la OLED al Hub I2C y el Hub al puerto Qwiic del RP2040. Al volver a alimentar, la pantalla muestra el logo de UNIT y el mensaje de inicio de sensores.",
  ide: {
    title: "Cómo cargar el código desde Arduino IDE",
    boards: "Agrega los paquetes de placas de UNIT para RP2040 y ESP32; las ligas están en el README de la DualMCU ONE.",
    libsRp: ["Adafruit GFX Library", "Adafruit SSD1306", "Adafruit NeoPixel", "MFRC522"],
    libsEsp: ["ArduinoJson", "Async TCP", "ESP Async WebServer"],
    steps: [
      "Descarga duino.ino y guárdalo dentro de una carpeta llamada duino.",
      "Abre duino/duino.ino en Arduino IDE. Selecciona la placa y el puerto del RP2040 y sube el programa.",
    ],
  },
  buttons: "RP-RST y BOOT están junto al USB C. FLASH y RST están debajo del módulo metálico ESP32.",
};

/* ---------- Paso 1: servo ---------- */
export const PCA_LOGIC_WIRING = "Conecta el PCA9685 al Hub con un cable Qwiic a Dupont. Lleva 3V3 a VCC y empareja GND, SDA y SCL por nombre.";
export const PCA_POWER_WIRING = "Lleva V (3.3 V) y G del Shield adaptado a V+ y GND de la bornera del PCA9685.";
export const SERVO_POWER_NOTE = "El montaje de prueba usa 3.3 V en CH0 V+. El SG90 del kit está especificado para 4.8–6 V. Para usarlo dentro de su rango, alimenta el cable rojo del servo con una fuente independiente y une las tierras.";

export const SERVO_CENTERING = [
  "Conecta el naranja del servo a CH0 PWM y el café a GND común. En el montaje de prueba, el rojo toma 3.3 V del Shield por CH0 V+.",
  "Conecta el eliminador. El servo hace un movimiento corto y se queda quieto: esa es la puerta cerrada.",
  "Desconecta el eliminador y cualquier fuente del servo. Retira el cable del servo sin girar el eje. Conserva su posición para montar el brazo con la puerta cerrada.",
];

export const SERVO = {
  intro: "Al arrancar, el programa del RP2040 manda el servo a 1500 µs: puerta cerrada. Si montas la puerta con el servo en otra posición, se atora y el servo se fuerza.",
  steps: [
    "Desconecta el USB y el eliminador. Conecta el puerto Qwiic del RP2040 a cualquier puerto del Hub I2C.",
    "Alinea los pines del Sensor Shield V5 con los conectores de la DualMCU ONE y encájalo con presión pareja. Deja el cable Qwiic instalado por debajo.",
    PCA_LOGIC_WIRING,
    PCA_POWER_WIRING,
    ...SERVO_CENTERING,
  ],
  fail: "Si el servo no se mueve, revisa el firmware, los 3.3 V de VCC, la señal CH0 y el voltaje entre el rojo y el café del servo.",
};

/* ---------- Pasos 2 a 10 ---------- */
export interface BuildStep { n: string; panel: string; parts: string; screws: string; watch?: string; image: string }
export const ORDER_TIP = "Saca cada pieza de MDF de su marco cuando la uses. Para la mayoría de los módulos, el orden es tornillo, módulo, tuerca separadora, MDF y tuerca final.";
export const BUILD: BuildStep[] = [
  { n: "2", panel: "Base A y puerta", parts: "4 patitas de goma, puerta y servo ya centrado", screws: "4× M3x8 · 2× M2x8 · 2× M3x10", watch: "No gires el eje del servo.", image: "p2.jpg" },
  { n: "3", panel: "Pared C y panel J", parts: "Acrílico inferior, ancla impresa y NeoPixel 3", screws: "4× M3x8 · 2× M2.5 · 2× M3x6", watch: "La flecha del NeoPixel apunta hacia DOUT.", image: "p3.jpg" },
  { n: "4", panel: "Paredes H, I y G", parts: "Pantalla OLED y 4 llaves de MDF", screws: "4× M2x8", watch: "Aprieta la pantalla sin forzarla.", image: "p4.jpg" },
  { n: "5", panel: "Pared D", parts: "Encoder, RFID, buzzer y sensor de flama", screws: "9× M2.5x8 · 18 tuercas M2.5", watch: "El RC522 no debe tocar tornillos por abajo.", image: "p5.jpg" },
  { n: "6", panel: "Pared E", parts: "Botón táctil", screws: "4× M2x8", image: "p6.jpg" },
  { n: "7", panel: "Panel F", parts: "Sensor de lluvia (2 partes), fotoresistor y puente H", screws: "M3x8 · M2.5x8 · M3x10", watch: "Une las dos partes del sensor de lluvia.", image: "p7.jpg" },
  { n: "8", panel: "Pared Q", parts: "DualMCU ONE en separadores, Hub I2C, PCA9685 y Shield encima", screws: "M3x6 · 2× M3x10 · 4× M2.5x8", watch: "Conecta el Qwiic DualMCU a Hub antes de poner la Shield.", image: "p8.jpg" },
  { n: "9", panel: "Planta baja", parts: "Une los pasos 2 a 8", screws: "4 llaves de MDF", watch: "La base entra a presión. Puedes quitar el panel F para pasar cables.", image: "p9.jpg" },
  { n: "10", panel: "Planta alta", parts: "AHT10 (M), 2 NeoPixel (P) y ventilador con motor DC (N)", screws: "2× M3x8 · 5× M2.5", watch: "La cara marcada N lleva el motor.", image: "p10.jpg" },
];

/* ---------- Pines ---------- */
export type Dest = "shield" | "hub" | "pca" | "hbridge";
export type ModuleId = "ldr" | "enc" | "neo" | "touch" | "buzzer" | "rfid" | "flame" | "rain" | "oled" | "aht" | "pca" | "servo" | "motor";
export const SHIELD_TERMINALS = ["S", "V", "G"] as const;
export type ShieldTerminal = typeof SHIELD_TERMINALS[number];
export type Wire = {
  from: string;
  gpio?: number;
} & (
  | { shield: { row: string; terminal: ShieldTerminal }; to?: never }
  | { shield?: never; to: string }
);
export interface ModuleInfo {
  id: ModuleId;
  name: string;
  dest: Dest;
  summary: string;
  test: string;
  where: string;             // resumen corto
  wires: Wire[];
  note?: string;
  danger?: string;
  diagram?: string;
}

export const PCA_INPUTS = [
  {
    source: "Hub I²C",
    connector: "Cabezal lateral del PCA9685",
    pins: [
      { source: "3V3", target: "VCC (3.3 V)" },
      { source: "GND", target: "GND" },
      { source: "SDA", target: "SDA", gpio: 4 },
      { source: "SCL", target: "SCL", gpio: 5 },
    ],
  },
  {
    source: "Shield adaptado",
    connector: "Bornera verde del PCA9685",
    pins: [
      { source: "V (3.3 V)", target: "V+ (3.3 V)" },
      { source: "G", target: "GND" },
    ],
  },
] as const;

export const MODULES: ModuleInfo[] = [
  { id: "ldr", name: "Fotoresistor KY-018", dest: "shield", summary: "Mide la luz ambiental para automatizar la iluminación.", test: "Cubre el fotoresistor con la mano y comprueba que la lectura cambie.", where: "Shield A0",
    wires: [{ from: "S", shield: { row: "A0", terminal: "S" }, gpio: 26 }, { from: "+", shield: { row: "A0", terminal: "V" } }, { from: "−", shield: { row: "A0", terminal: "G" } }] },
  { id: "enc", name: "Encoder KY-040", dest: "shield", summary: "Navega por el menú y confirma opciones con su pulsador.", test: "Gíralo en ambos sentidos y presiónalo; el menú debe responder a las tres acciones.", where: "Shield A1, A2, A3",
    wires: [{ from: "CLK", shield: { row: "A1", terminal: "S" }, gpio: 27 }, { from: "DT", shield: { row: "A2", terminal: "S" }, gpio: 28 }, { from: "SW", shield: { row: "A3", terminal: "S" }, gpio: 29 }, { from: "+", shield: { row: "A1", terminal: "V" } }, { from: "GND", shield: { row: "A1", terminal: "G" } }],
    note: "Si el menú gira al revés, CLK y DT están cambiados.", diagram: "encoder.png" },
  { id: "neo", name: "NeoPixel WS2812 ×3", dest: "shield", summary: "Iluminación RGB direccionable en una cadena de tres puntos.", test: "Ejecuta la prueba de color y verifica rojo, verde y azul en los tres LED.", where: "Shield A4 (cadena de 3)",
    wires: [{ from: "DIN (LED 1)", shield: { row: "A4", terminal: "S" }, gpio: 22 }, { from: "+5V (los 3 LED)", to: "Fuente regulada de 5 V, con tierra común" }, { from: "GND (los 3 LED)", shield: { row: "A4", terminal: "G" } }, { from: "DOUT (LED 1)", to: "DIN del LED 2" }, { from: "DOUT (LED 2)", to: "DIN del LED 3" }, { from: "DOUT (LED 3)", to: "Sin conexión" }],
    danger: "Verifica la polaridad de los tres LED y los 5 V de alimentación.", diagram: "neopixel.png" },
  { id: "touch", name: "Botón táctil TTP223B", dest: "shield", summary: "Entrada capacitiva para controlar una función con un toque.", test: "Toca la superficie marcada; el estado debe cambiar sin mantener presión.", where: "Shield A5",
    wires: [{ from: "I/O", shield: { row: "A5", terminal: "S" }, gpio: 23 }, { from: "VCC", shield: { row: "A5", terminal: "V" } }, { from: "GND", shield: { row: "A5", terminal: "G" } }] },
  { id: "buzzer", name: "Buzzer KY-006", dest: "shield", summary: "Genera alertas y confirmaciones sonoras.", test: "Activa el sonido desde el menú y escucha un tono claro, sin vibración mecánica.", where: "Shield D4",
    wires: [{ from: "S", shield: { row: "D4", terminal: "S" }, gpio: 9 }, { from: "Pin central", shield: { row: "D4", terminal: "V" } }, { from: "−", shield: { row: "D4", terminal: "G" } }],
    note: "El manual del kit conecta el pin central a V. Si tu módulo lo marca como NC, déjalo libre." },
  { id: "rfid", name: "Lector RFID RC522", dest: "shield", summary: "Identifica la tarjeta y el llavero para el control de acceso.", test: "Acerca la tarjeta y después el llavero; la pantalla debe mostrar una lectura RFID.", where: "Shield D10 a D13 y D5",
    wires: [{ from: "SDA (SS/CS)", shield: { row: "D10", terminal: "S" }, gpio: 17 }, { from: "SCK", shield: { row: "D13", terminal: "S" }, gpio: 18 }, { from: "MOSI", shield: { row: "D11", terminal: "S" }, gpio: 19 }, { from: "MISO", shield: { row: "D12", terminal: "S" }, gpio: 16 }, { from: "IRQ", to: "Sin conexión" }, { from: "GND", shield: { row: "D10", terminal: "G" } }, { from: "RST", shield: { row: "D5", terminal: "S" }, gpio: 11 }, { from: "3.3V", to: "Pin 3V3 de la DualMCU ONE, con tierra común" }],
    danger: "Alimenta el lector solo con 3.3 V. Comprueba el pin 3V3 en el plano de tu placa. La etiqueta SDA del lector se usa como selección de chip en SPI.", diagram: "rfid.png" },
  { id: "flame", name: "Sensor de flama KY-026", dest: "shield", summary: "Detecta radiación infrarroja asociada a una flama.", test: "Prueba solo bajo supervisión y a distancia; confirma el cambio de la salida digital.", where: "Shield D7",
    wires: [{ from: "DO", shield: { row: "D7", terminal: "S" }, gpio: 10 }, { from: "+", shield: { row: "D7", terminal: "V" } }, { from: "G", shield: { row: "D7", terminal: "G" } }, { from: "AO", to: "Sin conexión" }] },
  { id: "rain", name: "Sensor de lluvia FC-37", dest: "shield", summary: "Detecta gotas de agua mediante una placa de pistas y un comparador.", test: "Con el sistema apagado humedece ligeramente la placa; enciende y verifica el cambio.", where: "Shield D8",
    wires: [{ from: "DO", shield: { row: "D8", terminal: "S" }, gpio: 2 }, { from: "VCC", shield: { row: "D8", terminal: "V" } }, { from: "GND", shield: { row: "D8", terminal: "G" } }, { from: "AO", to: "Sin conexión" }, { from: "Entrada de 2 pines del comparador", to: "Placa detectora" }],
    note: "Mantén secos el comparador y sus conectores." },
  { id: "oled", name: "Pantalla OLED SSD1315", dest: "hub", summary: "Muestra el estado, lecturas y menú local del sistema.", test: "Al encender debe aparecer el logotipo de UNIT y el mensaje de inicio.", where: "Hub I2C, cualquier puerto",
    wires: [{ from: "GND", to: "Hub · GND" }, { from: "VCC", to: "Hub · 3V3" }, { from: "SCL", to: "Hub · SCL", gpio: 5 }, { from: "SDA", to: "Hub · SDA", gpio: 4 }],
    note: "Conecta por nombre de pin, no por posición.", diagram: "hub.png" },
  { id: "aht", name: "Sensor AHT10", dest: "hub", summary: "Mide temperatura y humedad ambiental a través del bus I2C.", test: "Sujétalo cerca sin tocar el sensor y verifica que temperatura y humedad se actualicen.", where: "Hub I2C, cualquier puerto",
    wires: [{ from: "GND", to: "Hub · GND" }, { from: "VCC", to: "Hub · 3V3" }, { from: "SCL", to: "Hub · SCL", gpio: 5 }, { from: "SDA", to: "Hub · SDA", gpio: 4 }], diagram: "hub.png" },
  { id: "pca", name: "PCA9685", dest: "hub", summary: "Distribuye señales PWM para el servo y el control del motor.", test: "Mide 3.3 V en VCC y en V+ respecto a GND.", where: "VCC desde el Hub y V+ desde el Shield",
    wires: [
      ...PCA_INPUTS.flatMap(({ source, pins }) => pins.map((pin) => ({
        from: source === "Shield adaptado" ? `${pin.target} · bornera` : pin.target,
        to: `${source} · ${pin.source}`,
        gpio: "gpio" in pin ? pin.gpio : undefined,
      }))),
      { from: "CH0 · PWM / V+ / GND", to: "Servo SG90" },
      { from: "CH1 y CH2 · PWM", to: "MX1508 · IN1 e IN2" },
      { from: "CH1 · V+ / GND", to: "MX1508 · + y −" },
    ],
    note: "VCC alimenta la lógica del PCA9685. La bornera V+ alimenta la fila roja de los canales a 3.3 V. Ambos usan tierra común.", diagram: "hub.png" },
  { id: "servo", name: "Servo SG90", dest: "pca", summary: "Abre y cierra la puerta principal de la maqueta.", test: "Enciende antes de montar el brazo: debe moverse una vez hasta la posición central.", where: "PCA9685 canal 0",
    wires: [{ from: "Naranja (señal)", to: "PCA9685 · CH0 PWM" }, { from: "Rojo (alimentación)", to: "PCA9685 · CH0 V+ (3.3 V, prueba)" }, { from: "Café (tierra)", to: "PCA9685 · CH0 GND" }], note: SERVO_POWER_NOTE },
  { id: "motor", name: "Puente H MX1508 + motor DC", dest: "hbridge", summary: "Controla el ventilador y permite variar el sentido o la velocidad.", test: "Activa el ventilador desde el menú; debe girar libremente y detenerse sin calentarse.", where: "PCA9685 canales 1 y 2 → puente H → motor",
    wires: [{ from: "IN1", to: "PCA9685 · CH1 PWM" }, { from: "IN2", to: "PCA9685 · CH2 PWM" }, { from: "+", to: "PCA9685 · CH1 V+ (3.3 V)" }, { from: "−", to: "PCA9685 · CH1 GND" }, { from: "MOTOR A (par de salida)", to: "Los dos cables del motor" }, { from: "IN3, IN4 y MOTOR B", to: "Sin conexión" }],
    danger: "Conecta el motor solo a las salidas MOTOR A del puente H y verifica la polaridad de su alimentación." },
];

/** Filas G/V/S de la Sensor Shield V5 y el GPIO del RP2040 que llega a cada una a través de la DualMCU ONE. */
export interface ShieldRow { pin: string; side: "a" | "d"; gpio: number; reserved?: string }
export const SHIELD_ROWS: ShieldRow[] = [
  { pin: "A0", side: "a", gpio: 26 }, { pin: "A1", side: "a", gpio: 27 }, { pin: "A2", side: "a", gpio: 28 },
  { pin: "A3", side: "a", gpio: 29 }, { pin: "A4", side: "a", gpio: 22 }, { pin: "A5", side: "a", gpio: 23 },
  { pin: "D0", side: "d", gpio: 1, reserved: "ESP32 ↔ RP2040" }, { pin: "D1", side: "d", gpio: 0, reserved: "ESP32 ↔ RP2040" },
  { pin: "D2", side: "d", gpio: 5, reserved: "I2C · SCL" }, { pin: "D3", side: "d", gpio: 4, reserved: "I2C · SDA" },
  { pin: "D4", side: "d", gpio: 9 }, { pin: "D5", side: "d", gpio: 11 }, { pin: "D6", side: "d", gpio: 8 },
  { pin: "D7", side: "d", gpio: 10 }, { pin: "D8", side: "d", gpio: 2 }, { pin: "D9", side: "d", gpio: 3 },
  { pin: "D10", side: "d", gpio: 17 }, { pin: "D11", side: "d", gpio: 19 }, { pin: "D12", side: "d", gpio: 16 },
  { pin: "D13", side: "d", gpio: 18 },
];

export function moduleAtShieldRow(pin: string) {
  return MODULES.find((module) => module.wires.some((wire) => wire.shield?.row === pin));
}

export const DELICATE = [
  { id: "motor", title: "Motor DC y puente H", image: "componentes/dcmotor_propeller.webp", points: ["El motor se conecta al par MOTOR A del MX1508.", "Del PCA9685 al puente H van dos señales: canal 1 a IN1 y canal 2 a IN2.", "El MX1508 toma 3.3 V y tierra de V+ y GND del canal 1 del PCA9685."] },
  { id: "neo", title: "NeoPixel en cadena", image: "neopixel.png", points: ["La señal entra por DIN y sale por DOUT; la flecha marca el sentido.", "+5V a V y GND a G. Invertidos, el LED se quema en segundos.", "Si uno no enciende y los que siguen tampoco, la cadena está al revés."] },
  { id: "rfid", title: "Lector RFID RC522", image: "rfid.png", points: ["Es de 3.3 V. Su 3.3V nunca va a una fila V.", "7 cables hembra-hembra; IRQ queda libre."] },
  { id: "hub", title: "Hub I2C y cables Qwiic", image: "hub.png", points: ["El Qwiic solo entra en un sentido; no lo fuerces.", "En el Qwiic a Dupont, cada color va al pin con el mismo nombre. Cada módulo puede tener otro orden."] },
];

export const CHECKLIST = [
  "Todos los cables de 3 vías tienen el negro o café en G.",
  "Ningún cable está en D0 ni en D1.",
  "El motor solo está conectado al puente H.",
  "Los tres NeoPixel reciben 5 V regulados, comparten GND con el Shield y la cadena va de DOUT a DIN.",
  "El RC522 no está alimentado desde una fila V.",
  "El PCA9685 recibe 3.3 V en VCC desde el Hub y en V+ desde el Shield. Ambas conexiones comparten GND.",
  "La Shield entró derecha en la DualMCU, sin pines doblados.",
  "No hay pines sueltos ni tornillos tocando las placas por debajo.",
];

export const CHECKLIST_NOTE = "Completa los ocho puntos con la casa todavía abierta. El estado se guarda en este navegador.";

export const FUTURE_MODULES = [
  "PIR HC-SR505. El módulo probado requiere 5 V y el Shield del taller entrega 3.3 V. Para retomarlo, queda pendiente validar la alimentación y el nivel de la señal de salida.",
  "Receptor IR HX1838. La recepción del control remoto sigue pendiente de confirmar. El sketch nec_test queda como punto de partida para probar el protocolo NEC por separado.",
];

export const FIRST_TEST = [
  "Conecta el eliminador de 12 V.",
  "En unos segundos la OLED muestra el logo de UNIT y el mensaje de inicio de sensores.",
  "Prueba un módulo a la vez con el menú de la pantalla y el encoder: tarjeta en el RFID, toque en el botón.",
  "Si algo huele a quemado, se calienta o la pantalla parpadea, desconecta y revisa el checklist.",
];

export const TROUBLE = [
  { what: "La pantalla no enciende", why: "Falta el programa del RP2040 o el Qwiic de la OLED está mal", fix: "Paso 0; revisa GND, VCC, SDA y SCL en el Qwiic a Dupont" },
  { what: "El servo no se mueve", why: "Falta alimentación del servo o señal PWM en CH0", fix: "Revisa el voltaje del servo, la tierra común y el PWM de CH0" },
  { what: "La puerta choca o no cierra", why: "El servo se montó sin centrar", fix: "Quita el brazo, repite el paso 1 y ponlo con la puerta cerrada" },
  { what: "El ventilador gira solo o no gira", why: "Falta alimentación en + y −, una señal PWM o el par MOTOR A", fix: "Revisa V+ y GND de CH1, las señales PWM de CH1 y CH2, y MOTOR A" },
  { what: "Un NeoPixel no enciende y los que siguen tampoco", why: "Cadena al revés", fix: "Shield a DIN, DOUT al siguiente DIN" },
  { what: "El RFID no lee", why: "SDA y RST cambiados, o alimentado a 5 V", fix: "Revisa D10 y D5; si se alimentó a 5 V probablemente se dañó" },
  { what: "Un sensor siempre marca lo mismo", why: "Está en otro pin, o se conectó AO en vez de DO", fix: "Compáralo con el mapa de pines" },
  { what: "La app no ve la casa", why: "Falta el programa o los archivos del ESP32, o hay algo en D0 o D1", fix: "Repite el paso 0 del ESP32 y libera D0 y D1" },
  { what: "No aparece el puerto", why: "Cable USB solo de carga", fix: "Cambia el cable; para el RP2040 usa BOOT + RP-RST" },
];

export const CODE = {
  intro: "El programa está en dos partes, una por microcontrolador. Si quieres modificarlo, estos son los archivos y los pines que usa.",
  tree: `unit_kit_smarthome/software
├── ESP32/Smart_Home_App_ESP_COMV4   WiFi, servidor web y enlace con la app
│   ├── Smart_Home_App_ESP_COMV4.ino
│   ├── parameters.h                 UART con el RP2040: TX 17, RX 16
│   └── data/                        página de configuración WiFi (LittleFS)
├── RP2040/Smart_Home_RP_V1          sensores, actuadores, OLED y menú
│   ├── Smart_Home_RP_V1.ino
│   └── parametros.h                 todos los pines del kit
└── App/smartHomeApp.apk             app para Android`,
  defines: `// software/RP2040/Smart_Home_RP_V1/parametros.h
#define TX_PIN 0                 // D1  UART con el ESP32
#define RX_PIN 1                 // D0  UART con el ESP32
#define PIN_LLUVIA 2             // D8
#define PIN_BUZZER 9             // D4
#define PIN_FLAMA 10             // D7
#define RST_PIN 11               // D5  RFID RST
#define SS_PIN 17                // D10 RFID SDA
#define PIN_NEO_PIXEL 22         // A4
#define PIN_BOTON_CAPACITIVO 23  // A5
#define PIN_FOTORRESISTOR 26     // A0
#define PIN_ENCODER_A 27         // A1
#define PIN_ENCODER_B 28         // A2
#define PIN_BOTON_ENCODER 29     // A3
// PCA9685 (I2C): canal 0 servo, canales 1 y 2 puente H`,
};
