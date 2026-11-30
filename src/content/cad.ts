import type { ModuleId } from "./kit";

export const CAD_MODELS = [
  { id: "oled", label: "Pantalla OLED 0.96″", source: "https://uelectronics.com/producto/display-oled-azul-y-blanco-128x64-0-96-i2c-ssd1306/", back: "#componentes/oled" },
  { id: "dualmcu", label: "DualMCU ONE", source: "https://uelectronics.com/producto/unit-dualmcu-one-esp32-rp2040/", back: "#pines" },
  { id: "mx1508", label: "Puente H MX1508", source: "https://uelectronics.com/producto/doble-puente-h/", back: "#componentes/motor" },
  { id: "hub", label: "Hub I2C QW/ST · 5 puertos", source: "https://grabcad.com/library/unit-modulo-hub-i2c-1", back: "#pines" },
  { id: "pca9685", label: "Controlador PWM PCA9685", source: "https://uelectronics.com/producto/pca9685-16-canales-pwm-i2c-12-bit/", sourceLabel: "Ficha del módulo", back: "#componentes/pca" },
  { id: "rfid", label: "Lector RFID RC522", source: "https://grabcad.com/library/modulo-sensor-rfid-rc522-rf-ic-1", back: "#componentes/rfid" },
  { id: "tarjeta", label: "Tarjeta RFID", source: "https://grabcad.com/library/modulo-sensor-rfid-rc522-rf-ic-1", back: "#componentes/rfid" },
  { id: "llavero", label: "Llavero RFID", source: "https://grabcad.com/library/modulo-sensor-rfid-rc522-rf-ic-1", back: "#componentes/rfid" },
  // Casa completa desde bk/Ensamble.step con tools/convert-assembly.mjs. El STEP (95 MB) no se publica.
  { id: "casa", label: "Casa completa", source: "https://uelectronics.com/producto/unit-kit-smart-home-diy-unit-electronics/", sourceLabel: "Ficha del kit", back: "#paso/armado-8", noStep: true },
  // Sin STEP oficial: shield.glb es un modelo aproximado generado con tools/build-shield-glb.mjs.
  { id: "shield", label: "Sensor Shield V5.0", source: "https://uelectronics.com/producto/sensor-shield-v5-0-para-arduino-uno-r3/", sourceLabel: "Ficha UNIT Electronics", back: "#pines", noStep: true },
] as const;

export type CadModel = (typeof CAD_MODELS)[number] & { sourceLabel?: string; noStep?: boolean };
export type CadId = CadModel["id"];
export const COMPONENT_CAD: Partial<Record<ModuleId, CadId>> = {
  oled: "oled", motor: "mx1508", rfid: "rfid", pca: "pca9685",
};

export const SHIELD_REFERENCE = "https://uelectronics.com/producto/sensor-shield-v5-0-para-arduino-uno-r3/";
export const SHIELD_PINOUT = "https://uelectronics.com/wp-content/uploads/2026/02/AR5150-Sensor-Shield-V5-PINOUT-scaled.webp";
export const SHIELD_COMMUNITY_MODEL = "https://grabcad.com/library/sensor-shield-v5-0-1";

export const cadUrl = (file: string) => `${import.meta.env.BASE_URL}modelos/${file}`;
export const cadPreview = (id: CadId) => cadUrl(`${id}.webp`);
export const PCA9685_TOP = cadUrl("pca9685-top.webp");
