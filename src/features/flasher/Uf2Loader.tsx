import { useState } from "react";
import { firmwareUrl, type FirmwareManifest } from "./manifest";
import { flashRp2040, getWebUsb, selectRp2040 } from "./picoboot";
import { TransferProgress } from "./TransferProgress";
import s from "./Flasher.module.css";

interface BootDrive {
  getFileHandle(name: string, options?: { create: boolean }): Promise<{
    getFile(): Promise<File>;
    createWritable(): Promise<{ write(data: ArrayBuffer): Promise<void>; close(): Promise<void> }>;
  }>;
}
type BootWindow = Window & { showDirectoryPicker?: (options: { id: string; mode: "readwrite" }) => Promise<BootDrive> };

const INFO = "INFO_UF2.TXT";

/** La unidad desaparece cuando el RP2040 recibe el programa completo y se reinicia. */
async function driveGone(drive: BootDrive) {
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      await (await (await drive.getFileHandle(INFO)).getFile()).text();
    } catch (error) {
      if (error instanceof DOMException && error.name === "NotFoundError") return true;
      throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

/** Carga el .uf2 en el RP2040 desde el navegador, sin arrastrar archivos. */
export function Uf2Loader({ manifest, disabled = false, onBusyChange }: { manifest: FirmwareManifest | null; disabled?: boolean; onBusyChange?: (busy: boolean) => void }) {
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState<number>();
  const usb = getWebUsb();
  const { showDirectoryPicker } = window as BootWindow;

  if (!manifest) return <p className={s.warn}>El archivo .uf2 todavía no está publicado en este sitio.</p>;
  const url = firmwareUrl(manifest.rp2040.uf2);

  async function loadUsb() {
    if (!usb || disabled || working) return;
    setMessage("");
    setProgress(undefined);
    setWorking(true);
    onBusyChange?.(true);
    try {
      const device = await selectRp2040(usb);
      setMessage("Descargando MicroPython…");
      const response = await fetch(url);
      if (!response.ok) throw new Error("No se pudo descargar el firmware.");
      const uf2 = await response.arrayBuffer();
      setMessage("Preparando el RP2040…");
      await flashRp2040(device, uf2, (percent) => {
        setProgress(Math.min(99, percent));
        setMessage(percent === 100 ? "Reiniciando el RP2040…" : "Grabando MicroPython…");
      });
      setProgress(100);
      setMessage("Firmware instalado. Espera a que reinicie la placa y luego usa Conectar por USB.");
    } catch (error) {
      setMessage(error instanceof DOMException && error.name === "NotFoundError"
        ? "No se seleccionó una placa. Comprueba que el RP2040 esté en modo BOOT."
        : `No se pudo completar la instalación por WebUSB. ${error instanceof Error ? error.message : String(error)} Vuelve a entrar en modo BOOT para reintentar o usa la copia a RPI-RP2.`);
    } finally {
      setWorking(false);
      onBusyChange?.(false);
    }
  }

  async function load() {
    if (!showDirectoryPicker || disabled || working) return;
    setMessage("");
    setProgress(undefined);
    setWorking(true);
    onBusyChange?.(true);
    let drive: BootDrive;
    try {
      drive = await showDirectoryPicker.call(window, { id: "rpi-rp2", mode: "readwrite" });
    } catch (error) {
      setWorking(false);
      onBusyChange?.(false);
      setMessage(error instanceof DOMException && error.name === "SecurityError"
        ? "Abre el taller directamente en Chrome o Edge de escritorio mediante HTTPS o localhost para seleccionar la unidad."
        : "El navegador no abrió la unidad. Confirma que RPI-RP2 aparezca en el sistema, selecciónala y permite el acceso de escritura.");
      return;
    }
    try {
      const info = await drive.getFileHandle(INFO).then((file) => file.getFile()).then((file) => file.text()).catch(() => "");
      if (!info.includes("RPI-RP2")) {
        setMessage("Esa carpeta no es la unidad RPI-RP2. Pon el RP2040 en modo de carga y elige la unidad.");
        return;
      }
      setMessage("Copiando el firmware...");
      const response = await fetch(url);
      if (!response.ok) throw new Error("No se pudo descargar el firmware.");
      const data = await response.arrayBuffer();
      const file = await (await drive.getFileHandle("firmware.uf2", { create: true })).createWritable();
      await file.write(data);
      await file.close();
      if (await driveGone(drive)) {
        setProgress(100);
        setMessage("Listo. El RP2040 se reinició con el programa nuevo.");
      } else setMessage("Se copió el .uf2, pero la unidad sigue visible. Espera a que desaparezca antes de conectar por USB.");
    } catch (error) {
      setMessage(`No se pudo confirmar la instalación. ${error instanceof Error ? error.message : String(error)} Si RPI-RP2 desapareció, prueba Conectar por USB en el siguiente paso.`);
    } finally {
      setWorking(false);
      onBusyChange?.(false);
    }
  }

  return (
    <div className={s.flasher}>
      <p className={s.hint}>Mantén presionado BOOT, presiona y suelta RP-RST y luego suelta BOOT. Aparecerá la unidad USB <strong>RPI-RP2</strong>.</p>
      <button type="button" className={s.primary} onClick={loadUsb} disabled={!usb || disabled || working}>
        Instalar MicroPython por WebUSB
      </button>
      {!usb && <p className={s.warn}>Para instalar por WebUSB, abre el taller en Chrome o Edge de escritorio mediante HTTPS o localhost.</p>}
      <button type="button" className={s.secondary} onClick={load} disabled={!showDirectoryPicker || disabled || working}>
        Seleccionar RPI-RP2 y copiar .uf2
      </button>
      {showDirectoryPicker
        ? <p className={s.hint}>Para instalar por copia, selecciona la unidad <strong>RPI-RP2</strong> y concede permiso de escritura.</p>
        : <p className={s.warn}>{window.isSecureContext
            ? "Esta vista no ofrece acceso a carpetas. Abre el taller en una pestaña de Chrome o Edge de escritorio."
            : "La copia web necesita HTTPS o localhost. Abre el taller desde una de esas direcciones."}</p>}
      <p className={s.meta} role="status">{message}</p>
      {(working || progress !== undefined) && <TransferProgress label="Instalación en el RP2040" percent={progress} />}
      <p className={s.meta}>{manifest.version} · <a href={url} download>Descargar .uf2 para instalación manual</a></p>
    </div>
  );
}
