import { PCA9685_TOP } from "@/content/cad";
import { partPhoto } from "@/content/partImages";
import type { ModuleId } from "@/content/kit";
import s from "./ConnectionStage.module.css";

export function usesPcaChannelMap(id?: ModuleId) {
  return id === "pca" || id === "servo" || id === "motor";
}

const HEADER = [
  { pin: "GND", y: 115, color: "var(--w-gnd)" },
  { pin: "SCL", y: 147, color: "var(--w-scl)" },
  { pin: "SDA", y: 163, color: "var(--w-sda)" },
  { pin: "VCC", y: 179, color: "var(--w-vcc)" },
];

const CHANNELS = [
  { label: "CH1", x: 284, color: "var(--w-sig2)" },
  { label: "CH2", x: 300, color: "var(--w-sig3)" },
];

const SERVO_WIRES = [
  { pin: "PWM", cable: "Naranja", y: 284, color: "var(--w-scl)" },
  { pin: "V+ (3.3 V)", cable: "Rojo", y: 313, color: "var(--w-vcc)" },
  { pin: "GND", cable: "Café", y: 342, color: "var(--servo-gnd)" },
];

export function PcaChannelMap({ module = "pca" }: { module?: ModuleId }) {
  const showServo = module === "servo";
  const showMotor = module === "motor";


  return (
    <figure className={s.pcaMap}>
      <svg viewBox={showServo ? "0 0 620 365" : showMotor ? "0 0 620 291" : "0 0 620 245"} role="img"
        aria-label={
          "PCA9685. El Hub I²C alimenta VCC a 3.3 V y el Shield adaptado alimenta V+ a 3.3 V. " +
          (showServo ? "Servo SG90 a CH0: naranja a PWM, rojo a V+ para la prueba a 3.3 V y café a GND." : "")
        }>
        <image href={PCA9685_TOP} x="172" y="65" width="448" height="170" />
        <text x="8" y="88" className={s.pcaLabel}>Desde el Hub I2C</text>
        {HEADER.map(({ pin, y, color }) => (
          <g key={pin}>
            <text x="8" y={y + 5} className={s.pcaLabel}>{pin === "VCC" ? "VCC = 3.3 V" : pin}</text>
            <path d={`M108 ${y}H218`} stroke={color} strokeWidth="2" />
            <circle cx="218" cy={y} r="4" fill={color} stroke="#fff" strokeWidth="1.5" />
          </g>
        ))}
        <text x="424" y="20" textAnchor="middle" className={s.pcaLabel}>Bornera · desde el Shield adaptado</text>
        <text x="402" y="44" textAnchor="end" className={s.pcaLabel}>V+ = 3.3 V</text>
        <text x="447" y="44" className={s.pcaLabel}>GND</text>
        <path d="M402 50H413V94" stroke="var(--w-vcc)" strokeWidth="2" fill="none" />
        <path d="M447 50H436V95" stroke="var(--w-gnd)" strokeWidth="2" fill="none" />
        {showServo && (
          <g className={s.servoConnection}>
            <rect x="261" y="190" width="14" height="45" rx="4" fill="none" stroke="var(--w-scl)" strokeWidth="2.5" />
            <path d="M268 235V250" stroke="var(--w-scl)" strokeWidth="2" />
            <text x="268" y="265" textAnchor="middle" className={s.pcaLabel}>Salida CH0 del PCA9685</text>
            <text x="525" y="265" textAnchor="middle" className={s.pcaLabel}>Servo SG90</text>
            <image href={partPhoto("servo")} x="472" y="272" width="106" height="85" />
            {SERVO_WIRES.map(({ pin, cable, y, color }) => (
              <g key={pin}>
                <text x="223" y={y + 5} textAnchor="end" className={s.pcaLabel}>{pin}</text>
                <path d={`M234 ${y}H343`} stroke={color} strokeWidth="3" strokeLinecap="round" />
                <circle cx="234" cy={y} r="3" fill={color} />
                <circle cx="343" cy={y} r="3" fill={color} />
                <text x="355" y={y + 5} className={s.pcaLabel}>{cable}</text>
              </g>
            ))}
          </g>
        )}
        {showMotor && CHANNELS.map(({ label, x, color }) => {
          const usesPower = label === "CH1";
          const labelX = usesPower ? 311 : 396;
          return (
            <g key={label}>
              <circle cx={x} cy="198" r="4" fill={color} stroke="#fff" strokeWidth="1.5" />
              {usesPower && (
                <>
                  <circle cx={x} cy="212" r="4" fill="var(--w-vcc)" stroke="#fff" strokeWidth="1.5" />
                  <circle cx={x} cy="228" r="4" fill="var(--w-gnd)" stroke="#fff" strokeWidth="1.5" />
                </>
              )}
              <path d={`M${x} ${usesPower ? 234 : 205}V241L${labelX} 258`} stroke={color} strokeWidth="2" fill="none" />
              <text x={labelX} y="280" textAnchor="middle" className={s.pinName}>{label}</text>
            </g>
          );
        })}
      </svg>
      {(showServo || showMotor) && <figcaption>
        {showServo && <p>El cable rojo a V+ corresponde a la prueba a 3.3 V. Para alimentar el SG90 dentro de su rango de 4.8–6 V, lleva el rojo a una fuente independiente con tierra común.</p>}
        {showMotor && <p><strong>CH1 y CH2 · MX1508.</strong> PWM de CH1 a IN1 y PWM de CH2 a IN2. V+ y GND de CH1 alimentan el puente H. Los dos cables del motor van a MOTOR A.</p>}
      </figcaption>}
    </figure>
  );
}
