import { useLayoutEffect, useRef, useState } from "react";
import { CASA_PART_NODES } from "@/content/casa";
import { DiagramScaleControls, type DiagramScale } from "@/ui/DiagramViewport";
import { Casa3D } from "./Casa3D";
import { HouseStage } from "./HouseStage";
import { ReferenceStage } from "./Stages";
import { PART_INFO, partIdOf, type PartId, type Stage } from "./steps";
import s from "./Taller.module.css";

type Main = "casa" | "renders" | "ilustracion";

export function AssemblyStage({ stage, title, focus, onPick }: {
  stage: Extract<Stage, { kind: "house" }>;
  title: string;
  /** Pieza abierta en la ficha: se resalta y encuadra en la casa 3D. */
  focus?: PartId;
  onPick: (id: PartId) => void;
}) {
  // La casa 3D es la vista principal; los renders y la ilustración ampliada quedan a un botón.
  const [main, setMain] = useState<Main>("casa");
  const [flipped, setFlipped] = useState(false);
  const [scale, setScale] = useState<DiagramScale>(100);
  const [hover, setHover] = useState<string>();
  const swapButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const view = flipped ? (stage.view === "front" ? "back" : "front") : stage.view;
  const focusNodes = focus ? CASA_PART_NODES[focus] ?? [] : [];

  useLayoutEffect(() => {
    if (restoreFocus.current) swapButton.current?.focus({ preventScroll: true });
    restoreFocus.current = false;
  }, [main]);

  const show = (next: Main) => {
    restoreFocus.current = true;
    setMain(next);
    setHover(undefined);
  };

  const rotate = (
    <button type="button" className={s.tool} aria-pressed={flipped} aria-label="Girar la vista"
      onClick={() => { setFlipped((value) => !value); setHover(undefined); }}>
      Girar
    </button>
  );
  const views = (
    <div className={s.viewSwitch} role="group" aria-label="Vista del paso">
      <button type="button" className={s.tool} aria-pressed={main === "casa"} onClick={() => show("casa")}>Casa 3D</button>
      <button type="button" className={s.tool} aria-pressed={main === "renders"} onClick={() => show("renders")}>Renders</button>
      <button type="button" className={s.tool} aria-pressed={main === "ilustracion"} onClick={() => show("ilustracion")}>Ilustración</button>
    </div>
  );
  const illustration = (
    <HouseStage assembled={stage.assembled} view={view} scale={main === "ilustracion" ? scale : undefined} lit={stage.lit} highlight={!stage.lit}
      onPick={(pick) => onPick(partIdOf(pick))} onHover={setHover}
      label={`Montaje hasta ${title}, vista ${view === "front" ? "de frente" : "desde atrás"}`} />
  );
  const hint = hover ?? (stage.lit ? "Kit en funcionamiento" : "En amarillo, las piezas nuevas.");
  const casaHint = focus && focusNodes.length
    ? `En azul, ${PART_INFO[focus].name} y su cable.`
    : stage.lit ? "Casa completa. Arrastra para girar." : "Con color pleno, las piezas de este paso; lo anterior se ve más oscuro.";

  return (
    <ReferenceStage images={stage.images}
      preview={main !== "ilustracion" && (
        <aside className={s.preview} aria-label="Selector de piezas">
          <header className={s.previewHead}><h3>Toca una pieza</h3>{rotate}</header>
          <div className={s.previewModel}>{illustration}</div>
          <p className={s.previewHint}>{hint}</p>
          <button ref={main === "renders" ? swapButton : undefined} className={`${s.tool} ${s.previewExpand}`} type="button"
            onClick={() => show(main === "casa" ? "renders" : "casa")}>
            {main === "casa" ? "Ver renders" : "Ver casa 3D"}
          </button>
        </aside>
      )}
      main={main === "renders" ? undefined : (
        <section className={s.expandedModel} aria-label={main === "casa" ? "Casa en 3D" : "Ilustración ampliada"}>
          <header className={s.modelToolbar}>
            {views}
            {rotate}
            {main === "ilustracion" && <DiagramScaleControls scale={scale} onScale={setScale} />}
          </header>
          <div className={s.modelCanvas}>
            {main === "casa"
              ? <Casa3D assembled={stage.assembled} current={stage.lit ? undefined : stage.assembled.at(-1)} focus={focusNodes}
                  back={view === "back"} label={`Casa en 3D hasta ${title}`} />
              : illustration}
          </div>
          <p className={s.modelHint}>{main === "casa" ? `${casaHint} Arrastra para girar y usa el zoom.` : hint}</p>
        </section>
      )}
    />
  );
}
