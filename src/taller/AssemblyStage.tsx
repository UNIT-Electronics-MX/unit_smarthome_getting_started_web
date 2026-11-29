import { useLayoutEffect, useRef, useState } from "react";
import { DiagramScaleControls, type DiagramScale } from "@/ui/DiagramViewport";
import { HouseStage } from "./HouseStage";
import { ReferenceStage } from "./Stages";
import { partIdOf, type PartId, type Stage } from "./steps";
import s from "./Taller.module.css";

export function AssemblyStage({ stage, title, onPick }: {
  stage: Extract<Stage, { kind: "house" }>;
  title: string;
  onPick: (id: PartId) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [scale, setScale] = useState<DiagramScale>(100);
  const [hover, setHover] = useState<string>();
  const swapButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const view = flipped ? (stage.view === "front" ? "back" : "front") : stage.view;

  useLayoutEffect(() => {
    if (restoreFocus.current) swapButton.current?.focus({ preventScroll: true });
    restoreFocus.current = false;
  }, [expanded]);

  const toggleSize = () => {
    restoreFocus.current = true;
    setExpanded(!expanded);
    setHover(undefined);
  };

  const rotate = (
    <button type="button" className={s.tool} aria-pressed={flipped} aria-label="Girar la vista interactiva"
      onClick={() => { setFlipped((value) => !value); setHover(undefined); }}>
      Girar
    </button>
  );
  const model = (
    <HouseStage assembled={stage.assembled} view={view} scale={expanded ? scale : undefined} lit={stage.lit} highlight={!stage.lit}
      onPick={(pick) => onPick(partIdOf(pick))} onHover={setHover}
      label={`Montaje hasta ${title}, vista ${view === "front" ? "de frente" : "desde atrás"}`} />
  );
  const hint = hover ?? (stage.lit ? "Kit en funcionamiento" : "En amarillo, las piezas nuevas.");

  return (
    <ReferenceStage images={stage.images}
      preview={!expanded && (
        <aside className={s.preview} aria-label="Vista interactiva">
          <header className={s.previewHead}><h3>Vista interactiva</h3>{rotate}</header>
          <div className={s.previewModel}>{model}</div>
          <p className={s.previewHint}>{hint}</p>
          <button ref={swapButton} className={`${s.tool} ${s.previewExpand}`} type="button"
            aria-label="Ampliar la vista interactiva" onClick={toggleSize}>Ampliar vista</button>
        </aside>
      )}
      main={expanded ? (
        <section className={s.expandedModel} aria-label="Vista interactiva ampliada">
          <header className={s.modelToolbar}>
            <button ref={swapButton} type="button" className={s.tool} onClick={toggleSize}>Volver al render</button>
            {rotate}
            <DiagramScaleControls scale={scale} onScale={setScale} />
          </header>
          <div className={s.modelCanvas}>{model}</div>
          <p className={s.modelHint}>{hint}</p>
        </section>
      ) : undefined}
    />
  );
}
