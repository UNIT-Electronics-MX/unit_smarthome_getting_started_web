import { createElement, useEffect, useRef, useState, type PointerEvent } from "react";
import type { ModelViewerElement } from "@google/model-viewer";
import { CASA_HIDDEN, CASA_PART_NODES, casaMatches, casaSegment, casaStepOf } from "@/content/casa";
import type { StructureSelection } from "@/content/physicalAssembly";
import { cadUrl } from "@/content/cad";
import s from "@/ui/Viewer.module.css";
import type { PartId } from "./steps";
import { FullscreenButton } from "@/ui/FullscreenButton";
import { ViewerAxes } from "@/ui/ViewerAxes";
import { ViewerLook, useViewerLook } from "@/ui/ViewerLook";
import { ViewerZoom } from "@/ui/ViewerZoom";

// model-viewer no expone visibilidad ni cajas por nodo; usamos su escena de three.js interna.
// Probado con @google/model-viewer 4.4.0 (versión fija en package.json). Si cambia, se muestra la casa completa.
interface ThreeObject {
  name: string;
  visible: boolean;
  userData: Record<string, unknown>;
  children: ThreeObject[];
  parent: ThreeObject | null;
  matrix: { elements: number[] };
  renderOrder: number;
  material?: ThreeMaterial | ThreeMaterial[];
  geometry?: { boundingBox: { min: Vec; max: Vec } | null; computeBoundingBox(): void };
  isMesh?: boolean;
}
interface Vec { x: number; y: number; z: number }
type CameraTarget = { center: number[]; size: number; theta?: number };
interface ThreeColor {
  clone(): ThreeColor;
  set(color: string): ThreeColor;
  lerp(color: ThreeColor, alpha: number): ThreeColor;
}
interface ThreeMaterial {
  clone(): ThreeMaterial;
  color?: ThreeColor;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
}
interface Point { x: number; y: number }
interface ModelScene extends ThreeObject {
  queueRender?: () => void;
  getNDC?: (x: number, y: number) => Point;
  hitFromPoint?: (position: Point, root: ThreeObject) => { object: ThreeObject } | undefined;
}

const FRONT_AZIMUTH = 25;
const CAMERA_INCLINATION = 67;
const INSPECTION_INCLINATION = 52;

type MaterialStyle = "pale" | "translucent" | "structure" | "selected";

function sceneOf(viewer: HTMLElement): ModelScene | undefined {
  const key = Object.getOwnPropertySymbols(viewer).find((symbol) => symbol.description === "scene");
  return key ? (viewer as unknown as Record<symbol, ModelScene>)[key] : undefined;
}

const rawNameOf = (node: ThreeObject) => typeof node.userData.name === "string" ? node.userData.name : node.name;
const nameOf = (node: ThreeObject) => casaSegment(rawNameOf(node));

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
function applyView(viewer: HTMLElement, assembled: ReadonlySet<number>, current: number | undefined, focus: readonly string[], closeup: boolean) {
  const scene = sceneOf(viewer);
  const root = scene && findRoot(scene);
  if (!scene || !root) return undefined;

  const hasFocus = focus.length > 0;
  const detailMeshes: ThreeObject[] = [];
  function visit(node: ThreeObject, path: string, inherited: number | undefined) {
    const here = path ? `${path}/${nameOf(node)}` : nameOf(node);
    if (CASA_HIDDEN.includes(here)) { node.visible = false; return; }
    const step = casaStepOf(here) ?? inherited;
    if (step !== undefined && inherited === undefined) node.visible = assembled.has(step);
    if (node.isMesh && node.material) {
      const selected = hasFocus && casaMatches(here, focus);
      if (closeup && selected && !here.startsWith("Cableado/")) detailMeshes.push(node);
      const isStructure = /^(MDF|Acrilico|Impresion3D)\//.test(here);
      const context = isStructure ? "structure" : "translucent";
      const style = hasFocus ? selected ? "selected" : context
        : current !== undefined && step !== current ? "pale" : undefined;
      applyMaterialStyle(node, style);
    }
    for (const child of node.children) visit(child, here, step);
  }
  for (const child of root.children) visit(child, "", undefined);
  scene.queueRender?.();
  const target = root.parent ? boundsOf(detailMeshes, root.parent) : undefined;
  return { focus: target && { ...target, theta: azimuthFor(viewer, target.center, focus) } };
}

function azimuthFor(viewer: HTMLElement, center: number[], focus: readonly string[]) {
  // La electrónica de Q se monta mirando hacia atrás y el servo hacia la entrada.
  if (focus.some((path) => path.startsWith("Electronica/Q - Electronica/"))) return FRONT_AZIMUTH + 180;
  if (focus.some((path) => path === CASA_PART_NODES.servo?.[0])) return FRONT_AZIMUTH;
  const middle = (viewer as HTMLElement & { getBoundingBoxCenter?: () => Vec }).getBoundingBoxCenter?.();
  if (!middle) return FRONT_AZIMUTH;
  const dx = center[0]! - middle.x;
  const dz = center[2]! - middle.z;
  if (Math.hypot(dx, dz) < 0.025) return FRONT_AZIMUTH;
  const angle = Math.atan2(dx, dz) * 180 / Math.PI;
  return Math.round(angle / 90) * 90 + 20;
}

function applyMaterialStyle(mesh: ThreeObject, style: MaterialStyle | undefined) {
  const data = mesh.userData as {
    original?: ThreeMaterial | ThreeMaterial[];
    originalRenderOrder?: number;
    variants?: Partial<Record<MaterialStyle, ThreeMaterial[]>>;
  };
  data.original ??= mesh.material;
  data.originalRenderOrder ??= mesh.renderOrder;
  // La pieza enfocada se dibuja después del contexto translúcido para conservar sus colores.
  mesh.renderOrder = data.originalRenderOrder + (style === "selected" ? 1 : 0);
  if (!style) { mesh.material = data.original; return; }
  data.variants ??= {};
  const shaded = data.variants[style] ??= ([] as ThreeMaterial[]).concat(data.original!).map((material) => {
    const copy = material.clone();
    if (style === "selected") {
      copy.transparent = true;
      return copy;
    }
    if (copy.color) copy.color.lerp(copy.color.clone().set("#cfd7df"), style === "structure" ? 0.32 : 0.55);
    if (style !== "pale") {
      copy.transparent = true;
      copy.opacity = (copy.opacity ?? 1) * (style === "structure" ? 0.72 : 0.38);
      copy.depthWrite = false;
    }
    return copy;
  });
  mesh.material = Array.isArray(data.original) ? shaded : shaded[0];
}

function applyStructureView(
  viewer: HTMLElement,
  paths: readonly string[],
  selection: StructureSelection | undefined,
  closeup: boolean,
) {
  const scene = sceneOf(viewer);
  const root = scene && findRoot(scene);
  if (!scene || !root) return undefined;

  const meshes: ThreeObject[] = [];
  const detailMeshes: ThreeObject[] = [];
  const originalVisibility = new Map<ThreeObject, boolean>();
  function visit(node: ThreeObject, path: string, instancePath: string, hidden: boolean) {
    const here = path ? `${path}/${nameOf(node)}` : nameOf(node);
    const instance = instancePath ? `${instancePath}/${rawNameOf(node)}` : rawNameOf(node);
    const included = !hidden && casaMatches(here, paths);
    originalVisibility.set(node, node.visible);
    node.visible = !hidden && (included || paths.some((rule) => rule.startsWith(`${here}/`)));

    const selected = selection && casaMatches(selection.instance ? instance : here, [selection.instance ?? selection.path]);
    if (included && node.isMesh && node.material) {
      meshes.push(node);
      if (closeup && selected) detailMeshes.push(node);
      applyMaterialStyle(node, selection && !selected ? "structure" : undefined);
    }
    for (const child of node.children) visit(child, here, instance, !node.visible);
  }

  for (const child of root.children) visit(child, "", "", false);
  scene.queueRender?.();
  return {
    focus: root.parent ? boundsOf(detailMeshes.length ? detailMeshes : meshes, root.parent) : undefined,
    restore() {
      for (const [node, visible] of originalVisibility) node.visible = visible;
      scene.queueRender?.();
    },
  };
}

export type ModelStatus = "loading" | "ready" | "error";

export function Casa3D({ assembled, current, focus = [], back, label, onPick, onStatus, compact = false, structure, structureSelection, onPickStructure, inspect = false, closeup = false, structureBelow = false }: {
  assembled: readonly number[];
  /** Paso cuyas piezas se resaltan cuando no hay una selección. */
  current?: number;
  /** Rutas de nodos a resaltar con su color original (una pieza y su cable). */
  focus?: readonly string[];
  back?: boolean;
  label: string;
  onPick?: (id: PartId) => void;
  onStatus?: (status: ModelStatus) => void;
  compact?: boolean;
  structure?: readonly string[];
  structureSelection?: StructureSelection;
  structureBelow?: boolean;
  /** Vista elevada para explorar módulos y estructura. */
  inspect?: boolean;
  closeup?: boolean;
  onPickStructure?: (selection: StructureSelection) => void;
}) {
  const look = useViewerLook();
  const ref = useRef<ModelViewerElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pointerStart = useRef<(Point & { id: number }) | null>(null);
  const [engine, setEngine] = useState<ModelStatus>("loading");
  const [model, setModel] = useState<ModelStatus>("loading");
  const [partial, setPartial] = useState(true);
  const [target, setTarget] = useState<CameraTarget>();
  const theta = (target?.theta ?? FRONT_AZIMUTH) + (back ? 180 : 0);
  const inclination = structureBelow ? 108 : inspect ? INSPECTION_INCLINATION : CAMERA_INCLINATION;
  const distance = target && (structure ? Math.max(target.size * 2.65, 0.12) : Math.max(target.size * 3.6, 0.19));
  const orbit = `${theta}deg ${inclination}deg ${distance ? `${distance.toFixed(3)}m` : "auto"}`;
  const maxInclination = inspect && !structureBelow ? 88 : 120;
  const maxDistance = structure ? "2m" : "auto";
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

  const status = engine === "error" ? "error" : model;
  useEffect(() => { onStatus?.(status); }, [status, onStatus]);

  const stepsKey = assembled.join(",");
  const focusKey = focus.join("|");
  useEffect(() => {
    const viewer = ref.current;
    if (!viewer || model !== "ready") return;
    // El evento load llega antes de que la casa quede colgada en la escena: reintenta unos cuadros.
    let frame = 0;
    let tries = 0;
    let restore: (() => void) | undefined;
    const attempt = () => {
      const result = structure
        ? applyStructureView(viewer, structure, structureSelection, closeup)
        : applyView(viewer, new Set(assembled), current, focus, closeup);
      if (result) {
        setPartial(true);
        restore = "restore" in result ? result.restore : undefined;
        setTarget(result.focus);
        return;
      }
      if (++tries < 60) frame = requestAnimationFrame(attempt);
      else setPartial(false);
    };
    attempt();
    return () => {
      cancelAnimationFrame(frame);
      restore?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, stepsKey, current, focusKey, structure, structureSelection, closeup]);

  function startPick(event: PointerEvent<HTMLDivElement>) {
    const viewer = ref.current;
    pointerStart.current = (onPick || onPickStructure) && viewer && event.button === 0 && event.isPrimary && event.nativeEvent.composedPath().includes(viewer)
      ? { x: event.clientX, y: event.clientY, id: event.pointerId }
      : null;
  }

  function pickPiece(event: PointerEvent<HTMLDivElement>) {
    const start = pointerStart.current;
    pointerStart.current = null;
    const viewer = ref.current;
    if ((!onPick && !onPickStructure) || !viewer || !start || event.pointerId !== start.id ||
      Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7) return;
    const scene = sceneOf(viewer);
    const root = scene && findRoot(scene);
    const point = scene?.getNDC?.(event.clientX, event.clientY);
    if (!scene || !root || !point) return;

    const hit = scene.hitFromPoint?.(point, root);
    const segments: string[] = [];
    const instances: string[] = [];
    for (let node = hit?.object; node && node !== root; node = node.parent ?? undefined) {
      if (!node.visible) return;
      segments.unshift(nameOf(node));
      instances.unshift(rawNameOf(node));
    }
    const path = segments.join("/");
    if (structure && onPickStructure) {
      const found = structure.find((rule) => casaMatches(path, [rule]));
      if (found) {
        const depth = found.split("/").length + (found === "MDF/Llaves" ? 1 : 0);
        onPickStructure({ path: found, instance: instances.slice(0, depth).join("/") });
      }
      return;
    }
    const part = (Object.keys(CASA_PART_NODES) as PartId[]).find((id) => casaMatches(path, CASA_PART_NODES[id] ?? []));
    if (part) onPick?.(part);
  }

  return (
    <div ref={stageRef} className={s.canvas} data-bg={look.background}
      onPointerDownCapture={startPick}
      onPointerUpCapture={pickPiece}
      onPointerCancelCapture={() => { pointerStart.current = null; }}>
      {!compact && <FullscreenButton target={stageRef} floating />}
      {!compact && <ViewerLook />}
      {engine === "ready" && createElement("model-viewer", {
        ref,
        className: s.viewer,
        alt: label,
        "camera-controls": "",
        "camera-orbit": orbit,
        "camera-target": cameraTarget,
        "min-camera-orbit": "auto 2deg 0.05m",
        "max-camera-orbit": `auto ${maxInclination}deg ${maxDistance}`,
        "touch-action": "none",
        "interaction-prompt": "none",
        "shadow-intensity": focus.length || structureSelection ? ".3" : ".8",
        "shadow-softness": ".8",
        exposure: look.exposure,
        "tone-mapping": "neutral",
        "environment-image": "neutral",
        loading: "eager",
      })}
      {!compact && <ViewerAxes viewer={ref} ready={model === "ready"} below />}
      <ViewerZoom viewer={ref} ready={model === "ready"} />
      {model !== "ready" && (
        <p className={s.status} role="status">
          {status === "error" ? "3D no disponible" : compact ? "Cargando 3D…" : "Cargando la casa en 3D (5 MB)…"}
        </p>
      )}
      {model === "ready" && !partial && <p className={s.status} role="status">Se muestra la casa completa.</p>}
    </div>
  );
}
