import { CAD_MODELS, COMPONENT_CAD } from "@/content/cad";
import { img } from "@/content/kit";
import { partImage, partPhoto } from "@/content/partImages";
import { CadModelButton } from "@/features/cad/CadBrowser";
import { PcaInputWiring } from "@/features/pinmap/PinoutDetail";
import { WiringDiagram } from "@/features/pinmap/WiringDiagram";
import { ExpandableImage } from "@/ui/ExpandableImage";
import { Board, BOARD_H, BOARD_W } from "./Board";
import { PART_INFO, STEPS, type PartId } from "./steps";
import s from "./Lesson.module.css";

/** Ficha de una pieza: reemplaza la lección mientras está abierta (Atrás o Esc regresa). */
export function PartView({ id, currentStep, onBack, onGo }: { id: PartId; currentStep: string; onBack: () => void; onGo: (stepId: string) => void }) {
  const part = PART_INFO[id];
  const module = part.module;
  const model = module && CAD_MODELS.find(({ id }) => id === COMPONENT_CAD[module.id]);
  const photo = partPhoto(part.art) ?? partImage(part.art)?.src;
  const extra = id === "shield"
    ? { src: img("armado/8-4.webp"), title: "Sensor Shield V5 montado en la pared Q" }
    : id === "motor"
      ? { src: partPhoto("dcmotor"), title: "Motor DC con hélice" }
      : undefined;
  const mount = STEPS.findIndex((step) => step.id === part.step);
  return (
    <>
      <button type="button" className={s.back} onClick={onBack}><span aria-hidden="true">←</span> Volver al paso <kbd>Esc</kbd></button>
      <h2 className={s.partName} id="part-name">{part.name}</h2>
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
      {module && (
        <>
          <h3 className={s.h}>Cableado</h3>
          {module.id === "pca" ? <PcaInputWiring /> : <WiringDiagram module={module} />}
          {module.danger && <p className={s.warn}>{module.danger}</p>}
          {module.note && <p className={s.note}>{module.note}</p>}
          <h3 className={s.h}>Cómo probarlo</h3>
          <p>{module.test}</p>
        </>
      )}
      {mount >= 0 && part.step !== currentStep && (
        <button type="button" className={s.primary} onClick={() => onGo(part.step)}>Ir al paso {mount + 1}: {STEPS[mount]!.title}</button>
      )}
    </>
  );
}

export const isPartId = (value: string | undefined): value is PartId => !!value && value in PART_INFO;
