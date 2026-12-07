/**
 * Qué nodos de public/modelos/casa.glb (exportado de bk/Ensamble.step) se montan en cada paso.
 * Las rutas siguen el árbol del ensamble sin el sufijo de instancia (":1"), por ejemplo
 * "Tornilleria/D" o "Electronica/C, I, J - Electronica/SMT0542 - Modulo Neopixel".
 * Una regla aplica al nodo y a todo lo que cuelga de él.
 */
export const CASA_STEP_PARTS: Record<number, readonly string[]> = {
  2: [
    "MDF/MDF- A - Base", "Electronica/A - Electronica", "Tornilleria/A", "Cableado/A - Cableado",
    "Impresion3D/BaseSG90", "Impresion3D/PuertaV2", "Impresion3D/Regaton",
  ],
  3: [
    "MDF/MDF- C - Frente", "Tornilleria/C", "Acrilico/AcVentanaInferior", "Impresion3D/MontajeTechitoV2",
  ],
  4: [
    "MDF/MDF - G - Balcon-Base", "MDF/MDF - H - Balcon-Lateral", "MDF/MDF - I - Balcon-Frente",
    "Tornilleria/G", "Tornilleria/H", "Tornilleria/I",
    "Electronica/C, I, J - Electronica/AR0452 - Display Oled Azul 128x64 0.96\" I2C SSD1306", "Cableado/C - Cableado",
  ],
  5: ["MDF/MDF- D - Lateral-Der", "Electronica/D - Electronica", "Tornilleria/D", "Cableado/D - Cableado"],
  6: ["MDF/MDF- E - Lateral-Izq", "Electronica/E - Electronica", "Tornilleria/E", "Cableado/E - Cableado"],
  7: ["MDF/MDF - F - Techo", "Electronica/F - Electronica", "Tornilleria/F", "Cableado/F - Cableado"],
  8: ["MDF/MDF - Q - ParedIntermedia", "Electronica/Q - Electronica", "Tornilleria/Q", "Cableado/HUB I2C", "Cableado/PCA96857"],
  10: [
    "MDF/MDF - L - CS-Izq", "MDF/MDF - M - CS-Der", "MDF/MDF - N - CS-Techo", "MDF/MDF - O - CS-Frente", "MDF/MDF - P - CS-Atras",
    "Tornilleria/L", "Tornilleria/M", "Tornilleria/N", "Tornilleria/O", "Tornilleria/P",
    "Electronica/M, N, P - Electronica", "Acrilico/AcVentanaSuperior", "Impresion3D/MontajeMotorDC", "Plastico/Turbina",
    "Cableado/Neopixel", "Cableado/MotorDC", "Cableado/Temperatura y Humedad",
  ],
  11: ["MDF/MDF- B - Atras", "MDF/Llaves", "Tornilleria/B"],
  12: ["MDF/MDF - J - TechoEntrada", "Tornilleria/J", "Electronica/C, I, J - Electronica/SMT0542 - Modulo Neopixel"],
};

/** Geometría de referencia y módulos reservados para futuras versiones. */
export const CASA_HIDDEN = [
  "Planos de corte",
  "Electronica/E - Electronica/AR1533 - HC-SR505 Mini Sensor de Movimiento PIR",
  "Cableado/E - Cableado/PIR",
  "Impresion3D/MontajePIR",
  "Tornilleria/E/Tornillo de cabeza plana ranurada DIN 84 - M3 x 8 Acero 4.6 Normal",
  "Tornilleria/E/Tuerca fina hexagonal DIN 439-2 - M3 x 0.5 Acero 6 Normal",
  "Electronica/F - Electronica/AR0831 - Sensor IR HX1838 con Control Inalambrico",
  "Cableado/F - Cableado/Infrarrojo",
  "Tornilleria/F/Tornillo de cabeza plana ranurada DIN 84 - M2 x 8 Acero 4.6 Normal",
  "Tornilleria/F/Tuerca fina hexagonal DIN 439-2 - M2 x 0.4 Acero 6 Normal",
];

/** Normaliza un nombre de nodo del GLB: quita el sufijo de instancia y espacios sobrantes. */
export const casaSegment = (name: string) => name.replace(/:\d+$/, "").trim();

/** Paso en que se monta la ruta dada, o undefined si ninguna regla la cubre. */
export function casaStepOf(path: string): number | undefined {
  for (const [step, rules] of Object.entries(CASA_STEP_PARTS)) {
    if (rules.some((rule) => path === rule || path.startsWith(`${rule}/`))) return Number(step);
  }
  return undefined;
}

/** Nodos de cada pieza del kit (módulo y su cable) para resaltarla y acercar la cámara. */
export const CASA_PART_NODES: Record<string, readonly string[]> = {
  servo: ["Electronica/A - Electronica/AR0071 - Servomotor SG90 RC 9g", "Cableado/A - Cableado/Servo"],
  neo: [
    "Electronica/C, I, J - Electronica/SMT0542 - Modulo Neopixel", "Electronica/M, N, P - Electronica/SMT0542 - Modulo Neopixel",
    "Electronica/M, N, P - Electronica/PinesNeoPixel", "Cableado/Neopixel",
  ],
  oled: ["Electronica/C, I, J - Electronica/AR0452 - Display Oled Azul 128x64 0.96\" I2C SSD1306", "Cableado/C - Cableado/Display"],
  buzzer: ["Electronica/D - Electronica/AR0026 - Buzzer Pasivo KY-006", "Cableado/D - Cableado/Buzzer"],
  flame: ["Electronica/D - Electronica/AR0044 - Sensor de Flama KY-026", "Cableado/D - Cableado/Flama"],
  enc: ["Electronica/D - Electronica/AR0056 - Encoder Rotativo KY-040", "Cableado/D - Cableado/Encoder"],
  rfid: ["Electronica/D - Electronica/AR0069 - RC522 Módulo RFID Lectura y Escritura v1", "Cableado/D - Cableado/RFID"],
  touch: ["Electronica/E - Electronica/AR0326 - TTP223B Botón Táctil CapacitivoB", "Cableado/E - Cableado/BotonCapacitivo"],
  ldr: ["Electronica/F - Electronica/AR0036 - Sensor Foto Resistor KY-018", "Cableado/F - Cableado/Fotorresistor"],
  rain: ["Electronica/F - Electronica/AR0394 - FC-37 Sensor de Lluvia para Arduino", "Cableado/F - Cableado/Lluvia"],
  motor: [
    "Electronica/F - Electronica/AR0398 - Doble Puente H Mx1508", "Electronica/M, N, P - Electronica/AR4592 - Motor con Hélice de 72mm v1",
    "Cableado/MotorDC",
  ],
  aht: ["Electronica/M, N, P - Electronica/AR3107 - AHT10 Sensor de Temperatura y Humedad I2C", "Cableado/Temperatura y Humedad"],
  pca: ["Electronica/Q - Electronica/SMT0543 - PCA9685 16CH", "Cableado/PCA96857"],
  dualmcu: ["Electronica/Q - Electronica/AR4352 - UNIT DualMCU ONE ESP32 + RP2040"],
  hub: ["Electronica/Q - Electronica/AR3678 - UNIT Módulo Hub I2C QW/ST 5 Puertos", "Cableado/HUB I2C"],
  shield: ["Electronica/Q - Electronica/SMT0544 - Sensor Shield V5"],
};

/** Todos los pasos con piezas en la casa, para mostrarla completa. */
export const CASA_ALL_STEPS = Object.keys(CASA_STEP_PARTS).map(Number);

/** ¿La ruta cae dentro de alguna de las reglas? */
export const casaMatches = (path: string, rules: readonly string[]) =>
  rules.some((rule) => path === rule || path.startsWith(`${rule}/`));
