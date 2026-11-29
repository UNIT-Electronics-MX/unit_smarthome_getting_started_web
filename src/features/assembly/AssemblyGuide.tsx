import { useState } from "react";
import { CAD_MODELS } from "@/content/cad";
import { MODULES, img, type ModuleInfo } from "@/content/kit";
import { CadModelButton } from "@/features/cad/CadBrowser";
import { PinMap } from "@/features/pinmap/PinMap";
import { PinoutDetail } from "@/features/pinmap/PinoutDetail";
import { ExpandableImage } from "@/ui/ExpandableImage";
import { ManualDialog } from "@/ui/ManualDialog";
import buttons from "@/ui/ManualButton.module.css";
import { AssemblyWiringReview, HubConnection } from "./AssemblyConnections";
import { ASSEMBLY_STEPS, type AssemblyStep } from "./assemblySteps";
import s from "./AssemblyGuide.module.css";

const stepLink = (id: string) => `#armado/${id}`;

type Popup =
  { kind: "pinout"; title: string; module: ModuleInfo }
  | { kind: "hub" | "shield" | "review"; title: string };

export function AssemblyGuide({ stepId }: { stepId?: string }) {
  const index = Math.max(0, ASSEMBLY_STEPS.findIndex(({ id }) => id === stepId));
  const step = ASSEMBLY_STEPS[index] ?? ASSEMBLY_STEPS[0];
  const previous = ASSEMBLY_STEPS[index - 1];
  const next = ASSEMBLY_STEPS[index + 1];

  return (
    <section id="armado" className={s.section} aria-labelledby="assembly-title">
      <header className={s.intro}>
        <h1 id="assembly-title">Montaje de la casa</h1>
        <p>Desconecta la alimentación antes de montar los paneles.</p>
      </header>

      <nav className={s.index} aria-label="Índice de montaje">
        <ol start={2}>
          {ASSEMBLY_STEPS.map((item) => (
            <li key={item.id}>
              <a className={buttons.catalogItem} href={stepLink(item.id)} aria-current={item.id === step.id ? "step" : undefined}>
                <span className={s.stepNumber} aria-label={`Paso ${item.id}`}>{item.id.padStart(2, "0")}</span>
                {item.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <label className={s.picker}>
        <span className="visually-hidden">Seleccionar paso de montaje</span>
        <select value={step.id} onChange={(event) => { window.location.hash = stepLink(event.target.value); }}>
          {ASSEMBLY_STEPS.map((item) => <option key={item.id} value={item.id}>{`Paso ${item.id} · ${item.title}`}</option>)}
        </select>
      </label>

      <article className={s.stage} aria-labelledby="assembly-step-title">
        <header className={s.stageHead}>
          <div aria-live="polite" aria-atomic="true">
            <span className={s.stepLabel}>Paso {step.id}</span>
            <h2 id="assembly-step-title">{step.title}</h2>
          </div>
          <nav className={s.controls} aria-label="Navegación del montaje">
            <button type="button" className={buttons.button} onClick={() => {
              const connections = document.getElementById("assembly-connections");
              connections?.focus({ preventScroll: true });
              connections?.scrollIntoView({ block: "start" });
            }}>
              Conexiones
            </button>
            <a className={buttons.button} href={previous ? stepLink(previous.id) : "#servo"}>{previous ? "Anterior" : "Centrar servo"}</a>
            <a className={`${buttons.button} ${buttons.primary}`} href={next ? stepLink(next.id) : "#checklist"}>{next ? "Siguiente" : "Primer encendido"}</a>
          </nav>
        </header>

        <AssemblyStage key={step.id} step={step} />
      </article>

      <details className={`${buttons.disclosure} ${s.video}`}>
        <summary>Video del montaje completo</summary>
        <video src={img("armado.mp4")} controls muted playsInline preload="none" poster={img("casa3d.jpg")} aria-label="Animación del montaje completo" />
      </details>
    </section>
  );
}

function AssemblyStage({ step }: { step: AssemblyStep }) {
  const [popup, setPopup] = useState<Popup>();
  const models = CAD_MODELS.filter(({ id }) => step.models?.includes(id));
  const modules = (step.modules ?? []).flatMap((id) => MODULES.filter((module) => module.id === id));

  return (
    <>
      <div className={s.body}>
        <div className={s.views}>
          {step.views.map((caption, view) => (
            <figure className={s.view} key={caption}>
              <ExpandableImage src={img(`armado/${step.id}-${view + 1}.webp`)} title={caption} />
              <figcaption>{caption}</figcaption>
            </figure>
          ))}
        </div>

        <div className={s.instructions}>
          <h3>Cómo montarlo</h3>
          {step.note && <p className={s.note}>{step.note}</p>}
          <ol>
            {step.instructions.map((instruction) => <li key={instruction}>{instruction}</li>)}
          </ol>
          {step.hardware && <div className={s.hardware}><h4>Tornillería y fijaciones</h4><p>{step.hardware}</p></div>}
        </div>
      </div>

      {(modules.length > 0 || step.wiring || models.length > 0) && (
        <div className={s.resources} id="assembly-connections" tabIndex={-1} data-models={models.length > 0 || undefined}>
          {(modules.length > 0 || step.wiring) && (
            <div>
              <h3>Conexiones de este paso</h3>
              <ul className={s.connectionList}>
                {step.wiring === "control" && (
                  <li>
                    <div><strong>DualMCU ONE y Hub I2C</strong><span>Cable Qwiic a Qwiic desde el conector RP2040</span></div>
                    <button type="button" className={buttons.button} aria-haspopup="dialog" onClick={() => setPopup({ kind: "hub", title: "Conexión del Hub I2C" })}>Ver diagrama</button>
                  </li>
                )}
                {modules.map((module) => (
                  <li key={module.id}>
                    <div><strong>{module.name}</strong><span>{module.where}</span></div>
                    <button
                      type="button"
                      className={buttons.button}
                      aria-haspopup="dialog"
                      aria-label={`Ver pinout de ${module.name}`}
                      onClick={() => setPopup({ kind: "pinout", title: module.name, module })}
                    >
                      Ver pinout
                    </button>
                  </li>
                ))}
                {step.wiring === "control" && (
                  <li>
                    <div><strong>Sensor Shield V5.0</strong><span>Filas S, V y G y pines reservados</span></div>
                    <button type="button" className={buttons.button} aria-haspopup="dialog" onClick={() => setPopup({ kind: "shield", title: "Mapa de la Sensor Shield" })}>Ver mapa</button>
                  </li>
                )}
                {step.wiring === "review" && (
                  <li>
                    <div><strong>Cableado del kit</strong><span>Destinos y voltajes por componente</span></div>
                    <button type="button" className={buttons.button} aria-haspopup="dialog" onClick={() => setPopup({ kind: "review", title: "Cableado del kit" })}>Revisar conexiones</button>
                  </li>
                )}
              </ul>
            </div>
          )}
          {models.length > 0 && (
            <div>
              <h3>Modelos 3D</h3>
              <ul className={s.modelList}>
                {models.map((model) => (
                  <li key={model.id}><CadModelButton model={model} label={model.label} /></li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {popup && (
        <ManualDialog title={popup.title} onClose={() => setPopup(undefined)}>
          {popup.kind === "pinout" && <PinoutDetail module={popup.module} />}
          {popup.kind === "hub" && <HubConnection />}
          {popup.kind === "shield" && <PinMap showComponentLink={false} />}
          {popup.kind === "review" && <AssemblyWiringReview />}
        </ManualDialog>
      )}
    </>
  );
}
