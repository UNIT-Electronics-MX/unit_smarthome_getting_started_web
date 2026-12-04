import type { ModuleId } from "@/content/kit";
import type { Platform } from "./repl";

// Los ejemplos y las bibliotecas se empaquetan desde sus carpetas de origen.
const SOURCES = import.meta.glob<string>("../../../examples/micropython/*/*.py", { query: "?raw", import: "default", eager: true });

const LIBRARY_SOURCES = import.meta.glob<string>("../../../libraries/micropython/rp2040/*.py", { query: "?raw", import: "default", eager: true });

export interface Program {
  id: string;
  board: Platform;
  file: string;
  title: string;
  about: string;
  code: string;
}

const program = (board: Platform, file: string, title: string, about: string): Program => {
  const id = `${board === "rp2" ? "rp2040" : "esp32"}/${file}`;
  return { id, board, file, title, about, code: SOURCES[`../../../examples/micropython/${id}`]! };
};

const library = (file: string, title: string, about: string): Program => ({
  id: `rp2040/${file}`,
  board: "rp2",
  file,
  title,
  about,
  code: LIBRARY_SOURCES[`../../../libraries/micropython/rp2040/${file}`]!,
});

const DRIVERS = [
  library("ssd1306.py", "OLED SSD1306", "Pantalla 128 × 64 en el bus I²C, dirección 0x3C."),
  library("pca9685.py", "PWM PCA9685", "Controla el servo y el ventilador por I²C, dirección 0x40."),
  library("rc522.py", "RFID RC522", "Lee el UID de tarjetas compatibles por SPI."),
  library("aht10.py", "Clima AHT10", "Lee temperatura y humedad por I²C, dirección 0x38."),
];

export const LIBRARY = library("casa.py", "Biblioteca de la casa", "Conecta los controladores a los pines del kit. Se copia con las demos.");

export const LIBRARIES = [...DRIVERS, LIBRARY];

export const PROGRAMS: Program[] = [
  program("rp2", "main.py", "Casa completa", "Arranca sola al encender la placa y responde a «Control de la casa» y a las pruebas de armado."),
  program("rp2", "i2c.py", "Buscar módulos", "Lista lo que está conectado al Hub I2C."),
  program("rp2", "luces.py", "Luces", "Prueba los tres focos NeoPixel."),
  program("rp2", "puerta.py", "Puerta", "Abre y cierra el servo."),
  program("rp2", "ventilador.py", "Ventilador", "Sube la velocidad del motor. Conecta antes la alimentación del kit."),
  program("rp2", "clima.py", "Clima", "Muestra temperatura y humedad en la OLED."),
  program("rp2", "sensores.py", "Sensores", "Lee luz, flama, lluvia y toque."),
  program("rp2", "encoder.py", "Encoder", "Muestra los cambios de CLK, DT y del pulsador en la consola."),
  program("rp2", "timbre.py", "Timbre", "Suena al tocar el sensor de la entrada."),
  program("rp2", "tarjetas.py", "Tarjetas RFID", "Muestra el código de cada tarjeta."),
  program("esp32", "main.py", "Control por Wi-Fi", "Enlaza «Control de la casa» con el RP2040. Escribe tu red en WIFI_SSID y WIFI_CLAVE antes de copiarlo."),
  program("esp32", "wifi.py", "Buscar redes", "Lista las redes Wi-Fi de 2,4 GHz."),
  program("esp32", "enlace.py", "Enlace con el RP2040", "Pide el estado de la casa por la UART interna."),
];

const MODULE_PROGRAM: Record<ModuleId, string> = {
  ldr: "sensores.py", enc: "encoder.py", neo: "luces.py", touch: "timbre.py",
  buzzer: "timbre.py", rfid: "tarjetas.py", flame: "sensores.py",
  rain: "sensores.py", oled: "clima.py", aht: "clima.py",
  pca: "i2c.py", servo: "puerta.py", motor: "ventilador.py",
};

export function programForModule(module: ModuleId): Program {
  return PROGRAMS.find(({ id }) => id === `rp2040/${MODULE_PROGRAM[module]}`)!;
}
