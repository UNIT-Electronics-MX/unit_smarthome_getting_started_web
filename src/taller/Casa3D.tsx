import { createElement, useEffect, useRef, useState } from "react";
import { CASA_HIDDEN, casaMatches, casaSegment, casaStepOf } from "@/content/casa";
import { cadUrl } from "@/content/cad";
import s from "./Casa3D.module.css";
import { FullscreenButton } from "./Fullscreen";

// model-viewer no expone visibilidad ni cajas por nodo; usamos su escena de three.js interna.
// Probado con @google/model-viewer 4.4.0 (versión fija en package.json). Si cambia, se muestra la casa completa.
interface ThreeObject {
  name: string;
  visible: boolean;
  userData: Record<string, unknown>;
  children: ThreeObject[];
  parent: ThreeObject | null;
  matrix: { elements: number[] };
  material?: ThreeMaterial | ThreeMaterial[];
  geometry?: { boundingBox: { min: Vec; max: Vec } | null; computeBoundingBox(): void };
  isMesh?: boolean;
}
interface Vec { x: number; y: number; z: number }
interface ThreeMaterial {
  clone(): ThreeMaterial;
  emissive?: { set(color: string): void };
  emissiveIntensity?: number;
  color?: { multiplyScalar(factor: number): void };
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
}
interface ModelScene extends ThreeObject { queueRender?: () => void }

const FOCUS_GLOW = "#00c2ff";
/** Con una pieza enfocada, las paredes se vuelven translúcidas para ver lo que hay dentro. */
const GHOST = "ghost";
/** Piezas de pasos anteriores: más oscuras, sin perder color, para que lo nuevo destaque. */
const DIM = "dim";
const GHOSTED = ["MDF", "Acrilico"];

function sceneOf(viewer: HTMLElement): ModelScene | undefined {
  const key = Object.getOwnPropertySymbols(viewer).find((symbol) => symbol.description === "scene");
  return key ? (viewer as unknown as Record<symbol, ModelScene>)[key] : undefined;
}

const nameOf = (node: ThreeObject) => casaSegment(typeof node.userData.name === "string" ? node.userData.name : node.name);

function findRoot(node: ThreeObject): ThreeObject | undefined {
  if (nameOf(node) === "Ensamble") return node;
  for (const child of node.children) {
    const found = findRoot(child);
    if (found) return found;
  }
  return undefined;
}

/** Multiplica matrices 4×4 de three.js (columna mayor). */
function multiply(a: number[], b: number[]) {
  const out = new Array<number>(16);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += a[k * 4 + row]! * b[col * 4 + k]!;
    out[col * 4 + row] = sum;
  }
  return out;
}

/** Caja de las mallas dadas en coordenadas del glTF (las que usa camera-target). */
function boundsOf(meshes: ThreeObject[], gltfRoot: ThreeObject) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of meshes) {
    const geometry = mesh.geometry;
    if (!geometry) continue;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    let m = mesh.matrix.elements;
    for (let node = mesh.parent; node && node !== gltfRoot; node = node.parent) m = multiply(node.matrix.elements, m);
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const p = [0, 1, 2].map((i) => m[i]! * x + m[4 + i]! * y + m[8 + i]! * z + m[12 + i]!);
      p.forEach((v, i) => { min[i] = Math.min(min[i]!, v); max[i] = Math.max(max[i]!, v); });
    }
  }
  if (!Number.isFinite(min[0])) return undefined;
  const center = min.map((v, i) => (v + max[i]!) / 2);
  const size = Math.max(...max.map((v, i) => v - min[i]!));
  return { center, size };
}

/**
 * Aplica qué pasos se ven y qué se resalta. Con `focus`, resalta esas piezas en lugar de las del paso.
 * Devuelve undefined si el modelo aún no está en la escena.
 */
function applyView(viewer: HTMLElement, assembled: ReadonlySet<number>, current: number | undefined, focus: readonly string[]) {
  const scene = sceneOf(viewer);
  const root = scene && findRoot(scene);
  if (!scene || !root) return undefined;
  const focused: ThreeObject[] = [];
  // El cable recorre media casa: se resalta, pero el encuadre usa solo el módulo.
  const frame = focus.filter((rule) => !rule.startsWith("Cableado/"));
  const visit = (node: ThreeObject, path: string, inherited: number | undefined, hidden: boolean) => {
    const here = path ? `${path}/${nameOf(node)}` : nameOf(node);
    if (CASA_HIDDEN.includes(here)) { node.visible = false; return; }
    const step = casaStepOf(here) ?? inherited;
    if (step !== undefined && inherited === undefined) node.visible = assembled.has(step);
    const isHidden = hidden || !node.visible;
    if (node.isMesh && node.material) {
      const inFocus = focus.length > 0 && casaMatches(here, focus);
      if (inFocus && !isHidden && casaMatches(here, frame.length ? frame : focus)) focused.push(node);
      const ghost = focus.length > 0 && !inFocus && casaMatches(here, GHOSTED);
      const older = focus.length === 0 && current !== undefined && step !== current;
      glow(node, inFocus ? FOCUS_GLOW : ghost ? GHOST : older ? DIM : undefined);
    }
    for (const child of node.children) visit(child, here, step, isHidden);
  };
  for (const child of root.children) visit(child, "", undefined, false);
  scene.queueRender?.();
  return { focus: root.parent ? boundsOf(focused, root.parent) : undefined };
}

/** Ángulo de cámara (theta de model-viewer) que mira la pieza desde su lado de la casa. */
function sideOf(viewer: HTMLElement, center: number[]) {
  const middle = (viewer as HTMLElement & { getBoundingBoxCenter?: () => Vec }).getBoundingBoxCenter?.();
  if (!middle) return undefined;
  const dx = center[0]! - middle.x;
  const dz = center[2]! - middle.z;
  if (Math.hypot(dx, dz) < 0.01) return undefined;
  return Math.round((Math.atan2(dx, dz) * 180) / Math.PI);
}

function glow(mesh: ThreeObject, color: string | undefined) {
  const data = mesh.userData as { original?: ThreeMaterial | ThreeMaterial[]; glow?: Record<string, ThreeMaterial[]> };
  data.original ??= mesh.material;
  if (!color) { mesh.material = data.original; return; }
  data.glow ??= {};
  const lit = data.glow[color] ??= ([] as ThreeMaterial[]).concat(data.original!).map((material) => {
    const copy = material.clone();
    if (color === DIM) {
      copy.color?.multiplyScalar(0.55);
    } else if (color === GHOST) {
      copy.transparent = true;
      copy.opacity = 0.18;
      copy.depthWrite = false;
    } else {
      copy.emissive?.set(color);
      copy.emissiveIntensity = color === FOCUS_GLOW ? 0.28 : 0.18;
    }
    return copy;
  });
  mesh.material = Array.isArray(data.original) ? lit : lit[0];
}

export function Casa3D({ assembled, current, focus = [], back, label }: {
  assembled: readonly number[];
  /** Paso cuyas piezas se resaltan en amarillo; undefined para no resaltar. */
  current?: number;
  /** Rutas de nodos a resaltar en azul y encuadrar (una pieza y su cable). */
  focus?: readonly string[];
  back?: boolean;
  label: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<"loading" | "ready" | "error">("loading");
  const [model, setModel] = useState<"loading" | "ready" | "error">("loading");
  const [partial, setPartial] = useState(true);
  const [target, setTarget] = useState<{ center: number[]; size: number; theta?: number }>();
  const theta = target?.theta ?? (back ? 215 : 35);
  const orbit = target ? `${theta}deg 55deg ${Math.min(Math.max(target.size * 2.6, 0.17), 0.36).toFixed(3)}m` : `${theta}deg 55deg auto`;
  const cameraTarget = target ? target.center.map((v) => `${v.toFixed(4)}m`).join(" ") : "auto auto auto";

  useEffect(() => {
    let disposed = false;
    void import("@google/model-viewer").then(
      () => { if (!disposed) setEngine("ready"); },
      () => { if (!disposed) setEngine("error"); },
    );
    return () => { disposed = true; };
  }, []);

  useEffect(() => {
    const viewer = ref.current;
    if (!viewer || engine !== "ready") return;
    const loaded = () => setModel("ready");
    const failed = () => setModel("error");
    viewer.addEventListener("load", loaded);
    viewer.addEventListener("error", failed);
    if (!viewer.getAttribute("src")) viewer.setAttribute("src", cadUrl("casa.glb"));
    return () => {
      viewer.removeEventListener("load", loaded);
      viewer.removeEventListener("error", failed);
    };
  }, [engine]);

  const stepsKey = assembled.join(",");
  const focusKey = focus.join("|");
  useEffect(() => {
    const viewer = ref.current;
    if (!viewer || model !== "ready") return;
    // El evento load llega antes de que la casa quede colgada en la escena: reintenta unos cuadros.
    let frame = 0;
    let tries = 0;
    const attempt = () => {
      const result = applyView(viewer, new Set(assembled), current, focus);
      if (result) {
        setPartial(true);
        setTarget(result.focus && { ...result.focus, theta: sideOf(viewer, result.focus.center) });
        return;
      }
      if (++tries < 60) frame = requestAnimationFrame(attempt);
      else setPartial(false);
    };
    attempt();
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, stepsKey, current, focusKey]);

  return (
    <div ref={stageRef} className={s.stage}>
      <FullscreenButton target={stageRef} />
      {engine === "ready" && createElement("model-viewer", {
        ref,
        className: s.viewer,
        alt: label,
        "camera-controls": "",
        "camera-orbit": orbit,
        "camera-target": cameraTarget,
        "min-camera-orbit": "auto 2deg 0.05m",
        "max-camera-orbit": "auto 120deg auto",
        "touch-action": "none",
        "interaction-prompt": "none",
        "shadow-intensity": ".8",
        "shadow-softness": ".8",
        exposure: "0.95",
        "tone-mapping": "neutral",
        "environment-image": "neutral",
        loading: "eager",
      })}
      {model !== "ready" && (
        <p className={s.status} role="status">
          {engine === "error" || model === "error" ? "No se pudo cargar el modelo 3D de la casa." : "Cargando la casa en 3D (5 MB)…"}
        </p>
      )}
      {model === "ready" && !partial && <p className={s.status} role="status">Se muestra la casa completa.</p>}
    </div>
  );
}
