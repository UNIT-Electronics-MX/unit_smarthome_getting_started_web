import { useRef, useState } from "react";
import type { SerialPortLike, Transport } from "@/vendor/esptool-js/bundle.js";
import { firmwareUrl, type FirmwareManifest } from "./manifest";
import { FIRMWARE } from "@/content/kit";
import s from "./Flasher.module.css";

type SerialNavigator = Navigator & { serial?: { requestPort(): Promise<SerialPortLike> } };
type Phase = "idle" | "working" | "done" | "error";

export function EspFlasher({ manifest }: { manifest: FirmwareManifest | null }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const logRef = useRef<string[]>([]);
  const supported = typeof navigator !== "undefined" && "serial" in navigator;

  const push = (line: string) => {
    logRef.current = [...logRef.current.slice(-80), line];
    setLog(logRef.current);
  };

  async function flash() {
    if (!manifest) return;
    const serial = (navigator as SerialNavigator).serial;
    if (!serial) return;
    let transport: Transport | undefined;
    logRef.current = []; setLog([]); setProgress(0); setPhase("working");
    try {
      // requestPort debe ir primero, dentro del clic del usuario.
      const port = await serial.requestPort();
      push("Descargando firmware...");
      const fileArray = await Promise.all(manifest.esp32.parts.map(async (p) => {
        const res = await fetch(firmwareUrl(p.path));
        if (!res.ok) throw new Error(`No se pudo descargar ${p.path}`);
        return { data: new Uint8Array(await res.arrayBuffer()), address: p.offset };
      }));
      const { ESPLoader, Transport: EspTransport } = await import("@/vendor/esptool-js/bundle.js");
      transport = new EspTransport(port);
      const loader = new ESPLoader({
        transport, baudrate: 460800,
        terminal: { clean: () => {}, write: (d) => push(d), writeLine: (d) => push(d) },
      });
      push("Conectando con el ESP32...");
      await loader.main("default_reset");
      const chip = loader.chip?.CHIP_NAME;
      if (chip !== "ESP32") throw new Error(`Se detectó ${chip ?? "otro chip"}. Revisa que el USB sea el del ESP32.`);
      const total = fileArray.reduce((n, f) => n + f.data.byteLength, 0);
      const before = fileArray.map((_, i) => fileArray.slice(0, i).reduce((n, f) => n + f.data.byteLength, 0));
      await loader.writeFlash({
        fileArray, flashMode: "keep", flashFreq: "keep", flashSize: "keep", eraseAll: false, compress: true,
        reportProgress(i, written) { setProgress(Math.round(((before[i] ?? 0) + written) / total * 100)); },
      });
      await loader.after("hard_reset");
      push("Listo. El ESP32 se reinició con el programa nuevo.");
      setPhase("done");
    } catch (e) {
      push(e instanceof Error ? e.message : String(e));
      setPhase("error");
    } finally {
      await transport?.disconnect().catch(() => {});
    }
  }

  if (!supported) {
    return <p className={s.warn}>Tu navegador no tiene Web Serial. Abre esta página en Chrome o Edge de escritorio.</p>;
  }
  if (!manifest) {
    return <p className={s.warn}>El firmware listo para cargar aún no está publicado en este sitio. Mientras tanto usa la opción de Arduino IDE de abajo.</p>;
  }
  return (
    <div className={s.flasher}>
      <button className={s.primary} onClick={flash} disabled={phase === "working"}>
        {phase === "working" ? `Cargando... ${progress}%` : phase === "done" ? "Cargar otra vez" : "Conectar y cargar ESP32"}
      </button>
      <p className={s.meta}>Firmware {manifest.version}{manifest.built ? ` · ${manifest.built}` : ""}</p>
      {phase !== "idle" && (
        <>
          <div className={s.bar} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ inlineSize: `${progress}%` }} />
          </div>
          <pre className={s.log} aria-live="polite">{log.join("\n")}</pre>
        </>
      )}
      <p className={s.hint}>{FIRMWARE.esp32.hold}</p>
    </div>
  );
}
