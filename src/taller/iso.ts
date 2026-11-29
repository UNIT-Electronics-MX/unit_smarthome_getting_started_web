/**
 * Motor isométrico mínimo para dibujar la casa en SVG.
 *
 * Mundo en centímetros: x a lo ancho del frente, y hacia adentro (y = D es el frente), z hacia arriba.
 * Vista "front": se ven las caras +x, +y y +z. Vista "back": la casa girada 180° sobre z.
 * Las calcomanías (módulos, ventanas, letras) se dibujan planas y se proyectan sobre su cara
 * con una matriz afín, así que el mismo dibujo SVG sirve en cualquier cara.
 */

export type Vec = readonly [number, number, number];
export type View = "front" | "back";
export type FaceId = "+x" | "-x" | "+y" | "-y" | "+z";

export const W = 20;
export const D = 16;

const C = Math.cos(Math.PI / 6);

export function rotate([x, y, z]: Vec, view: View): Vec {
  return view === "front" ? [x, y, z] : [W - x, D - y, z];
}

export function project(p: Vec, view: View): [number, number] {
  const [x, y, z] = rotate(p, view);
  return [(x - y) * C, (x + y) / 2 - z];
}

/** Proyección de un vector (sin traslación). */
function projectDir([x, y, z]: Vec, view: View): [number, number] {
  const [rx, ry, rz] = view === "front" ? [x, y, z] : [-x, -y, z];
  return [(rx - ry) * C, (rx + ry) / 2 - rz];
}

export interface Box { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }

/**
 * Marco local de cada cara, visto desde afuera: origen arriba a la izquierda, u hacia la derecha, v hacia abajo.
 * Devuelve también el ancho y alto de la cara en cm.
 */
export function faceFrame(b: Box, face: FaceId): { o: Vec; u: Vec; v: Vec; w: number; h: number } {
  const dz = b.z1 - b.z0, dx = b.x1 - b.x0, dy = b.y1 - b.y0;
  switch (face) {
    case "+y": return { o: [b.x0, b.y1, b.z1], u: [1, 0, 0], v: [0, 0, -1], w: dx, h: dz };
    case "-y": return { o: [b.x1, b.y0, b.z1], u: [-1, 0, 0], v: [0, 0, -1], w: dx, h: dz };
    case "+x": return { o: [b.x1, b.y1, b.z1], u: [0, -1, 0], v: [0, 0, -1], w: dy, h: dz };
    case "-x": return { o: [b.x0, b.y0, b.z1], u: [0, 1, 0], v: [0, 0, -1], w: dy, h: dz };
    case "+z": return { o: [b.x0, b.y0, b.z1], u: [1, 0, 0], v: [0, 1, 0], w: dx, h: dy };
  }
}

const NORMAL: Record<FaceId, Vec> = { "+x": [1, 0, 0], "-x": [-1, 0, 0], "+y": [0, 1, 0], "-y": [0, -1, 0], "+z": [0, 0, 1] };

/** Cara visible desde la cámara y su sombreado (1 = arriba, más oscuro a los lados). */
export function faceLight(face: FaceId, view: View): number | undefined {
  const [x, y, z] = NORMAL[face];
  const [rx, ry] = view === "front" ? [x, y] : [-x, -y];
  if (z > 0) return 1;
  if (ry > 0) return 0.9;
  if (rx > 0) return 0.78;
  return undefined;
}

const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

export function facePoints(b: Box, face: FaceId, view: View) {
  const f = faceFrame(b, face);
  const corners = [f.o, add(f.o, f.u, f.w), add(add(f.o, f.u, f.w), f.v, f.h), add(f.o, f.v, f.h)];
  return corners.map((p) => project(p, view).map((n) => n.toFixed(3)).join(",")).join(" ");
}

/** Matriz SVG que lleva un dibujo plano (unidades cm, u→ derecha, v→ abajo) a la cara. */
export function faceMatrix(b: Box, face: FaceId, view: View) {
  const f = faceFrame(b, face);
  const [a, bb] = projectDir(f.u, view);
  const [c, d] = projectDir(f.v, view);
  const [e, ff] = project(f.o, view);
  return `matrix(${[a, bb, c, d, e, ff].map((n) => n.toFixed(4)).join(" ")})`;
}

export function moved(b: Box, dz: number): Box {
  return dz ? { ...b, z0: b.z0 + dz, z1: b.z1 + dz } : b;
}

/** Caja girada según la vista, para ordenar por profundidad. */
function rotated(b: Box, view: View): Box {
  if (view === "front") return b;
  return { x0: W - b.x1, x1: W - b.x0, y0: D - b.y1, y1: D - b.y0, z0: b.z0, z1: b.z1 };
}

const E = 1e-6;

/**
 * ¿Se tapan en pantalla? El contorno isométrico de una caja es un hexágono con lados paralelos
 * a x, y y z proyectados; dos hexágonos se superponen si se cruzan sus rangos de x−y, y−z y x−z.
 */
function overlapOnScreen(a: Box, b: Box) {
  const cross = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 - E && b0 < a1 - E;
  return cross(a.x0 - a.y1, a.x1 - a.y0, b.x0 - b.y1, b.x1 - b.y0)
    && cross(a.y0 - a.z1, a.y1 - a.z0, b.y0 - b.z1, b.y1 - b.z0)
    && cross(a.x0 - a.z1, a.x1 - a.z0, b.x0 - b.z1, b.x1 - b.z0);
}

/** A queda detrás de B en algún eje (la cámara mira desde +x, +y, +z). */
const behind = (a: Box, b: Box) => a.x1 <= b.x0 + E || a.y1 <= b.y0 + E || a.z1 <= b.z0 + E;

/**
 * Orden de pintado (algoritmo del pintor) para cajas que no se intersectan.
 * Solo se ordenan los pares que se tapan en pantalla; así no aparecen ciclos falsos.
 */
export function paintOrder<T extends { box: Box }>(items: T[], view: View): T[] {
  const boxes = items.map((item) => rotated(item.box, view));
  const n = items.length;
  const edges: number[][] = items.map(() => []);
  const indeg = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const a = boxes[i]!, b = boxes[j]!;
      if (i === j || !overlapOnScreen(a, b)) continue;
      if (behind(a, b) && !behind(b, a)) { edges[i]!.push(j); indeg[j]!++; }
    }
  }
  const depth = (b: Box) => (b.x0 + b.x1 + b.y0 + b.y1 + b.z0 + b.z1) / 2;
  const done = new Array<boolean>(n).fill(false);
  const out: T[] = [];
  while (out.length < n) {
    let pick = -1;
    for (let i = 0; i < n; i++) {
      if (done[i] || indeg[i]! > 0) continue;
      if (pick < 0 || depth(boxes[i]!) < depth(boxes[pick]!)) pick = i;
    }
    if (pick < 0) {
      // Ciclo: rompe con la caja más lejana pendiente.
      for (let i = 0; i < n; i++) if (!done[i] && (pick < 0 || depth(boxes[i]!) < depth(boxes[pick]!))) pick = i;
    }
    done[pick] = true;
    out.push(items[pick]!);
    for (const j of edges[pick]!) indeg[j]!--;
  }
  return out;
}

export function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.round(Math.min(255, ((n >> s) & 255) * k)).toString(16).padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}
