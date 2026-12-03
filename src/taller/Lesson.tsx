import smartHomeSketch from "../../examples/SmartHome_RP2040/SmartHome_RP2040.ino?url";
import { useRef } from "react";
import { CHECKLIST_NOTE, FIRST_TEST, FIRMWARE, FUTURE_MODULES, DUALMCU_REPO, NEEDS, ORDER_TIP, RULES, SERVO, SERVO_CENTERING, SERVO_POWER_NOTE, SOLDERING_KITS, VALIDATE, type ModuleId } from "@/content/kit";
import { EspFlasher } from "@/features/flasher/EspFlasher";
import { firmwareUrl, type FirmwareManifest } from "@/features/flasher/manifest";
import { Checklist } from "@/features/checklist/Checklist";
import { PART_INFO, STARTER_MOUNT, type PartId, type Step } from "./steps";
import s from "./Lesson.module.css";

interface Props {
  step: Step;
  manifest: FirmwareManifest | null;
  onPart: (id: PartId) => void;
  onSelectModule: (id: ModuleId) => void;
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

export function Lesson({ step, manifest, onPart, onSelectModule }: Props) {
  const wiringHeading = useRef<HTMLHeadingElement>(null);

  switch (step.id) {
    case "piezas":
      return (
        <>
          <p className={s.lead}>Ubica en el kit las piezas del banco. Toca una para ver para qué sirve y dónde va. Guarda los módulos que se describen en <a href="#paso/enciende">Futuras ampliaciones</a>.</p>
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
          <p className={s.note}>Carga el firmware con el shield desmontado. El <a href="#paso/shield-3v3">paso 3</a> muestra cómo adaptarlo a 3.3 V antes de montarlo.</p>
          <p className={s.lead}>{FIRMWARE.intro}</p>
          <p className={s.note}>{FIRMWARE.buttons}</p>
          <div className={`${s.box} ${s.boxEsp}`}>
            <span className={s.tag}>ESP32 · referencia del kit original</span>
            <p>El firmware del ESP32 corresponde al kit original. El sketch RP2040 del taller funciona de forma local y queda pendiente la integración con la app.</p>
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
            <p><a href={smartHomeSketch} download="SmartHome_RP2040.ino">Descargar SmartHome_RP2040.ino</a></p>
            <p>{FIRMWARE.ide.boards} <a href={DUALMCU_REPO}>README de la DualMCU ONE</a>.</p>
            <h4 className={s.h4}>Librerías RP2040</h4>
            <p className={s.mono}>{FIRMWARE.ide.libsRp.join(" · ")}</p>
            <ol className={s.steps}>{FIRMWARE.ide.steps.map((item) => <li key={item}>{item}</li>)}</ol>
            <a href="#codigo">Ver el código del kit</a>
          </details>
        </>
      );

    case "shield-3v3":
      return (
        <>
          <p className={s.lead}>Los GPIO de la DualMCU ONE usan lógica de 3.3 V. Antes de montar el Sensor Shield V5 hay que quitarle el pin de 5 V y puentearlo a 3V3.</p>
          <p className={s.warn}>Hazlo con todo desconectado: sin USB y sin el eliminador de 12 V. Las señales de 5 V pueden dañar el ESP32 y el RP2040.</p>
          <h3 className={s.h}>Quita el pin de 5 V</h3>
          <ol className={s.numbered}>
            <li>Retira el Shield de la DualMCU ONE si ya lo habías encajado.</li>
            <li>Ubica el header POWER del Shield (RESET, 3V3, 5V, GND, GND, Vin). El 3V3 va primero y el 5V justo después, igual que en la DualMCU ONE. Guíate por la serigrafía, porque puede cambiar según la revisión de la placa.</li>
            <li>Corta ese pin por debajo, a ras de la placa del Shield. Así el Shield ya no toma los 5 V de la DualMCU ONE.</li>
          </ol>
          <h3 className={s.h}>Puentea a 3.3 V</h3>
          <ol className={s.numbered}>
            <li>Por arriba del Shield, suelda un cable corto del pad 5V al pin 3V3 de al lado.</li>
            <li>Revisa que la soldadura no toque los pines vecinos.</li>
          </ol>
          <h3 className={s.h}>Comprueba con el multímetro</h3>
          <ol className={s.numbered}>
            <li>En modo continuidad, el pad puenteado debe sonar contra 3V3.</li>
            <li>El pad no debe tener continuidad con el pin de 5 V de la DualMCU ONE ni con G.</li>
          </ol>
          <p className={s.note}>Con el puente, la fila V (pines rojos) y la bornera 5V del Shield quedan en 3.3 V. No conectes una fuente de 5 V a esa bornera; los periféricos que necesiten 5 V van con alimentación separada.</p>
          <Chips ids={["shield", "dualmcu"]} onPart={onPart} />
          <h3 className={s.h}>Carga las pruebas de armado en el RP2040</h3>
          <p>Si todavía no lo cargaste, guarda <code>SmartHome_RP2040.ino</code> en una carpeta llamada <code>SmartHome_RP2040</code>. Ábrelo en Arduino IDE, selecciona <strong>UNIT DualMCU RP2040</strong> y cárgalo por USB. Si te faltan bibliotecas, consulta el <a href="#paso/programa">paso de programación</a>. Cierra el monitor serie antes de conectar la web.</p>
          <a className={s.primary} href={smartHomeSketch} download="SmartHome_RP2040.ino">Descargar SmartHome_RP2040.ino</a>
          <p><a href="#paso/shield-3v3/usb">Comprobar la conexión USB del RP2040</a></p>
          <p className={s.note}>El mismo sketch sirve durante el armado y después. Activa las pruebas al conectar el RP2040 en el panel de este paso, antes de instalar los módulos. Desconecta el USB y el eliminador para cada cambio de cableado. Vuelve a conectar el USB para probar. Deja el motor DC y el puente H desconectados durante estas pruebas.</p>
        </>
      );

    case "armado-8":
      return (
        <>
          <p className={s.lead}>Monta la pared Q, usa el PCA9685 para centrar el servo y después instala la puerta en la base A.</p>
          <h3 className={s.h}>Monta y conecta la pared Q</h3>
          <p className={s.tip}>{ORDER_TIP}</p>
          <ol className={s.numbered}>
            {[...STARTER_MOUNT.wall.instructions, ...STARTER_MOUNT.wall.connections!].map((item) => <li key={item}>{item}</li>)}
          </ol>
          <p className={s.note}>{STARTER_MOUNT.wall.hardware}</p>
          <h3 className={s.h}>Centra el servo en CH0</h3>
          <p className={s.note}>{SERVO_POWER_NOTE}</p>
          <ol className={s.numbered}>
            <li>{SERVO_CENTERING[0]}</li>
            <li>Abre <a href="#paso/armado-8/usb">Probar PCA9685 y servo por USB</a>. Con el brazo desmontado, prueba <strong>Abrir puerta</strong> y termina con <strong>Cerrar y centrar servo</strong>.</li>
            <li>Desconecta el USB, el eliminador y cualquier fuente del servo. Conserva la posición del eje para montar el brazo con la puerta cerrada.</li>
          </ol>
          <p className={s.warn}>{SERVO.fail}</p>
          <h3 className={s.h}>Instala la puerta en la base A</h3>
          <ol className={s.numbered}>
            {[...STARTER_MOUNT.base.instructions, ...STARTER_MOUNT.base.connections!].map((item) => <li key={item}>{item}</li>)}
          </ol>
          <p className={s.note}>{STARTER_MOUNT.base.hardware}</p>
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
          <p className={s.note}>Abre <a href="#paso/enciende/usb">Activar la demo completa</a> y conecta el RP2040. Si sigue en modo de armado, pulsa <strong>Terminar pruebas y abrir Control de la casa</strong>. Si ya está en modo normal, pulsa <strong>Abrir Control de la casa</strong>. Desconecta el USB y prepara la alimentación del kit antes de conectar o probar el motor DC.</p>
          <ol className={s.numbered}>{FIRST_TEST.map((item) => <li key={item}>{item}</li>)}</ol>
          <p className={s.note}>¿Algo no responde? Revisa el <a href="#diagnostico">diagnóstico</a>.</p>
          <h3 className={s.h}>Futuras ampliaciones</h3>
          <ul className={s.list}>{FUTURE_MODULES.map((item) => <li key={item}>{item}</li>)}</ul>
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
      <ol className={s.numbered}>{a.instructions.map((item) => <li key={item}>{item}</li>)}</ol>
      {hasWiring && (
        <section className={s.stepWiring} aria-labelledby="step-wiring">
          <h3 id="step-wiring" ref={wiringHeading} tabIndex={-1}>Cableado de este paso</h3>
          {a.connections && <ul className={s.list}>{a.connections.map((item) => <li key={item}>{item}</li>)}</ul>}
          {modules?.map((module) => (
            <button key={module.id} type="button" className={s.moduleWiring} onClick={() => {
              onSelectModule(module.id);
              const pinout = document.getElementById("assembly-pinout");
              pinout?.focus({ preventScroll: true });
              pinout?.scrollIntoView({ block: "nearest" });
            }}>
              <span>{module.name}<small>{module.where}</small></span>
            </button>
          ))}
          {a.wiring === "control" && <Chips ids={["dualmcu", "hub", "shield"]} onPart={onPart} />}
        </section>
      )}
      {a.hardware && <div className={s.hardware}><span className={s.tag}>Tornillería</span><p>{a.hardware}</p></div>}
      {a.note && <p className={s.note}>{a.note}</p>}
    </>
  );
}
