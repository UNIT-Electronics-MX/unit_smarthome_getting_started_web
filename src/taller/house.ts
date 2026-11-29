import type { PartKey } from "@/content/partImages";
import { D, W, type Box, type FaceId, type View } from "./iso";

/**
 * La casa por piezas. Cada pieza aparece en el paso de montaje del manual (2 a 11).
 * Medidas aproximadas en cm, proporcionadas al render oficial: no es un plano de corte.
 */

export type Pick = PartKey;

export type Decal = { face: FaceId; x: number; y: number; w: number; h: number; pick?: Pick } & (
  | { kind: "board"; part: PartKey }
  | { kind: "letter"; text: string }
  | { kind: "window"; cols: number; rows: number; arch?: boolean }
  | { kind: "door" }
  | { kind: "fan" }
  | { kind: "qwiic" }
  | { kind: "slots" }
);

export interface Piece {
  id: string;
  label: string;
  /** Paso de montaje en el que se coloca. */
  step: number;
  box: Box;
  color: string;
  pick?: Pick;
  decals?: Decal[];
  /** Subconjunto armado aparte: flota `dz` cm sobre su sitio hasta el paso `until`. */
  float?: { until: number; dz: number };
}

export const MDF = "#d8b386";
const ACRYLIC = "#c9d3dc";
const RUBBER = "#2b2d33";
const PRINTED = "#9aa3ad";

const B = 0.6;   // grueso de la base
const H = 11.6;  // altura de la planta baja
const T = 0.4;   // grueso de pared
const R = H + 0.5; // cara superior del panel F
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box => ({ x0, y0, z0, x1, y1, z1 });

export const PIECES: Piece[] = [
  /* 2 · Base A y puerta */
  { id: "baseA", label: "Base A", step: 2, color: MDF, box: box(0, 0, 0, W, D, B), decals: [{ face: "+y", kind: "letter", text: "A", x: 18.6, y: 0.05, w: 0.8, h: 0.5 }] },
  ...[[0.6, 0.6], [W - 2, 0.6], [0.6, D - 2], [W - 2, D - 2]].map(([x, y], i): Piece => (
    { id: `pata${i}`, label: "Patita de goma", step: 2, color: RUBBER, box: box(x!, y!, -0.7, x! + 1.4, y! + 1.4, 0) }
  )),
  { id: "puerta", label: "Puerta", step: 2, color: ACRYLIC, box: box(1.2, D - T, B, 5.4, D - 0.1, 9.2), decals: [{ face: "+y", kind: "door", x: 0, y: 0, w: 4.2, h: 8.6 }] },
  { id: "servo", label: "Servo SG90", step: 2, color: "#2f6fd6", pick: "servo", box: box(5.6, D - 2.8, 6.4, 7.8, D - 0.6, 9.0),
    decals: [{ face: "+z", kind: "board", part: "servo", x: 0, y: 0, w: 2.2, h: 2.2, pick: "servo" }] },

  /* 3 · Pared C y panel J */
  { id: "paredC1", label: "Pared C", step: 3, color: MDF, box: box(0, D - T, B, 1.2, D, H) },
  { id: "paredC2", label: "Pared C", step: 3, color: MDF, box: box(1.2, D - T, 9.2, 5.4, D, H) },
  { id: "paredC3", label: "Pared C", step: 3, color: MDF, box: box(5.4, D - T, B, W, D, H), decals: [
    { face: "+y", kind: "window", cols: 3, rows: 2, x: 6.2, y: 6.4, w: 6.4, h: 4.2 },
    { face: "+y", kind: "letter", text: "C", x: 1.4, y: 3.6, w: 1, h: 1.2 },
    { face: "+y", kind: "slots", x: 0.6, y: 0.6, w: 13.4, h: 9.8 },
  ] },
  { id: "ancla", label: "Ancla impresa", step: 3, color: PRINTED, box: box(2.4, D, 8.2, 3.4, D + 1.4, 9.0) },
  { id: "panelJ", label: "Panel J", step: 3, color: MDF, box: box(0.4, D, 9.0, 5.2, D + 2.6, 9.4), decals: [
    { face: "+z", kind: "board", part: "neo", x: 1.3, y: 0.4, w: 2.2, h: 1.8, pick: "neo" },
  ] },

  /* 4 · Paredes H, I y base G (caja de la pantalla) */
  { id: "cajaOled", label: "Paredes H, I y G", step: 4, color: MDF, box: box(9.6, D, 6.0, 16.6, D + 2.8, 10.6), decals: [
    { face: "+y", kind: "board", part: "oled", x: 1.4, y: 0.8, w: 4.2, h: 2.6, pick: "oled" },
    { face: "+y", kind: "letter", text: "I", x: 6.1, y: 3.4, w: 0.6, h: 0.9 },
    { face: "+x", kind: "letter", text: "H", x: 0.9, y: 0.6, w: 1, h: 1.1 },
  ] },

  /* 5 · Pared D */
  { id: "paredD", label: "Pared D", step: 5, color: MDF, box: box(W - T, 0, B, W, D - T, H), decals: [
    { face: "+x", kind: "board", part: "buzzer", x: 0.9, y: 1.0, w: 2.8, h: 2.8, pick: "buzzer" },
    { face: "+x", kind: "board", part: "rfid", x: 4.4, y: 1.2, w: 7.0, h: 5.2, pick: "rfid" },
    { face: "+x", kind: "board", part: "enc", x: 0.9, y: 5.0, w: 2.8, h: 3.6, pick: "enc" },
    { face: "+x", kind: "board", part: "flame", x: 12.0, y: -3.2, w: 2.4, h: 4.6, pick: "flame" },
    { face: "+x", kind: "letter", text: "D", x: 12.6, y: 7.6, w: 1.2, h: 1.4 },
  ] },

  /* 6 · Pared E (lado izquierdo; se ve con la casa girada) */
  { id: "paredE", label: "Pared E", step: 6, color: MDF, box: box(0, 0, B, T, D - T, H), decals: [
    { face: "-x", kind: "board", part: "pir", x: 2.6, y: 1.6, w: 3.4, h: 3.4, pick: "pir" },
    { face: "-x", kind: "board", part: "touch", x: 8.6, y: 2.2, w: 2.6, h: 2.6, pick: "touch" },
    { face: "-x", kind: "letter", text: "E", x: 1.4, y: 8.2, w: 1.1, h: 1.4 },
  ] },

  /* 7 · Panel F (techo de la planta baja, con sensores exteriores) */
  { id: "panelF", label: "Panel F", step: 7, color: MDF, box: box(-0.5, -0.5, H, W + 0.5, D + 0.5, R), float: { until: 9, dz: 7 }, decals: [
    { face: "+z", kind: "board", part: "plate", x: 7.0, y: 8.2, w: 6.6, h: 5.6, pick: "rain" },
    { face: "+z", kind: "board", part: "rain", x: 14.2, y: 4.2, w: 3.2, h: 2.4, pick: "rain" },
    { face: "+z", kind: "board", part: "ir", x: 14.6, y: 7.6, w: 2.2, h: 2.4, pick: "ir" },
    { face: "+z", kind: "board", part: "ldr", x: 18.0, y: 3.2, w: 2.0, h: 2.6, pick: "ldr" },
    { face: "+z", kind: "slots", x: 1, y: 1, w: W - 1, h: D - 1 },
  ] },
  { id: "puenteH", label: "Puente H MX1508", step: 7, color: "#c62828", pick: "motor", box: box(12.6, 9.2, H - 0.3, 15.4, 11.6, H), float: { until: 9, dz: 7 } },

  /* 8 · Pared Q (electrónica, mira hacia atrás) */
  { id: "paredQ", label: "Pared Q", step: 8, color: MDF, box: box(1.6, 2.6, B, W - 1.6, 3.0, H), decals: [
    { face: "-y", kind: "board", part: "dualmcu", x: 4.1, y: 3.8, w: 8.1, h: 6.5, pick: "dualmcu" },
    { face: "-y", kind: "board", part: "shield", x: 5.5, y: 4.05, w: 6.6, h: 6.2, pick: "shield" },
    { face: "-y", kind: "board", part: "hub", x: 12.4, y: 5.9, w: 3.8, h: 1.9, pick: "hub" },
    { face: "-y", kind: "board", part: "pca", x: 7.4, y: 0.3, w: 7.4, h: 3.25, pick: "pca" },
    { face: "-y", kind: "qwiic", x: 12.0, y: 4.9, w: 1.3, h: 1.7 },
  ] },

  /* 10 · Planta alta: paredes L, M, N, O, P y ventilador */
  { id: "altaBox", label: "Planta alta", step: 10, color: MDF, box: box(3, 3, R, 12, 10, R + 5.8), float: { until: 11, dz: 6 }, decals: [
    { face: "+y", kind: "window", cols: 4, rows: 2, arch: true, x: 2.6, y: 1.2, w: 5.4, h: 3.6 },
    { face: "+y", kind: "board", part: "neo", x: 0.4, y: 1.2, w: 1.8, h: 1.6, pick: "neo" },
    { face: "+y", kind: "letter", text: "P", x: 0.6, y: 3.6, w: 0.9, h: 1.2 },
    { face: "+x", kind: "board", part: "aht", x: 1.6, y: 1.2, w: 2.6, h: 2.4, pick: "aht" },
    { face: "+x", kind: "board", part: "neo", x: 4.6, y: 1.2, w: 1.8, h: 1.6, pick: "neo" },
    { face: "+x", kind: "letter", text: "M", x: 2.4, y: 4.2, w: 1, h: 1.2 },
  ] },
  { id: "altaTecho", label: "Techo N", step: 10, color: MDF, box: box(2.5, 2.5, R + 5.8, 12.5, 10.5, R + 6.3), float: { until: 11, dz: 6 }, decals: [
    { face: "+z", kind: "letter", text: "N", x: 1.2, y: 1.0, w: 1.2, h: 1.4 },
    { face: "+z", kind: "slots", x: 0.6, y: 0.6, w: 8.8, h: 6.8 },
  ] },
  { id: "motor", label: "Motor DC con hélice", step: 10, color: "#b9c0c9", pick: "motor", box: box(8.4, 5.2, R + 6.3, 10.8, 7.6, R + 8.2), float: { until: 11, dz: 6 },
    decals: [{ face: "+x", kind: "fan", x: -2.6, y: -3.6, w: 7.6, h: 7.6, pick: "motor" }] },

  /* 11 · Panel trasero B */
  { id: "panelB", label: "Panel trasero B", step: 11, color: MDF, box: box(T, 0, B, W - T, T, H), decals: [
    { face: "-y", kind: "letter", text: "B", x: 9, y: 4.6, w: 1.2, h: 1.4 },
    { face: "-y", kind: "slots", x: 0.8, y: 0.8, w: 17.4, h: 9.4 },
  ] },
];

/** Vista con la que se presenta cada paso de montaje. */
export const STEP_VIEW: Record<number, View> = { 6: "back", 8: "back", 11: "back" };

