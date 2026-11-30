// Genera public/modelos/shield.glb: modelo aproximado del Sensor Shield V5.0 (AR5150).
// No hay STEP oficial; la geometría sigue la ficha de UNIT (54 × 58 mm) y el pinout publicado.
// Uso: node tools/build-shield-glb.mjs          → shield.glb
//      node tools/build-shield-glb.mjs --3v3    → shield-3v3.glb (pin 5V cortado y puente a 3V3, paso 3 del taller)
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Document, NodeIO } from "@gltf-transform/core";

const project = fileURLToPath(new URL("../", import.meta.url));
const MOD = process.argv.includes("--3v3");
const out = resolve(project, `public/modelos/${MOD ? "shield-3v3" : "shield"}.glb`);

// Coordenadas de diseño en "px" (8 px = 1 mm), mismas que el SVG del paso 3.
const MM = 1 / 8;
const OX = 40, OZ = 40;
const W = 432 * MM, D = 464 * MM; // 54 × 58 mm
const PCB = 1.6;

const parts = new Map();
const MATERIALS = {
  pcb: { color: "#125a9c", rough: 0.6 },
  black: { color: "#151515", rough: 0.7 },
  hole: { color: "#3a3a3a", rough: 0.9 },
  red: { color: "#d8342c", rough: 0.6 },
  white: { color: "#eeeeee", rough: 0.6 },
  yellow: { color: "#f2c21b", rough: 0.6 },
  gold: { color: "#d4b06a", rough: 0.3, metal: 0.9 },
  terminal: { color: "#1f6fd1", rough: 0.5 },
  screw: { color: "#b9c3cc", rough: 0.35, metal: 0.8 },
  button: { color: "#d9d9d9", rough: 0.6 },
  buttonCap: { color: "#d8342c", rough: 0.4 },
  led: { color: "#fafafa", rough: 0.3 },
  jumper: { color: "#1fb36b", rough: 0.45 },
  cut: { color: "#e5372c", rough: 0.5 },
};

/** Caja en mm: x/z son esquina en px de diseño, w/d tamaño en px, y0/h en mm. */
function box(mat, x, z, w, d, y0, h) {
  const x0 = (x - OX) * MM - W / 2, x1 = x0 + w * MM;
  const z0 = (z - OZ) * MM - D / 2, z1 = z0 + d * MM;
  const y1 = y0 + h;
  const g = parts.get(mat) ?? { p: [], n: [], i: [] };
  parts.set(mat, g);
  const faces = [
    [[1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]],
    [[-1, 0, 0], [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]]],
    [[0, 1, 0], [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]],
    [[0, -1, 0], [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]]],
    [[0, 0, 1], [[x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1]]],
    [[0, 0, -1], [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]]],
  ];
  for (const [normal, quad] of faces) {
    const base = g.p.length / 3;
    for (const v of quad) { g.p.push(...v); g.n.push(...normal); }
    g.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}
const centered = (mat, cx, cz, size, y0, h) => box(mat, cx - size / 2, cz - size / 2, size, size, y0, h);

// PCB con el contorno escalonado del Arduino UNO.
box("pcb", 40, 58, 432, 428, 0, PCB);
box("pcb", 40, 40, 364, 18, 0, PCB);
box("pcb", 118, 486, 354, 18, 0, PCB);

/** Header hembra con pines macho por debajo, como los que encajan en la DualMCU ONE. */
function female(x, z, n, horiz = false, pitch = 20, legs = true, noLeg = -1) {
  const [w, d] = horiz ? [n * pitch, 16] : [16, n * pitch];
  box("black", x, z, w, d, PCB, 8.5);
  for (let i = 0; i < n; i++) {
    const cx = horiz ? x + pitch / 2 + i * pitch : x + 8;
    const cz = horiz ? z + 8 : z + pitch / 2 + i * pitch;
    centered("hole", cx, cz, 7, PCB + 8.5, 0.05);
    if (legs && i !== noLeg) centered("gold", cx, cz, 5, -6, 6);
  }
}
/** Pin macho con su base de plástico de color. */
function male(cx, cz, plastic) {
  centered(plastic, cx, cz, 16, PCB, 2.5);
  centered("gold", cx, cz, 5, PCB + 2.5, 6);
}

// Headers de la orilla (van a la DualMCU ONE).
female(42, 82, 8); female(42, 252, 10);
// Header POWER: Vin, GND, GND, 5V, 3V3, RESET, EX/A7, EX/A6 (el 5V es el índice 3).
female(448, 100, 6); female(448, 236, 8, false, 20, true, MOD ? 3 : -1);
if (MOD) {
  const [z5, z3] = [236 + 10 + 3 * 20, 236 + 10 + 4 * 20];
  // Corte: el pin 5V ya no baja a la DualMCU ONE; queda un muñón y una marca roja bajo la placa.
  centered("gold", 456, z5, 5, -1, 1);
  centered("cut", 456, z5, 14, -1.3, 0.3);
  // Puente por arriba del Shield, del 5V al 3V3, pegado al costado del header.
  const top = PCB + 8.5;
  box("jumper", 466, z5 - 3, 6, 6, PCB, top + 2 - PCB);
  box("jumper", 466, z3 - 3, 6, 6, PCB, top + 2 - PCB);
  box("jumper", 466, z5 - 3, 6, z3 - z5 + 6, top + 2, 1.4);
}
// Bluetooth y APC220 (sin patas hacia abajo).
female(234, 44, 6, true, 20, false); female(234, 80, 6, true, 20, false);

// Filas G V S digitales (D0–D13, A6, A7).
for (let b = 0; b < 4; b++) for (let r = 0; r < 4; r++) {
  const z = 100 + b * 88 + r * 18;
  male(110, z, "black"); male(128, z, "red"); male(146, z, "white");
}
// Filas G V S analógicas A0–A5.
for (let i = 0; i < 6; i++) {
  const z = 140 + 18 * i;
  male(254, z, "black"); male(272, z, "red"); male(290, z, "white");
}
// Conectores amarillos: SD, URF, COM, IIC.
for (let i = 0; i < 6; i++) male(214, 140 + 18 * i, "yellow");
for (const x of [214, 262, 310]) for (let i = 0; i < 4; i++) male(x, 290 + 18 * i, "yellow");

// Botón de reset.
box("button", 282, 420, 36, 36, PCB, 3.5);
centered("buttonCap", 300, 438, 20, PCB + 3.5, 1.2);
// LEDs L y ON.
box("led", 104, 458, 8, 12, PCB, 0.8);
box("led", 120, 458, 8, 12, PCB, 0.8);
// Bornera 5V / GND.
box("terminal", 350, 430, 92, 56, PCB, 10);
for (const cx of [373, 419]) {
  centered("screw", cx, 458, 22, PCB + 10, 0.4);
  box("black", cx - 9, 456, 18, 4, PCB + 10.4, 0.3);
}

const doc = new Document();
const buffer = doc.createBuffer();
const mesh = doc.createMesh("SensorShieldV5");
const hex = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
for (const [name, g] of parts) {
  const m = MATERIALS[name];
  const material = doc.createMaterial(name)
    .setBaseColorFactor([...hex(m.color), 1])
    .setRoughnessFactor(m.rough)
    .setMetallicFactor(m.metal ?? 0);
  // glTF usa metros.
  const position = doc.createAccessor().setType("VEC3").setBuffer(buffer).setArray(new Float32Array(g.p.map((v) => v / 1000)));
  const normal = doc.createAccessor().setType("VEC3").setBuffer(buffer).setArray(new Float32Array(g.n));
  const indices = doc.createAccessor().setType("SCALAR").setBuffer(buffer).setArray(new Uint32Array(g.i));
  mesh.addPrimitive(doc.createPrimitive().setAttribute("POSITION", position).setAttribute("NORMAL", normal).setIndices(indices).setMaterial(material));
}
doc.createScene("Shield").addChild(doc.createNode("SensorShieldV5").setMesh(mesh));
await mkdir(resolve(project, "public/modelos"), { recursive: true });
await new NodeIO().write(out, doc);
console.log(`Escrito ${out}`);
