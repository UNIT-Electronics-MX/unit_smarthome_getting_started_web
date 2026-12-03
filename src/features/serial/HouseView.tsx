import s from "./HouseView.module.css";

export type LampColors = Partial<Record<"inside" | "door" | "back", string>>;

type Props = {
  live: boolean;
  /** Color de cada foco encendido. Un foco apagado no aparece. */
  lamps: LampColors;
  dark: boolean;
  rain: boolean;
  flame: boolean;
  doorOpen: boolean;
  fanPct: number;
};

const DROPS = Array.from({ length: 22 }, (_, i) => ({ x: (i * 67) % 400 + 8, y: (i * 41) % 190 - 8 }));
const GRID = [0, 1, 2, 3];

/** Frente de la casa del kit, dibujado en SVG para no cargar el modelo 3D en el panel de control. */
export function HouseView({ live, lamps, dark, rain, flame, doorOpen, fanPct }: Props) {
  const glass = lamps.inside ?? "#2a2f38";
  const description = live
    ? [
        dark ? "Está oscuro" : "Hay luz", rain ? "llueve" : "sin lluvia",
        doorOpen ? "puerta abierta" : "puerta cerrada",
        `foco interior ${lamps.inside ? "encendido" : "apagado"}`,
        `foco de la puerta ${lamps.door ? "encendido" : "apagado"}`,
        `foco trasero ${lamps.back ? "encendido" : "apagado"}`,
        fanPct > 0 ? `ventilador al ${fanPct} %` : "ventilador apagado",
      ].join(", ")
    : "Casa sin conexión";

  return (
    <div className={s.scene} data-dark={(live && dark) || undefined} data-off={!live || undefined}>
      <svg viewBox="0 -14 400 254" preserveAspectRatio="xMidYMax meet" role="img" aria-label={description}>
        {lamps.back && <>
          <radialGradient id="house-back-light">
            <stop stopColor={lamps.back} stopOpacity=".95" />
            <stop offset="1" stopColor={lamps.back} stopOpacity="0" />
          </radialGradient>
          <circle cx="316" cy="170" r="74" fill="url(#house-back-light)" />
        </>}
        <path className={s.ground} d="M-800 226h2000v40H-800z" />

        {/* Ático con el motor y la hélice */}
        <path className={s.metal} d="M176 24h28v28h-28z" />
        <g transform="translate(190 26)">
          <g className={s.blades} data-spinning={fanPct > 0 || undefined}
            style={fanPct > 0 ? { animationDuration: `${(60 / Math.max(fanPct, 20)).toFixed(2)}s` } : undefined}>
            {[0, 120, 240].map((angle) => (
              <path key={angle} className={s.blade} transform={`rotate(${angle})`} d="M-3-4C-13-18-10-33 0-34S13-18 3-4z" />
            ))}
          </g>
          <circle r="6" fill="#ffb800" />
        </g>
        <path className={s.side} d="M108 60h100v46H108z" />
        <path className={s.roof} d="M98 52h120v9H98z" />
        {GRID.map((i) => (
          <path key={i} className={s.glass} fill={glass} d={`M${122 + i * 19} 98V80a7.5 7.5 0 0 1 15 0v18z`} />
        ))}

        {/* Planta baja */}
        <path className={s.wall} d="M84 114h232v108H84z" />
        <path className={s.glass} fill={lamps.inside ?? "#20242c"} d="M108 156h38v66h-38z" />
        <path className={s.door} data-open={doorOpen || undefined} d="M108 156h38v66h-38z" />
        {lamps.door && <path fill={lamps.door} opacity=".5" d="M120 150h14l28 76H92z" />}
        <path className={s.roof} d="M96 143h64v7H96z" />
        <circle cx="127" cy="152" r="4" fill={lamps.door ?? "#5b6270"} />
        {GRID.map((i) => (
          <path key={i} className={s.glass} fill={glass} d={`M${186 + i * 28} 169h23v19h-23zm0 24h23v19h-23z`} />
        ))}
        <path className={s.side} d="M196 112h126v48H196z" />
        <path fill="#11151d" d="M236 122h46v27h-46z" />
        {live && <path stroke="#7fd4ff" strokeWidth="2.5" d="M242 130h26m-26 7h34m-34 7h18" />}
        <path className={s.roof} d="M64 105h274v10H64z" />
        <path className={s.roof} d="M74 221h252v6H74z" />

        {live && rain && <g className={s.rain}>
          {DROPS.map(({ x, y }) => <path key={x} d={`M${x} ${y}l-4 13`} />)}
        </g>}
      </svg>
      {!live && <p className={s.caption}>Conecta la placa para ver la casa en vivo</p>}
      {live && flame && <p className={s.alert} role="alert">Flama detectada</p>}
    </div>
  );
}
