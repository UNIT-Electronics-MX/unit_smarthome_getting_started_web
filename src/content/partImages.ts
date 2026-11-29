import { cadPreview, COMPONENT_CAD, type CadId } from "./cad";
import { img, type ModuleId } from "./kit";

export type PartKey = ModuleId | "hub" | "shield" | "plate" | "dcmotor" | "dualmcu";

const PHOTOS: Partial<Record<PartKey, string>> = {
  ldr: "photoresistor", enc: "encoder", neo: "neopixel", touch: "button",
  buzzer: "buzzer", pir: "pir", flame: "flame", rain: "rain", ir: "ir",
  aht: "temp_hum", pca: "pca9685", servo: "sg90", shield: "shield",
  oled: "oled", rfid: "rfid", motor: "mx1508", dcmotor: "dcmotor_propeller",
  dualmcu: "dualmcu", hub: "hub",
};

const CAD: Partial<Record<PartKey, CadId>> = { ...COMPONENT_CAD, dualmcu: "dualmcu", hub: "hub" };

export function partPhoto(part: PartKey) {
  const photo = PHOTOS[part];
  return photo && img(`componentes/${photo}.webp`);
}

export function partImage(part: PartKey) {
  const cad = CAD[part];
  if (cad) return { src: cadPreview(cad), kind: "cad" } as const;

  const photo = partPhoto(part);
  if (photo) return { src: photo, kind: "photo" } as const;
}
