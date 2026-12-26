import { useEffect, useState, type RefObject } from "react";
import s from "./Viewer.module.css";

type Orbit = { theta: number; phi: number };

/** Ejes X, Y y Z que siguen la cámara de un model-viewer. `below` los baja para dejar libre la esquina. */
export function ViewerAxes({ viewer, ready, below = false }: {
  viewer: RefObject<HTMLElement | null>;
  /** El modelo ya cargó. */
  ready: boolean;
  below?: boolean;
}) {
  const [orbit, setOrbit] = useState<Orbit>();
  useEffect(() => {
    const element = viewer.current as (HTMLElement & { getCameraOrbit?: () => Orbit }) | null;
    if (!ready || !element?.getCameraOrbit) return;
    const sync = () => {
      const { theta, phi } = element.getCameraOrbit!();
      setOrbit((previous) => previous?.theta === theta && previous.phi === phi ? previous : { theta, phi });
    };
    sync();
    element.addEventListener("camera-change", sync);
    return () => element.removeEventListener("camera-change", sync);
  }, [viewer, ready]);
  if (!ready || !orbit) return null;
  return <div className={s.axes} data-below={below || undefined}><AxisGizmo {...orbit} /></div>;
}

const axes = [
  { name: "X", color: "#d64254" },
  { name: "Y", color: "#428023" },
  { name: "Z", color: "#257cca" },
] as const;

function AxisGizmo({ theta, phi }: Orbit) {
  const sinTheta = Math.sin(theta);
  const cosTheta = Math.cos(theta);
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);

  // Los programas CAD usan Z arriba. En el GLB, su Z es Y y su Y es −Z.
  const directions = [
    [cosTheta, cosPhi * sinTheta, sinPhi * sinTheta],
    [sinTheta, -cosPhi * cosTheta, -sinPhi * cosTheta],
    [0, -sinPhi, cosPhi],
  ] as const;
  const tips = axes.flatMap(({ name, color }, index) => {
    const [x, y, depth] = directions[index]!;
    return [-1, 1].map((sign) => ({
      name, color, sign, depth: depth * sign,
      x: 44 + 27 * x * sign,
      y: 44 + 27 * y * sign,
    }));
  }).sort((a, b) => a.depth - b.depth);

  return (
    <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label="Orientación de los ejes X, Y y Z">
      {tips.map(({ name, color, sign, x, y }) => {
        const positive = sign === 1;
        return (
          <g key={name + sign}>
            <line x1="44" y1="44" x2={x} y2={y} stroke={color} strokeWidth="2" opacity={positive ? 1 : 0.45} />
            <circle cx={x} cy={y} r={positive ? 8 : 4} fill={positive ? color : "#f8fafc"} stroke={color} />
            {positive && <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" fontSize="10" fontWeight="700">{name}</text>}
          </g>
        );
      })}
    </svg>
  );
}
