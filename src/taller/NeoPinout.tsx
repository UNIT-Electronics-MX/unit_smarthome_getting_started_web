import s from "./ConnectionStage.module.css";

const ROWS = [
  { y: 98, input: "5V", output: "5V", source: "Fuente de 5 V", next: "5V", color: "var(--w-vcc)" },
  { y: 136, input: "DI", output: "DO", source: "Shield A4–S", next: "DI", color: "var(--w-sig1)" },
  { y: 174, input: "GND", output: "GND", source: "Shield A4–G", next: "GND", color: "var(--w-gnd)" },
];

export function NeoPinout() {
  return (
    <figure className={s.physicalPinout}>
      <svg viewBox="0 0 580 212" role="img" aria-label="WS2812 visto de frente. Izquierda: 5V, DI y GND. Derecha: 5V, DO y GND. Para el LED 1, usa 5 V regulados, señal A4 S y tierra A4 G.">
        <rect x="182" y="20" width="216" height="172" rx="8" fill="#a92531" />
        <circle cx="205" cy="43" r="12" fill="var(--surface)" />
        <circle cx="375" cy="43" r="12" fill="var(--surface)" />
        <text x="290" y="55" textAnchor="middle" fontSize="20" fill="#fff">WS2812</text>
        <rect x="264" y="105" width="52" height="52" rx="4" fill="#f8f5ed" />
        <circle cx="290" cy="131" r="16" fill="#e3d7ae" />
        {ROWS.map(({ y, input, output, source, next, color }) => (
          <g key={input}>
            <text x="8" y={y + 6} className={s.pinDestination}>{source}</text>
            <text x="217" y={y + 6} fontSize="16" fill="#fff">{input}</text>
            <text x="363" y={y + 6} textAnchor="end" fontSize="16" fill="#fff">{output}</text>
            <text x="443" y={y + 6} className={s.pinDestination}>{next}</text>
            <path d={`M150 ${y}H198 M382 ${y}H433`} stroke={color} strokeWidth="3" />
            <circle cx="198" cy={y} r="6" fill={color} stroke="#fff" />
            <circle cx="382" cy={y} r="6" fill={color} stroke="#fff" />
          </g>
        ))}
        <text x="8" y="55" className={s.pinName}>Entrada al LED 1</text>
        <text x="421" y="55" className={s.pinName}>Al siguiente LED</text>
      </svg>
      <figcaption>
        <strong>Datos:</strong> A4–S → DI del LED 1. DO del LED 1 → DI del LED 2. DO del LED 2 → DI del LED 3 (panel J). El DO del LED 3 queda libre.
        <br />
        <strong>Alimentación:</strong> une 5V con 5V y GND con GND en los tres LED. Comparte tierra con A4–G. Usa 5 V regulados para la cadena si el Shield está adaptado a 3.3 V.
      </figcaption>
    </figure>
  );
}
