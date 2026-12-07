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

export const STARTER_PROGRAMS: Record<Platform, Program> = {
  rp2: starter("rp2"),
  esp32: starter("esp32"),
};

function starter(board: Platform): Program {
  return {
    id: `${board}/hola.py`,
    board,
    file: "hola.py",
    title: "Hola, Smart Home",
    about: "Cambia el mensaje o el número de vueltas. La salida aparece en la consola USB. Solo necesitas la placa con MicroPython y el cable USB.",
    code: 'mensaje = "Hola, Smart Home"\n\nfor vuelta in range(1, 4):\n    print(vuelta, mensaje)\n',
  };
}

const MODULE_PROGRAM: Record<ModuleId, string> = {
  ldr: "sensores.py", enc: "encoder.py", neo: "luces.py", touch: "timbre.py",
  buzzer: "timbre.py", rfid: "tarjetas.py", flame: "sensores.py",
  rain: "sensores.py", oled: "clima.py", aht: "clima.py",
  pca: "i2c.py", servo: "puerta.py", motor: "ventilador.py",
};

// Estas pruebas se pueden ejecutar con un solo módulo conectado.
const INDIVIDUAL_TESTS: Partial<Record<ModuleId, Pick<Program, "file" | "code" | "title">>> = {
  oled: {
    file: "prueba_oled.py",
    title: "Pantalla OLED",
    code: 'import casa\n\noled = casa.OLED()\noled.lineas("UNIT Smart Home", "Prueba OLED")\nprint("Busca Prueba OLED en la pantalla")\n',
  },
  aht: {
    file: "prueba_aht10.py",
    title: "Sensor AHT10",
    code: `import time
import casa

sensor = casa.AHT10()
while True:
    sensor.pedir()
    time.sleep_ms(100)
    lectura = sensor.leer()
    if lectura:
        print("Temperatura: %.1f C | Humedad: %.0f %%" % lectura)
    time.sleep(2)
`,
  },
  touch: {
    file: "prueba_toque.py",
    title: "Botón táctil",
    code: `import time
import casa

print("Toca y suelta el botón")
anterior = None
while True:
    toque = casa.hay_toque()
    if toque != anterior:
        print("Tocado" if toque else "Suelto")
        anterior = toque
    time.sleep_ms(50)
`,
  },
  buzzer: {
    file: "prueba_buzzer.py",
    title: "Buzzer",
    code: 'import casa\n\ncasa.Buzzer().tocar(((1319, 150), (1047, 250)))\nprint("Debiste oír dos tonos")\n',
  },
};

export function programForModule(module: ModuleId): Program {
  const original = PROGRAMS.find(({ id }) => id === `rp2040/${MODULE_PROGRAM[module]}`)!;
  const test = INDIVIDUAL_TESTS[module];
  return test ? { ...original, ...test, id: `rp2040/${test.file}`, about: "Prueba individual del módulo." } : original;
}

interface PracticeInstructions {
  needs: string;
  action: string;
  expected: string;
  change?: string;
}

export const PRACTICE_INSTRUCTIONS: Partial<Record<string, PracticeInstructions>> = {
  "hola.py": {
    needs: "La DualMCU ONE con MicroPython y un cable USB de datos.",
    action: "Conecta la placa y pulsa Ejecutar. Mira la consola.",
    expected: "Tres líneas numeradas del 1 al 3, cada una con «Hola, Smart Home».",
    change: "Cambia el texto entre comillas en la primera línea y vuelve a pulsar Ejecutar.",
  },
  "i2c.py": {
    needs: "El Hub conectado al RP2040 y al menos un módulo I2C.",
    action: "Ejecuta el escaneo con los módulos que tengas conectados.",
    expected: "La consola lista las direcciones detectadas. OLED 0x3C, AHT10 0x38 o PCA9685 0x40.",
  },
  "luces.py": {
    needs: "Los NeoPixel conectados en cadena, con 5 V regulados y tierra común.",
    action: "Ejecuta y observa las luces.",
    expected: "Cada foco pasa por rojo, verde y azul. La consola indica qué foco está probando.",
    change: "Cambia 500 por 1000 en time.sleep_ms para mantener cada color un segundo.",
  },
  "puerta.py": {
    needs: "El servo conectado a CH0 del PCA9685.",
    action: "Deja libre el recorrido de la puerta. Ejecuta y observa el servo.",
    expected: "El servo abre la puerta, espera tres segundos y vuelve a cerrarla.",
    change: "Cambia time.sleep(3) por time.sleep(1) para reducir la espera.",
  },
  "ventilador.py": {
    needs: "El motor conectado a MOTOR A del MX1508 y el kit alimentado con su eliminador.",
    action: "Deja libre la hélice y ejecuta.",
    expected: "La consola muestra valores del 20 al 100 %. El ventilador acelera y luego se detiene.",
  },
  "clima.py": {
    needs: "La OLED y el AHT10 conectados al Hub I2C.",
    action: "Ejecuta y observa la pantalla. Pulsa Detener al terminar.",
    expected: "La temperatura y la humedad se actualizan tanto en la OLED como en la consola.",
  },
  "sensores.py": {
    needs: "Al menos un sensor conectado al Shield adaptado.",
    action: "Ejecuta y actúa sobre el sensor instalado. Por ejemplo, cubre el fotoresistor con la mano.",
    expected: "La consola imprime lecturas cada medio segundo. Observa el dato de tu sensor y pulsa Detener al terminar.",
  },
  "encoder.py": {
    needs: "El encoder conectado a A1, A2 y A3.",
    action: "Ejecuta, gira el encoder y presiónalo.",
    expected: "CLK y DT cambian al girar. Al presionar aparece «Pulsado: True». Pulsa Detener al terminar.",
  },
  "timbre.py": {
    needs: "El botón táctil y el buzzer conectados al Shield.",
    action: "Ejecuta y toca el botón.",
    expected: "Suena el buzzer y aparece «Timbre» en la consola. Pulsa Detener al terminar.",
  },
  "tarjetas.py": {
    needs: "El lector RC522 alimentado a 3.3 V y una tarjeta o llavero del kit.",
    action: "Ejecuta y acerca la tarjeta al lector.",
    expected: "La consola muestra «UID» seguido del identificador. Pulsa Detener al terminar.",
  },
  "wifi.py": {
    needs: "El ESP32 con MicroPython y un cable USB de datos.",
    action: "Ejecuta cerca de una red Wi-Fi de 2,4 GHz.",
    expected: "La consola lista las redes detectadas con su canal y su intensidad de señal.",
  },
  "enlace.py": {
    needs: "El ESP32 conectado por USB y el RP2040 ejecutando Casa completa.",
    action: "Ejecuta para pedir el estado de la casa al RP2040.",
    expected: "La consola del ESP32 muestra la respuesta del RP2040.",
  },
  "prueba_oled.py": {
    needs: "La OLED conectada al Hub I2C.",
    action: "Ejecuta y mira la pantalla de la casa.",
    expected: "La OLED muestra «UNIT Smart Home» y «Prueba OLED».",
    change: "Sustituye «Prueba OLED» en oled.lineas por un texto de hasta 16 caracteres y vuelve a ejecutar.",
  },
  "prueba_aht10.py": {
    needs: "El AHT10 conectado al Hub I2C.",
    action: "Ejecuta y mira los valores durante unos segundos.",
    expected: "La consola muestra temperatura y humedad. Pulsa Detener al terminar.",
    change: "Cambia time.sleep(2) por time.sleep(4) para espaciar las lecturas.",
  },
  "prueba_toque.py": {
    needs: "El botón táctil conectado a A5.",
    action: "Ejecuta, toca el botón y suéltalo.",
    expected: "La consola alterna «Tocado» y «Suelto». Pulsa Detener al terminar.",
  },
  "prueba_buzzer.py": {
    needs: "El buzzer conectado a D4.",
    action: "Ejecuta y escucha el buzzer.",
    expected: "Se oyen dos tonos y aparece «Debiste oír dos tonos» en la consola.",
  },
};
