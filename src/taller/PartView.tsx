import { useState } from "react";
import { CASA_ALL_STEPS, CASA_PART_NODES } from "@/content/casa";
import { CAD_MODELS, COMPONENT_CAD } from "@/content/cad";
import { img } from "@/content/kit";
import { partImage, partPhoto } from "@/content/partImages";
import { HubConnection } from "@/features/assembly/AssemblyConnections";
import { CadModelButton } from "@/features/cad/CadBrowser";
import { PcaInputWiring } from "@/features/pinmap/PinoutDetail";
import { WiringDiagram } from "@/features/pinmap/WiringDiagram";
import { TEST_AT_END } from "@/features/micropython/moduleChecks";
import { ManualDialog } from "@/ui/ManualDialog";
import { ExpandableImage } from "@/ui/ExpandableImage";
import { Casa3D } from "./Casa3D";
import { Board, BOARD_H, BOARD_W } from "./Board";
import { PART_INFO, STEPS, type PartId } from "./steps";
import s from "./Lesson.module.css";

/** Ficha de una pieza: reemplaza la lección mientras está abierta (Atrás o Esc regresa). */
export function PartView({ id, currentStep, onBack, onLoadInViewer, connectionsInViewer = false }: {
  id: PartId;
  currentStep: string;
  onBack: () => void;
  onLoadInViewer?: () => void;
  connectionsInViewer?: boolean;
}) {
  const [showConnections, setShowConnections] = useState(false);
  const [largeDiagram, setLargeDiagram] = useState(false);
  const part = PART_INFO[id];
  const module = part.module;
  const testAtEnd = module && TEST_AT_END.includes(module.id);
  const model = module && CAD_MODELS.find(({ id }) => id === COMPONENT_CAD[module.id]);
  const photo = partPhoto(part.art) ?? partImage(part.art)?.src;
  const extra = id === "shield"
    ? { src: img("armado/8-4.webp"), title: "Sensor Shield V5 montado en la pared Q" }
    : id === "motor"
      ? { src: partPhoto("dcmotor"), title: "Motor DC con hélice" }
      : undefined;
  const mount = STEPS.find((step) => step.id === part.step);
  const opensViewer = Boolean(onLoadInViewer);
  function openConnections() {
    if (onLoadInViewer) {
      onLoadInViewer();
    } else {
      setLargeDiagram(false);
      setShowConnections(true);
    }
  }
  return (
    <>
      <button type="button" className={s.back} onClick={onBack}>
        <span aria-hidden="true">←</span> {currentStep === "piezas" ? "Volver a módulos" : "Volver al paso"} <kbd>Esc</kbd>
      </button>
      <h2 className={s.partName} id="part-name" tabIndex={-1}>{part.name}</h2>
      {!connectionsInViewer && (
        <button type="button" className={s.wiringAction} aria-haspopup={opensViewer ? undefined : "dialog"} onClick={openConnections}>
          Ir a conexiones
        </button>
      )}
      <div className={s.partHead}>
        {photo
          ? <ExpandableImage src={photo} title={id === "motor" ? "Puente H MX1508" : part.name} compact />
          : <svg viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} aria-hidden="true" className={s.partArt}><Board part={part.art} w={BOARD_W} h={BOARD_H} /></svg>}
        {extra?.src && <ExpandableImage src={extra.src} title={extra.title} compact />}
      </div>
      {model && <CadModelButton model={model} />}
      <p className={s.lead}>{part.summary}</p>
      <h3 className={s.h}>Dónde va</h3>
      <p className={s.where}>{part.where}</p>
      <h3 className={s.h}>Cómo probarlo</h3>
      {module && <p>{module.test}</p>}
      {id === "hub" && <p>Enchufa un periférico I2C que tengas a mano y ejecuta el escaneo. Busca 0x3C para la OLED, 0x38 para el AHT10 o 0x40 para el PCA9685.</p>}
      {id === "dualmcu" && <p>Con MicroPython instalado, conecta la placa por USB y ejecuta «Hola, Smart Home». La consola debe mostrar tres líneas.</p>}
      {id === "shield" && <p>Con el Shield adaptado, verifica con un multímetro que V dé 3.3 V respecto a G antes de conectar un módulo.</p>}
      {(module || id === "dualmcu" || id === "hub") && (
        <div className={s.partActions}>
          {testAtEnd
            ? <a className={s.primary} href="#paso/enciende">Ir al primer encendido</a>
            : <a className={s.primary} href={`#codigo/${id}`}>Editar y probar código</a>}
        </div>
      )}
      {id === "shield" && <a className={s.primary} href="#paso/shield-3v3">Ver cómo verificar el Shield</a>}
      {showConnections && (
        <ManualDialog wide title={`Conexiones de ${part.name}`} onClose={() => setShowConnections(false)}>
          <div className={s.connectionToolbar}>
            <button type="button" className={s.wiringAction} aria-pressed={largeDiagram} onClick={() => setLargeDiagram(!largeDiagram)}>
              {largeDiagram ? "Ver render y cableado" : "Ampliar cableado"}
            </button>
          </div>
          <div className={s.connectionPreview} data-diagram-only={largeDiagram || undefined}>
            <div className={s.connectionModel} hidden={largeDiagram}>
              <Casa3D compact assembled={CASA_ALL_STEPS} focus={CASA_PART_NODES[id]} label={`Ubicación de ${part.name} en la casa`} />
            </div>
            <div className={s.connectionDetails}>
              <PartConnectionDetails id={id} />
              <div className={s.partActions}>
                {mount && part.step !== currentStep && (
                  <a className={s.primary} href={`#paso/${part.step}`}>Ver paso de montaje</a>
                )}
              </div>
            </div>
          </div>
        </ManualDialog>
      )}
    </>
  );
}

export function PartConnectionDetails({ id }: { id: PartId }) {
  const part = PART_INFO[id];
  const module = part.module;
  return (
    <>
      <p className={s.where}>{part.where}</p>
      {module?.id === "pca" ? <PcaInputWiring /> : module ? <WiringDiagram module={module} /> : null}
      {(id === "hub" || id === "dualmcu") && <HubConnection />}
      {id === "dualmcu" && <p>El USB-C se usa para programar y probar. La alimentación de 12 V entra por el jack de la placa.</p>}
      {id === "shield" && <p>Encaja el Shield sobre la DualMCU ONE después de <a href="#paso/shield-3v3">adaptarlo a 3.3 V</a>.</p>}
      {module?.danger && <p className={s.warn}>{module.danger}</p>}
      {module?.note && <p className={s.note}>{module.note}</p>}
    </>
  );
}

export const isPartId = (value: string | undefined): value is PartId => !!value && Object.hasOwn(PART_INFO, value);
