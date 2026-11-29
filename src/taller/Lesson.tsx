import { useRef } from "react";
import { CHECKLIST_NOTE, FIRST_TEST, FIRMWARE, DUALMCU_REPO, NEEDS, ORDER_TIP, RULES, SERVO, SOLDERING_KITS, VALIDATE } from "@/content/kit";
import { EspFlasher } from "@/features/flasher/EspFlasher";
import { firmwareUrl, type FirmwareManifest } from "@/features/flasher/manifest";
import { Checklist } from "@/features/checklist/Checklist";
import { PinoutDetail } from "@/features/pinmap/PinoutDetail";
import { PART_INFO, type PartId, type Step } from "./steps";
import s from "./Lesson.module.css";

interface Props {
  step: Step;
  manifest: FirmwareManifest | null;
  onPart: (id: PartId) => void;
}

function Chips({ ids, onPart }: { ids: PartId[]; onPart: (id: PartId) => void }) {
  return (
    <ul className={s.chips}>
      {ids.map((id) => (
        <li key={id}><button type="button" className={s.chip} onClick={() => onPart(id)}>{PART_INFO[id].name}<span aria-hidden="true">›</span></button></li>
      ))}
    </ul>
  );
}

export function Lesson({ step, manifest, onPart }: Props) {
  const wiringHeading = useRef<HTMLHeadingElement>(null);

  switch (step.id) {
    case "piezas":
      return (
        <>
          <p className={s.lead}>Saca todo de la caja y ubica cada pieza en el banco. Toca una para ver para qué sirve y dónde va.</p>
          <h3 className={s.h}>Lo que necesitas</h3>
          <ul className={s.list}>{NEEDS.map((item) => <li key={item}>{item}</li>)}</ul>
          <p className={s.note}>¿No tienes cautín? Consulta los <a href={SOLDERING_KITS} target="_blank" rel="noreferrer">kits de cautín recomendados de UNIT Electronics</a>.</p>
          <h3 className={s.h}>Tres reglas</h3>
          <ol className={s.rules}>
            {RULES.map((rule) => <li key={rule.n}><strong>{rule.title}</strong><span>{rule.text}</span></li>)}
          </ol>
          <details className={s.details}><summary>Alimentación y voltajes</summary><ul className={s.list}>{VALIDATE.map((item) => <li key={item}>{item}</li>)}</ul></details>
        </>
      );

    case "programa":
      return (
        <>
          <p className={s.lead}>{FIRMWARE.intro}</p>
          <p className={s.note}>{FIRMWARE.buttons}</p>
          <div className={`${s.box} ${s.boxEsp}`}>
            <span className={s.tag}>ESP32 · WiFi y app</span>
            <p>{FIRMWARE.esp32.text}</p>
            <EspFlasher manifest={manifest} />
          </div>
          <div className={`${s.box} ${s.boxRp}`}>
            <span className={s.tag}>RP2040 · sensores, pantalla y servo</span>
            <ol className={s.steps}>{FIRMWARE.rp2040.steps.map((item) => <li key={item}>{item}</li>)}</ol>
            {manifest
              ? <a className={s.primary} href={firmwareUrl(manifest.rp2040.uf2)} download>Descargar firmware RP2040</a>
              : <p className={s.warn}>El archivo .uf2 todavía no está publicado. Usa la opción de Arduino IDE.</p>}
          </div>
          <p className={s.check}>{FIRMWARE.check}</p>
          <details className={s.details}>
            <summary>{FIRMWARE.ide.title}</summary>
            <p>{FIRMWARE.ide.boards} <a href={DUALMCU_REPO}>README de la DualMCU ONE</a>.</p>
            <h4 className={s.h4}>Librerías RP2040</h4>
            <p className={s.mono}>{FIRMWARE.ide.libsRp.join(" · ")}</p>
            <h4 className={s.h4}>Librerías ESP32</h4>
            <p className={s.mono}>{FIRMWARE.ide.libsEsp.join(" · ")}</p>
            <ol className={s.steps}>{FIRMWARE.ide.steps.map((item) => <li key={item}>{item}</li>)}</ol>
            <a href="#codigo">Ver el código del kit</a>
          </details>
        </>
      );

    case "servo":
      return (
        <>
          <p className={s.lead}>{SERVO.intro}</p>
          <ol className={s.numbered}>{SERVO.steps.map((item) => <li key={item}>{item}</li>)}</ol>
          <p className={s.warn}>{SERVO.fail}</p>
          <Chips ids={["dualmcu", "shield", "hub", "pca", "servo"]} onPart={onPart} />
        </>
      );

    case "conexiones":
      return (
        <>
          <p className={s.lead}>Deja la planta alta y el panel trasero B abiertos y mantén todo desenchufado mientras revisas los cables.</p>
          <p className={s.lead}>Elige un módulo en el taller o toca una fila del Shield. El panel del módulo muestra a dónde va cada cable.</p>
          <p className={s.note}>{CHECKLIST_NOTE}</p>
          <Checklist readyText="Conexiones revisadas. Ya puedes cerrar la casa." />
          <p className={s.note}>D0 y D1 quedan libres (enlace ESP32 ↔ RP2040). D2 y D3 son del bus I2C. <a href="#diagnostico">Conexiones delicadas</a></p>
          <Chips ids={["shield"]} onPart={onPart} />
        </>
      );

    case "enciende":
      return (
        <>
          <p className={s.lead}>Con las conexiones revisadas y la casa cerrada, realiza la primera prueba.</p>
          <h3 className={s.h}>Primera prueba</h3>
          <ol className={s.numbered}>{FIRST_TEST.map((item) => <li key={item}>{item}</li>)}</ol>
          <p className={s.note}>¿Algo no responde? Revisa el <a href="#diagnostico">diagnóstico</a>.</p>
        </>
      );
  }

  const a = step.assembly;
  if (!a) return null;
  const modules = a.modules?.map((id) => PART_INFO[id].module!);
  const hasWiring = Boolean(a.connections?.length || modules?.length);

  return (
    <>
      {hasWiring && (
        <div className={s.assemblyHead}>
          <h3 className={s.h}>Montaje</h3>
          <button type="button" className={s.wireJump} onClick={() => {
            wiringHeading.current?.focus({ preventScroll: true });
            wiringHeading.current?.scrollIntoView({ block: "start" });
          }}>Ver cableado del paso</button>
        </div>
      )}
      {a.id === "2" && <p className={s.tip}>{ORDER_TIP}</p>}
      <ol className={s.numbered}>{a.instructions.map((item) => <li key={item}>{item}</li>)}</ol>
      {hasWiring && (
        <section className={s.stepWiring} aria-labelledby="step-wiring">
          <h3 id="step-wiring" ref={wiringHeading} tabIndex={-1}>Cableado de este paso</h3>
          {a.connections && <ul className={s.list}>{a.connections.map((item) => <li key={item}>{item}</li>)}</ul>}
          {modules?.map((module) => (
            <details key={module.id} className={s.moduleWiring}>
              <summary><span>{module.name}<small>{module.where}</small></span></summary>
              <div className={s.modulePinout}><PinoutDetail module={module} showDestination={false} /></div>
            </details>
          ))}
          {a.wiring === "control" && <Chips ids={["dualmcu", "hub", "shield"]} onPart={onPart} />}
        </section>
      )}
      {a.hardware && <div className={s.hardware}><span className={s.tag}>Tornillería</span><p>{a.hardware}</p></div>}
      {a.note && <p className={s.note}>{a.note}</p>}
    </>
  );
}
