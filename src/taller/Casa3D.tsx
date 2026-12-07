import { createElement, useEffect, useRef, useState, type PointerEvent } from "react";
import { CASA_HIDDEN, CASA_PART_NODES, casaMatches, casaSegment, casaStepOf } from "@/content/casa";
import type { StructureSelection } from "@/content/physicalAssembly";
import { cadUrl } from "@/content/cad";
import s from "./Casa3D.module.css";
import type { PartId } from "./steps";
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
  position: ThreeVector;
  localToWorld(point: ThreeVector): ThreeVector;
  worldToLocal(point: ThreeVector): ThreeVector;
  updateMatrix(): void;
  material?: ThreeMaterial | ThreeMaterial[];
  geometry?: { boundingBox: { min: Vec; max: Vec } | null; computeBoundingBox(): void };
  isMesh?: boolean;
}
interface Vec { x: number; y: number; z: number }
interface ThreeVector extends Vec {
  clone(): ThreeVector;
  set(x: number, y: number, z: number): ThreeVector;
}
type CameraTarget = { center: number[]; size: number; theta?: number; radius?: number };
interface ThreeMaterial {
  clone(): ThreeMaterial;
  emissive?: { set(color: string): void };
  emissiveIntensity?: number;
  color?: { multiplyScalar(factor: number): void };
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
function applyView(viewer: HTMLElement, assembled: ReadonlySet<number>, current: number | undefined, focus: readonly string[], separated: boolean) {
  const scene = sceneOf(viewer);
  const root = scene && findRoot(scene);
  if (!scene || !root) return undefined;
  const focused: ThreeObject[] = [];
  const moving: ThreeObject[] = [];
  // El cable recorre media casa: se resalta, pero el encuadre usa solo el módulo.
  const frame = focus.filter((rule) => !rule.startsWith("Cableado/"));
  const visit = (node: ThreeObject, path: string, inherited: number | undefined, hidden: boolean) => {
    const here = path ? `${path}/${nameOf(node)}` : nameOf(node);
    if (CASA_HIDDEN.includes(here)) { node.visible = false; return; }
    const step = casaStepOf(here) ?? inherited;
    if (step !== undefined && inherited === undefined) node.visible = assembled.has(step);
    const isHidden = hidden || !node.visible;
    if (separated && !isHidden && frame.includes(here)) moving.push(node);
    if (node.isMesh && node.material) {
      const inFocus = focus.length > 0 && casaMatches(here, focus);
      if (inFocus && !isHidden && casaMatches(here, frame.length ? frame : focus)) focused.push(node);
      const ghost = focus.length > 0 && !inFocus && (separated || casaMatches(here, GHOSTED));
      node.userData.noHit = isHidden || ghost;
      const older = focus.length === 0 && current !== undefined && step !== current;
      glow(node, inFocus ? FOCUS_GLOW : ghost ? GHOST : older ? DIM : undefined);
    }
    for (const child of node.children) visit(child, here, step, isHidden);
  };
  for (const child of root.children) visit(child, "", undefined, false);
  scene.queueRender?.();
  return { focus: root.parent ? boundsOf(focused, root.parent) : undefined, moving, reference: root.parent, scene };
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

function separate(
  viewer: HTMLElement,
  scene: ModelScene,
  reference: ThreeObject,
  parts: readonly ThreeObject[],
  target: CameraTarget,
  back: boolean,
) {
  const camera = viewer as HTMLElement & {
    getCameraOrbit?: () => { theta: number };
    getBoundingBoxCenter?: () => Vec;
  };
  const angle = camera.getCameraOrbit?.()?.theta ?? (FRONT_AZIMUTH + (back ? 180 : 0)) * Math.PI / 180;
  const center = camera.getBoundingBoxCenter?.();
  const travel = {
    x: Math.cos(angle) * 0.2 + Math.sin(angle) * 0.035,
    y: 0.035,
    z: -Math.sin(angle) * 0.2 + Math.cos(angle) * 0.035,
  };
  const placements = parts.flatMap((part) => {
    const parent = part.parent;
    if (!parent) return [];
    const origin = part.position.clone();
    const start = parent.worldToLocal(reference.localToWorld(origin.clone().set(0, 0, 0)));
    const end = parent.worldToLocal(reference.localToWorld(origin.clone().set(travel.x, travel.y, travel.z)));
    return [{ part, origin, offset: { x: end.x - start.x, y: end.y - start.y, z: end.z - start.z } }];
  });

  let frame = 0;
  const duration = 520;
  const started = performance.now();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function place(amount: number) {
    for (const { part, origin, offset } of placements) {
      part.position.set(origin.x + offset.x * amount, origin.y + offset.y * amount, origin.z + offset.z * amount);
      part.updateMatrix();
    }
    scene.queueRender?.();
  }
  function animate(now: number) {
    const progress = Math.max(0, Math.min(1, (now - started) / duration));
    place(1 - (1 - progress) ** 3);
    if (progress < 1) frame = requestAnimationFrame(animate);
  }
  let finish: number | undefined;
  if (reducedMotion) place(1);
  else {
    frame = requestAnimationFrame(animate);
    finish = window.setTimeout(() => {
      cancelAnimationFrame(frame);
      place(1);
    }, duration);
  }

  return {
    target: {
      ...target,
      center: [
        (center?.x ?? 0) * 0.35 + (target.center[0]! + travel.x) * 0.65,
        (center?.y ?? 0) * 0.5 + (target.center[1]! + travel.y) * 0.5,
        (center?.z ?? 0) * 0.35 + (target.center[2]! + travel.z) * 0.65,
      ],
      theta: angle * 180 / Math.PI - (back ? 180 : 0),
      radius: viewer.clientWidth < viewer.clientHeight ? 0.93 : 0.68,
    },
    restore() {
      cancelAnimationFrame(frame);
      window.clearTimeout(finish);
      for (const { part, origin } of placements) {
        part.position.set(origin.x, origin.y, origin.z);
        part.updateMatrix();
      }
      scene.queueRender?.();
    },
  };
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

function applyStructureView(
  viewer: HTMLElement,
  paths: readonly string[],
  selection: StructureSelection | undefined,
  separated: boolean,
) {
  const scene = sceneOf(viewer);
  const root = scene && findRoot(scene);
  if (!scene || !root) return undefined;

  const meshes: ThreeObject[] = [];
  const focused: ThreeObject[] = [];
  const moving: ThreeObject[] = [];
  const originalVisibility = new Map<ThreeObject, boolean>();
  function visit(node: ThreeObject, path: string, instancePath: string, hidden: boolean) {
    const here = path ? `${path}/${nameOf(node)}` : nameOf(node);
    const instance = instancePath ? `${instancePath}/${rawNameOf(node)}` : rawNameOf(node);
    const included = !hidden && casaMatches(here, paths);
    originalVisibility.set(node, node.visible);
    node.visible = !hidden && (included || paths.some((rule) => rule.startsWith(`${here}/`)));

    const selected = selection && casaMatches(selection.instance ? instance : here, [selection.instance ?? selection.path]);
    if (node.visible && separated && selection && (selection.instance ? instance === selection.instance : here === selection.path)) {
      moving.push(node);
    }
    if (included && node.isMesh && node.material) {
      meshes.push(node);
      if (selected) focused.push(node);
      glow(node, selected ? FOCUS_GLOW : separated ? GHOST : undefined);
      node.userData.noHit = false;
    }
    for (const child of node.children) visit(child, here, instance, !node.visible);
  }

  for (const child of root.children) visit(child, "", "", false);
  scene.queueRender?.();
  return {
    focus: root.parent ? boundsOf(separated && focused.length ? focused : meshes, root.parent) : undefined,
    moving, reference: root.parent, scene,
    restore() {
      for (const [node, visible] of originalVisibility) node.visible = visible;
      scene.queueRender?.();
    },
  };
}

export type ModelStatus = "loading" | "ready" | "error";

export function Casa3D({ assembled, current, focus = [], back, label, onPick, onStatus, compact = false, structure, structureSelection, onPickStructure, structureBelow = false, separated = false }: {
  assembled: readonly number[];
  /** Paso cuyas piezas se resaltan en amarillo; undefined para no resaltar. */
  current?: number;
  /** Rutas de nodos a resaltar en azul y encuadrar (una pieza y su cable). */
  focus?: readonly string[];
  back?: boolean;
  label: string;
  onPick?: (id: PartId) => void;
  onStatus?: (status: ModelStatus) => void;
  compact?: boolean;
  separated?: boolean;
  structure?: readonly string[];
  structureSelection?: StructureSelection;
  structureBelow?: boolean;
  onPickStructure?: (selection: StructureSelection) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pointerStart = useRef<(Point & { id: number }) | null>(null);
  const [engine, setEngine] = useState<ModelStatus>("loading");
  const [model, setModel] = useState<ModelStatus>("loading");
  const [partial, setPartial] = useState(true);
  const [target, setTarget] = useState<CameraTarget>();
  const theta = (target?.theta ?? FRONT_AZIMUTH) + (back ? 180 : 0);
  const inclination = structureBelow ? 108 : CAMERA_INCLINATION;
  const distance = target?.radius ?? (target && (structure ? target.size * 3 : Math.min(Math.max(target.size * 2.6, 0.17), 0.36)));
  const orbit = `${theta}deg ${inclination}deg ${distance ? `${distance.toFixed(3)}m` : "auto"}`;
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
      const structureView = structure ? applyStructureView(viewer, structure, structureSelection, separated) : undefined;
      const result = structure ? structureView : applyView(viewer, new Set(assembled), current, focus, separated);
      if (result) {
        setPartial(true);
        restore = structureView?.restore;
        if (separated && result.focus && result.reference && result.moving.length) {
          const animation = separate(viewer, result.scene, result.reference, result.moving, result.focus, Boolean(back));
          restore = () => {
            animation.restore();
            structureView?.restore();
          };
          setTarget(animation.target);
        } else {
          setTarget(result.focus && { ...result.focus, theta: structure ? undefined : sideOf(viewer, result.focus.center) });
        }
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
  }, [model, stepsKey, current, focusKey, structure, structureSelection, separated]);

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
    <div ref={stageRef} className={s.stage}
      onPointerDownCapture={startPick}
      onPointerUpCapture={pickPiece}
      onPointerCancelCapture={() => { pointerStart.current = null; }}>
      {!compact && <FullscreenButton target={stageRef} />}
      {engine === "ready" && createElement("model-viewer", {
        ref,
        className: s.viewer,
        alt: label,
        "camera-controls": "",
        "camera-orbit": orbit,
        "camera-target": cameraTarget,
        "min-camera-orbit": "auto 2deg 0.05m",
        "max-camera-orbit": structure || separated ? "auto 120deg 2m" : "auto 120deg auto",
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
          {status === "error" ? "3D no disponible" : compact ? "Cargando 3D…" : "Cargando la casa en 3D (5 MB)…"}
        </p>
      )}
      {model === "ready" && !partial && <p className={s.status} role="status">Se muestra la casa completa.</p>}
    </div>
  );
}
