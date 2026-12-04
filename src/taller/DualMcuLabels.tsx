import type { Platform } from "@/features/micropython/repl";
import s from "./DualMcuLabels.module.css";

// X7 and switches S4/S3 (RP2040), S2/S1 (ESP32) in dualmcu.glb, in meters.
const USB = { id: "usb", position: "0.00381m 0.0048m -0.041148m", label: "USB-C" };
const MARKERS = {
  rp2: [
    USB,
    { id: "reset", position: "0.002794m 0.004m -0.050536m", label: "RP-RST" },
    { id: "boot", position: "0.005969m 0.004m -0.050536m", label: "BOOT" },
  ],
  esp32: [
    USB,
    { id: "boot", position: "0.029591m 0.004m -0.017272m", label: "FLASH" },
    { id: "reset", position: "0.03302m 0.004m -0.017272m", label: "RST" },
  ],
};

export function DualMcuLabels({ board }: { board: Platform }) {
  return (
    <>
      {MARKERS[board].map(({ id, position, label }) => (
        <span key={`${board}-${id}`} slot={`hotspot-${board}-${id}`} className={s.anchor} data-marker={id}
          data-position={position} data-normal="0 1 0" data-visibility-attribute="visible">
          <span className={s.label}>{label}</span>
        </span>
      ))}
    </>
  );
}
