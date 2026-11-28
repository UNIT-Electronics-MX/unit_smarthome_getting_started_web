/**
 * Todo el contenido de la página. Los componentes solo dibujan lo que hay aquí.
 * Pines: software/RP2040/Smart_Home_RP_V1/parametros.h (GPIO) + pinout oficial de la DualMCU ONE (etiqueta del header).
 */

export const REPO = "https://github.com/UNIT-Electronics-MX/unit_kit_smarthome";
export const WIKI = "https://wiki.uelectronics.com/wiki/unit-smart-home";
export const DUALMCU_REPO = "https://github.com/UNIT-Electronics/DualMCU-ONE";
export const SHOP = "https://uelectronics.com/producto/unit-kit-smart-home-diy-unit-electronics/";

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
  "El eliminador de 12 V / 2 A del kit. La DualMCU ONE acepta hasta 18 V y lo baja a 5 V para todo lo demás.",
];

export interface Rule { n: string; title: string; text: string }
export const RULES: Rule[] = [
  { n: "1", title: "Nada se conecta con corriente", text: "Desenchufa el eliminador y el USB antes de poner o quitar cualquier cable." },
  { n: "2", title: "G con G, V con V, S con S", text: "G es tierra (negro o café), V es alimentación (rojo), S es la señal (amarillo, naranja o blanco). Si el módulo dice + y -, el + va a V." },
  { n: "3", title: "D0 y D1 no se tocan", text: "Son la comunicación entre el ESP32 y el RP2040. Si conectas algo ahí, la casa no responde." },
];

export const VALIDATE = [
  "De dónde toma su VCC el lector RFID RC522 (es de 3.3 V y se daña a 5 V).",
  "Si el jumper SEL de la Sensor Shield va puesto, es decir, si la fila V entrega 5 V hacia una placa con lógica de 3.3 V.",
  "El orden físico de la cadena de NeoPixel y la alimentación del puente H.",
];

/* ---------- Paso 0: firmware ---------- */
export const FIRMWARE = {
  intro: "La DualMCU ONE llega sin programa. Sin él no se mueve el servo, no enciende la pantalla y no puedes probar nada. Hazlo primero, con la placa suelta sobre la mesa.",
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
  check: "Para comprobar: conecta la OLED al Hub I2C, el Hub a la DualMCU y alimenta. La pantalla muestra el logo de UNIT y el mensaje de inicio de sensores.",
  ide: {
    title: "Prefiero compilarlo en Arduino IDE",
    boards: "Agrega los paquetes de placas de UNIT para RP2040 y ESP32; las ligas están en el README de la DualMCU ONE.",
    libsRp: ["ArduinoJson", "Adafruit AHT10", "Adafruit GFX Library", "Adafruit SSD1306", "Adafruit NeoPixel", "Adafruit PWM Servo Driver Library", "IRremote", "MFRC522"],
    libsEsp: ["ArduinoJson", "Async TCP", "ESP Async WebServer"],
    steps: [
      "ESP32: instala el plugin arduino-littlefs-upload (.vsix) en C:\\Users\\<usuario>\\.arduinoIDE\\plugins y reinicia el IDE.",
      "ESP32: abre software/ESP32/Smart_Home_App_ESP_COMV4, presiona Ctrl + Shift + P y elige \"Upload LittleFS to Pico/ESP8266/ESP32\". Después sube el programa.",
      "RP2040: abre software/RP2040/Smart_Home_RP_V1 y súbelo con la placa y el puerto del RP2040.",
    ],
  },
  buttons: "RP-RST y BOOT (junto al USB C) son del RP2040. FLASH y RST (abajo del ESP32) son del ESP32.",
};

/* ---------- Paso 1: servo ---------- */
export const SERVO = {
  intro: "Al arrancar, el programa del RP2040 manda el servo a 1500 µs: puerta cerrada. Si montas la puerta con el servo en otra posición, se atora y el servo se fuerza.",
  steps: [
    "Con todo desconectado, monta la Sensor Shield sobre la DualMCU ONE.",
    "Conecta el Hub I2C a la DualMCU con el cable Qwiic a Qwiic.",
    "Conecta el PCA9685 al Hub con un cable Qwiic a Dupont: GND, VCC, SDA y SCL a los pines del mismo nombre.",
    "Alimenta el PCA9685 desde la Shield: rojo de V a la bornera V+ y negro de G a la bornera GND.",
    "Conecta el servo al canal 0 del PCA9685: café a GND, rojo a V+ y naranja a PWM.",
    "Conecta el eliminador. El servo hace un movimiento corto y se queda quieto: esa es la puerta cerrada.",
    "Desconecta sin girar el eje. Ahora sí móntalo en su base y coloca el brazo con la puerta cerrada.",
  ],
  fail: "Si el servo no se mueve, falta el programa del RP2040 o el PCA9685 no tiene V+. Regresa al paso 0.",
};

/* ---------- Pasos 2 a 10 ---------- */
export interface BuildStep { n: string; panel: string; parts: string; screws: string; watch?: string; image: string }
export const ORDER_TIP = "Casi todo se fija igual: tornillo, módulo, tuerca (hace de separador), MDF, tuerca. Saca cada pieza de MDF de su marco solo cuando la uses. En esta parte solo atornillas; los cables se conectan todos juntos después.";
export const BUILD: BuildStep[] = [
  { n: "2", panel: "Base A y puerta", parts: "4 patitas de goma, puerta y servo ya centrado", screws: "4× M3x8 · 2× M2x8 · 2× M3x10", watch: "No gires el eje del servo.", image: "p2.jpg" },
  { n: "3", panel: "Pared C y panel J", parts: "Acrílico inferior, ancla impresa y NeoPixel 3", screws: "4× M3x8 · 2× M2.5 · 2× M3x6", watch: "La flecha del NeoPixel apunta hacia DOUT.", image: "p3.jpg" },
  { n: "4", panel: "Paredes H, I y G", parts: "Pantalla OLED y 4 llaves de MDF", screws: "4× M2x8", watch: "Aprieta la pantalla sin forzarla.", image: "p4.jpg" },
  { n: "5", panel: "Pared D", parts: "Encoder, RFID, buzzer y sensor de flama", screws: "9× M2.5x8 · 18 tuercas M2.5", watch: "El RC522 no debe tocar tornillos por abajo.", image: "p5.jpg" },
  { n: "6", panel: "Pared E", parts: "PIR con su soporte y botón táctil", screws: "2× M3x8 · 4× M2x8", image: "p6.jpg" },
  { n: "7", panel: "Panel F", parts: "Sensor de lluvia (2 partes), receptor IR, fotoresistor y puente H", screws: "M3x8 · M2x8 · M2.5x8 · M3x10", watch: "Une las dos partes del sensor de lluvia.", image: "p7.jpg" },
  { n: "8", panel: "Pared Q", parts: "DualMCU ONE en separadores, Hub I2C, PCA9685 y Shield encima", screws: "M3x6 · 2× M3x10 · 4× M2.5x8", watch: "Conecta el Qwiic DualMCU a Hub antes de poner la Shield.", image: "p8.jpg" },
  { n: "9", panel: "Planta baja", parts: "Une los pasos 2 a 8", screws: "4 llaves de MDF", watch: "La base entra a presión. Puedes quitar el panel F para pasar cables.", image: "p9.jpg" },
  { n: "10", panel: "Planta alta", parts: "AHT10 (M), 2 NeoPixel (P) y ventilador con motor DC (N)", screws: "2× M3x8 · 5× M2.5", watch: "La cara marcada N lleva el motor.", image: "p10.jpg" },
];

/* ---------- Pines ---------- */
export type Dest = "shield" | "hub" | "pca" | "hbridge";
export interface Wire { from: string; to: string; color: "s" | "v" | "g" | "sda" | "scl" | "o" }
export interface ModuleInfo {
  id: string;
  name: string;
  dest: Dest;
  rows: string[];            // filas de la Shield que ocupa (para resaltarlas)
  where: string;             // resumen corto
  wires: Wire[];
  gpio?: string;             // GPIO del RP2040 (de parametros.h)
  note?: string;
  danger?: string;
  diagram?: string;
}

export const MODULES: ModuleInfo[] = [
  { id: "ldr", name: "Fotoresistor KY-018", dest: "shield", rows: ["A0"], where: "Shield A0", gpio: "26 (PIN_FOTORRESISTOR)",
    wires: [{ from: "S", to: "A0 · S", color: "s" }, { from: "+", to: "A0 · V", color: "v" }, { from: "-", to: "A0 · G", color: "g" }] },
  { id: "enc", name: "Encoder KY-040", dest: "shield", rows: ["A1", "A2", "A3"], where: "Shield A1, A2, A3", gpio: "27, 28, 29 (PIN_ENCODER_A, _B, PIN_BOTON_ENCODER)",
    wires: [{ from: "CLK", to: "A1 · S", color: "s" }, { from: "DT", to: "A2 · S", color: "o" }, { from: "SW", to: "A3 · S", color: "sda" }, { from: "+", to: "A1 · V", color: "v" }, { from: "GND", to: "A1 · G", color: "g" }],
    note: "Si el menú gira al revés, CLK y DT están cambiados.", diagram: "encoder.png" },
  { id: "neo", name: "NeoPixel WS2812 ×3", dest: "shield", rows: ["A4"], where: "Shield A4 (cadena de 3)", gpio: "22 (PIN_NEO_PIXEL)",
    wires: [{ from: "DIN (LED 1)", to: "A4 · S", color: "s" }, { from: "+5V", to: "A4 · V", color: "v" }, { from: "GND", to: "A4 · G", color: "g" }, { from: "DOUT (LED 1)", to: "DIN (LED 2)", color: "s" }, { from: "DOUT (LED 2)", to: "DIN (LED 3)", color: "s" }],
    danger: "+5V y GND invertidos queman el LED en segundos.", diagram: "neopixel.png" },
  { id: "touch", name: "Botón táctil TTP223B", dest: "shield", rows: ["A5"], where: "Shield A5", gpio: "23 (PIN_BOTON_CAPACITIVO)",
    wires: [{ from: "I/O", to: "A5 · S", color: "s" }, { from: "VCC", to: "A5 · V", color: "v" }, { from: "GND", to: "A5 · G", color: "g" }] },
  { id: "buzzer", name: "Buzzer KY-006", dest: "shield", rows: ["D4"], where: "Shield D4", gpio: "9 (PIN_BUZZER)",
    wires: [{ from: "S", to: "D4 · S", color: "s" }, { from: "+", to: "D4 · V", color: "v" }, { from: "-", to: "D4 · G", color: "g" }] },
  { id: "rfid", name: "Lector RFID RC522", dest: "shield", rows: ["D5", "D10", "D11", "D12", "D13"], where: "Shield D10 a D13 y D5", gpio: "SS 17, RST 11, SPI0 16/18/19",
    wires: [{ from: "SDA", to: "D10 · S", color: "s" }, { from: "SCK", to: "D13 · S", color: "o" }, { from: "MOSI", to: "D11 · S", color: "sda" }, { from: "MISO", to: "D12 · S", color: "sda" }, { from: "RST", to: "D5 · S", color: "s" }, { from: "GND", to: "D10 · G", color: "g" }, { from: "3.3V", to: "3.3 V (por validar)", color: "v" }],
    danger: "Es de 3.3 V: su 3.3V nunca va a una fila V (5 V). IRQ queda libre.", diagram: "rfid.png" },
  { id: "pir", name: "Sensor de movimiento PIR HC-SR505", dest: "shield", rows: ["D6"], where: "Shield D6", gpio: "8 (PIN_PIR)",
    wires: [{ from: "OUT", to: "D6 · S", color: "s" }, { from: "+", to: "D6 · V", color: "v" }, { from: "-", to: "D6 · G", color: "g" }] },
  { id: "flame", name: "Sensor de flama KY-026", dest: "shield", rows: ["D7"], where: "Shield D7", gpio: "10 (PIN_FLAMA)",
    wires: [{ from: "DO", to: "D7 · S", color: "s" }, { from: "+", to: "D7 · V", color: "v" }, { from: "G", to: "D7 · G", color: "g" }], note: "AO no se usa." },
  { id: "rain", name: "Sensor de lluvia FC-37", dest: "shield", rows: ["D8"], where: "Shield D8", gpio: "2 (PIN_LLUVIA)",
    wires: [{ from: "DO", to: "D8 · S", color: "s" }, { from: "VCC", to: "D8 · V", color: "v" }, { from: "GND", to: "D8 · G", color: "g" }],
    note: "Son dos placas: la de pistas va al comparador con el cable de 2 vías, y solo el comparador va a la Shield. AO no se usa." },
  { id: "ir", name: "Receptor IR HX1838", dest: "shield", rows: ["D9"], where: "Shield D9", gpio: "3 (PIN_IR)",
    wires: [{ from: "S", to: "D9 · S", color: "s" }, { from: "+", to: "D9 · V", color: "v" }, { from: "-", to: "D9 · G", color: "g" }], note: "El control remoto usa una pila CR2025." },
  { id: "oled", name: "Pantalla OLED SSD1315", dest: "hub", rows: [], where: "Hub I2C, cualquier puerto",
    wires: [{ from: "GND", to: "GND", color: "g" }, { from: "VCC", to: "VCC", color: "v" }, { from: "SCL", to: "SCL", color: "scl" }, { from: "SDA", to: "SDA", color: "sda" }],
    note: "Conecta por nombre de pin, no por posición.", diagram: "hub.png" },
  { id: "aht", name: "Sensor AHT10", dest: "hub", rows: [], where: "Hub I2C, cualquier puerto",
    wires: [{ from: "GND", to: "GND", color: "g" }, { from: "VCC", to: "VCC", color: "v" }, { from: "SCL", to: "SCL", color: "scl" }, { from: "SDA", to: "SDA", color: "sda" }], diagram: "hub.png" },
  { id: "pca", name: "PCA9685", dest: "hub", rows: [], where: "Hub I2C + bornera V+ desde la Shield",
    wires: [{ from: "GND / VCC / SDA / SCL", to: "Hub I2C (Qwiic a Dupont)", color: "sda" }, { from: "V+ bornera", to: "Shield V", color: "v" }, { from: "GND bornera", to: "Shield G", color: "g" }],
    note: "Tiene dos alimentaciones: VCC para el chip (del Hub) y V+ para servo y puente H (de la Shield). Las dos se necesitan.", diagram: "hub.png" },
  { id: "servo", name: "Servo SG90", dest: "pca", rows: [], where: "PCA9685 canal 0",
    wires: [{ from: "naranja", to: "canal 0 · PWM", color: "o" }, { from: "rojo", to: "canal 0 · V+", color: "v" }, { from: "café", to: "canal 0 · GND", color: "g" }], diagram: "servo.png" },
  { id: "motor", name: "Puente H MX1508 + motor DC", dest: "hbridge", rows: [], where: "PCA9685 canales 1 y 2 → puente H → motor",
    wires: [{ from: "IN1", to: "canal 1 · PWM", color: "s" }, { from: "IN2", to: "canal 2 · PWM", color: "o" }, { from: "+", to: "V+", color: "v" }, { from: "-", to: "GND", color: "g" }, { from: "MOTOR A", to: "cables del motor", color: "s" }],
    danger: "El motor nunca va directo a la Shield ni al PCA9685. + y - invertidos queman el puente H y luego el motor.", diagram: "motor.png" },
];

export interface ShieldRow { pin: string; side: "a" | "d"; reserved?: string }
export const SHIELD_ROWS: ShieldRow[] = [
  ...["A0", "A1", "A2", "A3", "A4", "A5"].map((pin) => ({ pin, side: "a" as const })),
  { pin: "D0", side: "d", reserved: "ESP32 ↔ RP2040" }, { pin: "D1", side: "d", reserved: "ESP32 ↔ RP2040" },
  { pin: "D2", side: "d" }, { pin: "D3", side: "d" },
  ...["D4", "D5", "D6", "D7", "D8", "D9", "D10", "D11", "D12", "D13"].map((pin) => ({ pin, side: "d" as const })),
];

export const DELICATE = [
  { id: "motor", title: "Motor DC y puente H", image: "motor.png", points: ["El motor nunca va directo a la Shield ni al PCA9685.", "Del PCA9685 al puente H solo van dos señales: canal 1 a IN1 y canal 2 a IN2.", "+ y - del puente H invertidos queman el puente H y luego el motor."] },
  { id: "neo", title: "NeoPixel en cadena", image: "neopixel.png", points: ["La señal entra por DIN y sale por DOUT; la flecha marca el sentido.", "+5V a V y GND a G. Invertidos, el LED se quema en segundos.", "Si uno no enciende y los que siguen tampoco, la cadena está al revés."] },
  { id: "rfid", title: "Lector RFID RC522", image: "rfid.png", points: ["Es de 3.3 V. Su 3.3V nunca va a una fila V.", "7 cables hembra-hembra; IRQ queda libre."] },
  { id: "hub", title: "Hub I2C y cables Qwiic", image: "hub.png", points: ["El Qwiic solo entra en un sentido; no lo fuerces.", "En el Qwiic a Dupont, cada color va al pin con el mismo nombre. Cada módulo puede tener otro orden."] },
];

export const CHECKLIST = [
  "Todos los cables de 3 vías tienen el negro o café en G.",
  "Ningún cable está en D0 ni en D1.",
  "El motor solo está conectado al puente H.",
  "Los tres NeoPixel tienen +5V en V y GND en G, y la cadena va de DOUT a DIN.",
  "El RC522 no está alimentado desde una fila V.",
  "La bornera V+ del PCA9685 tiene rojo en V+ y negro en GND.",
  "La Shield entró derecha en la DualMCU, sin pines doblados.",
  "No hay pines sueltos ni tornillos tocando las placas por debajo.",
];

export const FIRST_TEST = [
  "Conecta el eliminador de 12 V.",
  "En unos segundos la OLED muestra el logo de UNIT y el mensaje de inicio de sensores.",
  "Prueba un módulo a la vez con el menú de la pantalla y el encoder: mano frente al PIR, tarjeta en el RFID, toque en el botón.",
  "Si algo huele a quemado, se calienta o la pantalla parpadea, desconecta y revisa el checklist.",
];

export const TROUBLE = [
  { what: "La pantalla no enciende", why: "Falta el programa del RP2040 o el Qwiic de la OLED está mal", fix: "Paso 0; revisa GND, VCC, SDA y SCL en el Qwiic a Dupont" },
  { what: "El servo no se mueve", why: "Falta V+ en la bornera del PCA9685 o no está en el canal 0", fix: "Revisa la bornera y el canal" },
  { what: "La puerta choca o no cierra", why: "El servo se montó sin centrar", fix: "Quita el brazo, repite el paso 1 y ponlo con la puerta cerrada" },
  { what: "El ventilador gira solo o no gira", why: "IN1 o IN2 conectados a V+ o GND, o motor fuera del puente H", fix: "Solo la fila PWM de los canales 1 y 2 va al puente H" },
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
#define PIN_IR 3                 // D9
#define PIN_PIR 8                // D6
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
