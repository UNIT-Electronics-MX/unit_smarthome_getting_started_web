import { cadPreview, COMPONENT_CAD, type CadId } from "./cad";
import { img, type ModuleId } from "./kit";

export type PartKey = ModuleId | "hub" | "shield" | "plate" | "dcmotor" | "dualmcu";

const PHOTOS: Partial<Record<PartKey, string>> = {
  ldr: "photoresistor", enc: "encoder", neo: "neopixel", touch: "button",
  buzzer: "buzzer", pir: "pir", flame: "flame", rain: "rain", ir: "ir",
  aht: "temp_hum", pca: "pca9685", servo: "sg90", shield: "shield",
  dcmotor: "dcmotor_propeller",
};

const CAD: Partial<Record<PartKey, CadId>> = { ...COMPONENT_CAD, dualmcu: "dualmcu", hub: "hub" };

export function partImage(part: PartKey) {
  const cad = CAD[part];
  if (cad) return { src: cadPreview(cad), kind: "cad" } as const;

  const photo = PHOTOS[part];
  if (photo) return { src: img(`componentes/${photo}.webp`), kind: "photo" } as const;
}
