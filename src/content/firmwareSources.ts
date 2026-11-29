import { REPO, type ModuleId } from "./kit";

const REVISION = "a7d1444b8f8bc3f12bdb4fb517f63b9f678f605c";
const ROOT = `${import.meta.env.BASE_URL}codigo/`;
const RP = "software/RP2040/Smart_Home_RP_V1";
const ESP = "software/ESP32/Smart_Home_App_ESP_COMV4";

export const SOURCE_FILES = {
  rp2040: { name: "Smart_Home_RP_V1.ino", folder: RP, label: "RP2040" },
  rpPins: { name: "parametros.h", folder: RP, label: "Pines del RP2040" },
  esp32: { name: "Smart_Home_App_ESP_COMV4.ino", folder: ESP, label: "ESP32" },
  espPins: { name: "parameters.h", folder: ESP, label: "Parámetros del ESP32" },
};

export type SourceFile = keyof typeof SOURCE_FILES;
export type SourceRange = { label: string; file: SourceFile; start: number; end: number };

export const SOURCE_ZIP = `${ROOT}unit-smarthome-arduino.zip`;
export const SOURCE_LICENSE = `${ROOT}LICENSE.txt`;
export const sourceTextUrl = (file: SourceFile) => `${ROOT}${SOURCE_FILES[file].name}.txt`;
export const sourceGithubUrl = (file: SourceFile, range?: SourceRange) => {
  const { folder, name } = SOURCE_FILES[file];
  const anchor = range ? `#L${range.start}-L${range.end}` : "";
  return `${REPO}/blob/${REVISION}/${folder}/${name}${anchor}`;
};

const pins = (start: number, end = start): SourceRange => ({ label: "Pines", file: "rpPins", start, end });
const sketch = (label: string, start: number, end: number): SourceRange => ({ label, file: "rp2040", start, end });

export const MODULE_CODE: Record<ModuleId, SourceRange[]> = {
  ldr: [pins(112), sketch("Lectura analógica", 40, 44)],
  enc: [pins(81, 83), sketch("Lectura del encoder", 262, 297)],
  neo: [pins(500, 503), sketch("Control de color", 1148, 1157)],
  touch: [pins(74), sketch("Lectura del botón", 114, 124)],
  buzzer: [pins(128), sketch("Tono del timbre", 1103, 1118)],
  rfid: [pins(51, 53), sketch("Configuración SPI", 9, 12)],
  pir: [pins(104), sketch("Detección de movimiento", 858, 882)],
  flame: [pins(115), sketch("Lectura digital", 40, 44)],
  rain: [pins(71), sketch("Lectura digital", 40, 44)],
  ir: [pins(67), sketch("Recepción IR", 648, 681)],
  oled: [pins(422, 427), sketch("Inicio de la pantalla", 140, 146)],
  aht: [sketch("Temperatura y humedad", 569, 575)],
  pca: [pins(121, 123), sketch("Inicio del PWM", 152, 159)],
  servo: [sketch("Posición al encender", 152, 159), sketch("Control de la puerta", 254, 255)],
  motor: [sketch("Control del ventilador", 245, 253)],
};
