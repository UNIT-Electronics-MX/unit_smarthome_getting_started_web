import { useEffect, useRef, useState } from "react";
import type { SerialPortLike, Transport } from "@/vendor/esptool-js/bundle.js";
import { firmwareUrl, type FirmwareManifest } from "./manifest";
import { FIRMWARE } from "@/content/kit";
import { pendingPercent, TransferProgress } from "./TransferProgress";
import s from "./Flasher.module.css";

type SerialNavigator = Navigator & { serial?: { requestPort(): Promise<SerialPortLike> } };
type Phase = "idle" | "working" | "done" | "error";

export function EspFlasher({ manifest, disabled = false, onBusyChange }: { manifest: FirmwareManifest | null; disabled?: boolean; onBusyChange?: (busy: boolean) => void }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const logRef = useRef<HTMLPreElement>(null);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const element = logRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [log]);
  const supported = typeof navigator !== "undefined" && "serial" in navigator;

  const push = (line: string) => setLog((previous) => [...previous.slice(-80), line]);

  function report(message: string) {
    setStatus(message);
    push(message);
  }

  async function flash() {
    if (!manifest || disabled || phase === "working") return;
    const serial = (navigator as SerialNavigator).serial;
    if (!serial) return;
    let transport: Transport | undefined;
    setLog([]); setProgress(0); setPhase("working");
    setStatus("Selecciona el puerto del ESP32.");
    onBusyChange?.(true);
    try {
      // requestPort debe ir primero, dentro del clic del usuario.
      const port = await serial.requestPort();
      report("Descargando firmware…");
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
      report("Conectando con el ESP32…");
      await loader.main("default_reset");
      const chip = loader.chip?.CHIP_NAME;
      if (chip !== "ESP32") throw new Error(`Se detectó ${chip ?? "otro chip"}. Revisa que el USB sea el del ESP32.`);
      if (manifest.esp32.erase) {
        report("Borrando la memoria…");
        await loader.eraseFlash();
      }
      const total = fileArray.reduce((n, f) => n + f.data.byteLength, 0);
      const before = fileArray.map((_, i) => fileArray.slice(0, i).reduce((n, f) => n + f.data.byteLength, 0));
      report("Grabando firmware…");
      await loader.writeFlash({
        fileArray, flashMode: "keep", flashFreq: "keep", flashSize: "keep", eraseAll: false, compress: true,
        reportProgress(i, written, partTotal) {
          const part = fileArray[i];
          if (!part || partTotal <= 0) return;
          // esptool reports bytes of the compressed part when compression is enabled.
          const fraction = Math.max(0, Math.min(1, written / partTotal));
          const next = pendingPercent(before[i]! + fraction * part.data.byteLength, total);
          setProgress((previous) => Math.max(previous, next));
        },
      });
      report("Reiniciando el ESP32…");
      await loader.after("hard_reset");
      setProgress(100);
      report("Firmware instalado. El ESP32 se reinició.");
      setPhase("done");
    } catch (e) {
      report(e instanceof Error ? e.message : String(e));
      setPhase("error");
    } finally {
      await transport?.disconnect().catch(() => {});
      onBusyChange?.(false);
    }
  }

  if (!supported) {
    return <p className={s.warn}>Tu navegador no tiene Web Serial. Abre esta página en Chrome o Edge de escritorio.</p>;
  }
  if (!manifest) {
    return <p className={s.warn}>El firmware listo para cargar aún no está publicado en este sitio.</p>;
  }
  return (
    <div className={s.flasher}>
      <button className={s.primary} onClick={flash} disabled={disabled || phase === "working"}>
        {phase === "working" ? "Instalando MicroPython…" : phase === "done" ? "Cargar otra vez" : "Conectar y cargar ESP32"}
      </button>
      {manifest.esp32.erase && <p className={s.hint}>Se borra todo lo guardado en el ESP32, incluida la red Wi-Fi.</p>}
      <p className={s.meta}>{manifest.version}{manifest.built ? ` · ${manifest.built}` : ""}</p>
      {phase !== "idle" && (
        <>
          <p className={s.meta} role="status">{status}</p>
          <TransferProgress label="Instalación en el ESP32" percent={progress} />
          <pre ref={logRef} className={s.log} aria-label="Registro de instalación">{log.join("\n")}</pre>
        </>
      )}
      <p className={s.hint}>{FIRMWARE.esp32.hold}</p>
    </div>
  );
}
