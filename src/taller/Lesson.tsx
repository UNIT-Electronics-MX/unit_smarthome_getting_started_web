import { FIRMWARE, FUTURE_MODULES, NEEDS, RULES, SERVO, SERVO_CENTERING, SERVO_POWER_NOTE, SOLDERING_KITS, VALIDATE, type ModuleId } from "@/content/kit";
import { STRUCTURE_ASSEMBLY } from "@/content/physicalAssembly";
import { partPhoto } from "@/content/partImages";
import { TEST_AT_END } from "@/features/micropython/moduleChecks";
import { assemblyImage, type AssemblyStep } from "@/features/assembly/assemblySteps";
import { ExpandableImage } from "@/ui/ExpandableImage";
import { Checklist } from "@/features/checklist/Checklist";
import { BENCH, PART_INFO, STARTER_MOUNT, type PartId, type Step } from "./steps";
import s from "./Lesson.module.css";

const QUICK_PARTS = [
  { id: "neo", label: "Luces" },
  { id: "oled", label: "Pantalla" },
  { id: "servo", label: "Puerta" },
  { id: "rain", label: "Sensor de lluvia" },
] as const;

interface Props {
  step: Step;
  structureStep?: number;
  onStructureStep: (index: number | undefined) => void;
  onPart: (id: PartId) => void;
  /** Abre el cableado (test=false) o la prueba USB (test=true) de un módulo. */
  onSelectModule: (id: ModuleId, test: boolean) => void;
}

function ModuleActions({ modules, onSelectModule, atEnd = false }: { modules: { id: ModuleId; name: string; where: string }[]; onSelectModule: Props["onSelectModule"]; atEnd?: boolean }) {
  return (
    <ul className={s.moduleList}>
      {modules.map((module) => (
        <li key={module.id} className={s.moduleRow}>
          <span>{module.name}<small>{module.where}</small></span>
          <button type="button" className={s.moduleWiring} aria-haspopup="dialog" onClick={() => onSelectModule(module.id, false)}>Cableado</button>
          {TEST_AT_END.includes(module.id) && !atEnd
            ? <a className={s.moduleLater} href="#paso/enciende" title="Necesita el eliminador de 12 V y el USB conectados">Se prueba al final</a>
            : <button type="button" className={s.moduleTest} aria-haspopup="dialog" onClick={() => onSelectModule(module.id, true)}>Probar</button>}
        </li>
      ))}
    </ul>
  );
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

function AssemblyReferences({ step }: { step: AssemblyStep }) {
  return (
    <details className={s.details}>
      <summary>Imágenes de montaje de {step.title}</summary>
      <div className={s.mountReferences}>
        {step.views.map((caption, index) => (
          <figure key={caption}>
            <ExpandableImage src={assemblyImage(step, index)} title={caption} />
            <figcaption>{caption}</figcaption>
          </figure>
        ))}
      </div>
    </details>
  );
}

export function Lesson({ step, onPart, onSelectModule, structureStep, onStructureStep }: Props) {
  switch (step.id) {
    case "estructura": {
      const current = structureStep === undefined ? undefined : STRUCTURE_ASSEMBLY[structureStep];
      return (
        <>
          <h2 className={s.h}>Orden recomendado de ensamble</h2>
          {current && structureStep !== undefined ? (
            <>
              <p className={s.structureInstruction} aria-live="polite">
                <strong>{structureStep + 1} de {STRUCTURE_ASSEMBLY.length} · {current.label}</strong>
                {current.instruction}
              </p>
              {!current.path && <p className={s.note}>Consulta la cantidad en este paso. La vista completa muestra las llaves del modelo.</p>}
              <div className={s.partActions}>
                <button type="button" className={s.back} disabled={structureStep === 0} onClick={() => onStructureStep(structureStep - 1)}>Anterior</button>
                {structureStep < STRUCTURE_ASSEMBLY.length - 1 ? (
                  <button type="button" className={s.primary} onClick={() => onStructureStep(structureStep + 1)}>Siguiente pieza</button>
                ) : (
                  <button type="button" className={s.primary} onClick={() => onStructureStep(undefined)}>Ver ensamble completo</button>
                )}
              </div>
            </>
          ) : (
            <button type="button" className={s.primary} onClick={() => onStructureStep(0)}>Empezar el ensamble</button>
          )}
          <label className={s.partPicker}>
            <span>Etapa del ensamble</span>
            <select value={structureStep ?? ""} onChange={(event) => {
              onStructureStep(event.target.value === "" ? undefined : Number(event.target.value));
            }}>
              <option value="">Estructura completa</option>
              {STRUCTURE_ASSEMBLY.map(({ label }, index) => <option key={index} value={index}>{index + 1}. {label}</option>)}
            </select>
          </label>
          <p className={s.lead}>Toca una pieza del visor para separarla y ver cómo encaja.</p>
          <details className={s.details}>
            <summary>Piezas de la estructura</summary>
            <ul className={s.list}>
              <li><strong>Planta baja</strong> A, B, C, D, E, F y Q.</li>
              <li><strong>Entrada y balcón</strong> G, dos laterales H, I y J.</li>
              <li><strong>Piso superior</strong> L, M, N, O y P.</li>
              <li><strong>Impresión 3D</strong> Cuatro regatones, base del servomotor, puerta, anclaje J y soportes del PIR y del motor DC.</li>
              <li><strong>Acrílico</strong> Ventanas inferior y superior.</li>
              <li><strong>Llaves MDF</strong> Cuatro para el balcón, cuatro para la planta baja, cuatro entre pisos y dos para el panel trasero.</li>
            </ul>
          </details>
        </>
      );
    }
    case "piezas":
      return (
        <>
          <p className={s.lead}>Elige qué quieres probar. También puedes tocar un módulo en la casa 3D.</p>
          <ul className={s.quickParts} aria-label="Pruebas de la Smart Home">
            {QUICK_PARTS.map(({ id, label }) => (
              <li key={id}>
                <button type="button" onClick={() => onPart(id)}>
                  <img src={partPhoto(id)} alt="" />
                  <span>{label}</span>
                </button>
              </li>
            ))}
          </ul>
          <label className={s.partPicker}>
            <span>Todos los módulos</span>
            <select value="" onChange={(event) => {
              const part = BENCH.find((id) => id === event.target.value);
              if (part) onPart(part);
            }}>
              <option value="" disabled>Selecciona un módulo</option>
              {BENCH.map((id) => <option key={id} value={id}>{PART_INFO[id].name}</option>)}
            </select>
          </label>
          <div className={s.partActions}>
            <a className={s.primary} href="#paso/estructura">Ensamble 3D</a>
            <a className={s.back} href="#paso/armado-8">Montar y conectar módulos</a>
          </div>
          <p className={s.note}>Monta los módulos que tengas a mano y deja espacio para agregar los demás después.</p>
          <details className={s.details}>
            <summary>Herramientas y reglas de conexión</summary>
            <ul className={s.list}>{NEEDS.map((item) => <li key={item}>{item}</li>)}</ul>
            <p><a href={SOLDERING_KITS} target="_blank" rel="noreferrer">Kits de cautín de UNIT Electronics</a></p>
            <ul className={s.list}>{RULES.map((rule) => <li key={rule.n}>{rule.text}</li>)}</ul>
            <ul className={s.list}>{VALIDATE.map((item) => <li key={item}>{item}</li>)}</ul>
          </details>
        </>
      );

    case "programa":
      return (
        <>
          <ol className={s.numbered}>
            <li>Con el Shield desmontado, conecta la DualMCU ONE por USB.</li>
            <li>En <strong>Cargar programa</strong>, elige <strong>RP2040 → Casa completa</strong>.</li>
          </ol>
          <details className={s.details}>
            <summary>Wi-Fi, botones y comprobación con la pantalla</summary>
            <p>Para usar Wi-Fi, copia <strong>ESP32 → Control por Wi-Fi</strong> y configura tu red.</p>
            <p>{FIRMWARE.buttons}</p>
            <p>{FIRMWARE.check}</p>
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
          <details className={s.details}>
            <summary>Preparar el RP2040 para las pruebas USB</summary>
            <p><strong>Casa completa</strong> incluye las pruebas. Activa este modo con el puente H y el motor DC desconectados.</p>
            <a href="#paso/shield-3v3/usb">Abrir preparación de pruebas USB</a>
          </details>
        </>
      );

    case "armado-8":
      return (
        <>
          <p className={s.lead}>Aquí quedan la DualMCU ONE, el Hub I2C y el PCA9685. El Hub reúne los cables I2C y el PCA9685 controla el servo.</p>
          <h3 className={s.h}>Monta</h3>
          <ol className={s.numbered}>
            <li>Desconecta el USB y el eliminador.</li>
            <li>Atornilla la DualMCU ONE sobre los separadores de latón. Fija el Hub a su lado y el PCA9685 arriba, con la bornera a mano.</li>
          </ol>
          <AssemblyReferences step={STARTER_MOUNT.wall} />
          <details className={s.details} open>
            <summary>Conecta la pared Q</summary>
            <p className={s.warn}>Antes de instalar el Shield, <a href="#paso/shield-3v3">adáptalo y verifica que entregue 3.3 V</a>.</p>
            <ol className={s.numbered}>
              {STARTER_MOUNT.wall.instructions.slice(2).map((item) => <li key={item}>{item}</li>)}
              {STARTER_MOUNT.wall.connections?.map((item) => <li key={item}>{item}</li>)}
            </ol>
            <ModuleActions modules={[PART_INFO.pca.module!]} onSelectModule={onSelectModule} />
            <Chips ids={["dualmcu", "shield", "hub"]} onPart={onPart} />
          </details>
          <details className={s.details}>
            <summary>Tornillería</summary>
            <p>{STARTER_MOUNT.wall.hardware}</p>
          </details>
        </>
      );

    case "armado-2":
      return (
        <>
          <h3 className={s.h}>1. Centra el servo</h3>
          <p className={s.note}>{SERVO_POWER_NOTE}</p>
          <ol className={s.numbered}>
            <li>{SERVO_CENTERING[0]}</li>
            <li>Verifica VCC y V+ del PCA9685 con un multímetro.</li>
            <li>Con el brazo suelto, abre la prueba del servo y ejecuta <code>puerta.py</code>. Espera a que vuelva a la posición cerrada.</li>
            <li>Desconecta el USB y todas las fuentes. Conserva la posición del eje.</li>
          </ol>
          <button type="button" className={s.primary} onClick={() => onSelectModule("servo", true)}>Abrir prueba USB del servo</button>
          <h3 className={s.h}>2. Monta la puerta en la base A</h3>
          <ol className={s.numbered}>
            {[...STARTER_MOUNT.base.instructions, ...STARTER_MOUNT.base.connections!].map((item) => <li key={item}>{item}</li>)}
          </ol>
          <AssemblyReferences step={STARTER_MOUNT.base} />
          <details className={s.details}>
            <summary>Tornillería y ajuste de la puerta</summary>
            <p>{STARTER_MOUNT.base.hardware}</p>
            <p>{SERVO.fail}</p>
          </details>
        </>
      );

    case "conexiones":
      return (
        <>
          <p className={s.lead}>Deja la casa abierta y desconecta el USB y el eliminador. Elige un módulo y compara sus cables con el mapa.</p>
          <Checklist compact readyText="Conexiones revisadas. Ya puedes cerrar la casa." />
          <p className={s.note}>D0 y D1 quedan libres (enlace ESP32 ↔ RP2040). D2 y D3 son del bus I2C. <a href="#diagnostico">Conexiones delicadas</a></p>
          <Chips ids={["shield"]} onPart={onPart} />
        </>
      );

    case "enciende":
      return (
        <>
          <p className={s.lead}>Prueba los módulos que hayas instalado, uno a la vez.</p>
          <p>Si activaste el modo de armado, <a href="#paso/enciende/usb">abre la demo completa</a> y termina las pruebas USB antes del primer encendido.</p>
          <ol className={s.numbered}>
            <li>Revisa el cableado y alimenta la DualMCU ONE con el eliminador del kit.</li>
            <li>Prueba una función que hayas montado. Por ejemplo, acerca una tarjeta si instalaste el lector RFID o pulsa el encoder si instalaste la puerta.</li>
            <li>Si algo se calienta, huele a quemado o la pantalla parpadea, desconecta la alimentación y vuelve al <a href="#paso/conexiones">checklist</a>.</li>
          </ol>
          <section className={s.stepWiring} aria-labelledby="prueba-ventilador">
            <h3 className={s.h} id="prueba-ventilador">Prueba el ventilador</h3>
            <p>El motor se prueba al final, con la casa armada. Necesita <strong>el eliminador de 12 V y el cable USB conectados al mismo tiempo</strong>: solo con el USB, el motor consume demasiado y la placa se reinicia.</p>
            <ol className={s.numbered}>
              <li>Conecta el eliminador de 12 V al jack de la DualMCU ONE.</li>
              <li>Conecta el cable USB‑C a la computadora.</li>
              <li>Despeja la hélice y pulsa <strong>Probar</strong>.</li>
            </ol>
            <ModuleActions modules={[PART_INFO.motor.module!]} onSelectModule={onSelectModule} atEnd />
          </section>
          <p><a href="#diagnostico">Diagnóstico</a></p>
          <details className={s.details}>
            <summary>Futuras ampliaciones</summary>
            <ul className={s.list}>{FUTURE_MODULES.map((item) => <li key={item}>{item}</li>)}</ul>
          </details>
        </>
      );
  }

  const a = step.assembly;
  if (!a) return null;
  const modules = a.modules?.map((id) => PART_INFO[id].module!);

  return (
    <>
      <h3 className={s.h}>Monta</h3>
      <ol className={s.numbered}>{a.instructions.map((item) => <li key={item}>{item}</li>)}</ol>
      {a.note && <p className={s.note}>{a.note}</p>}
      <AssemblyReferences step={a} />
      {(a.connections?.length || modules?.length) ? (
        <section className={s.stepWiring} aria-labelledby={`conecta-${a.id}`}>
          <h3 className={s.h} id={`conecta-${a.id}`}>Conecta y prueba</h3>
          <p className={s.warn}>Desconecta el USB y el eliminador antes de mover cables.</p>
          {a.connections && <ul className={s.list}>{a.connections.map((item) => <li key={item}>{item}</li>)}</ul>}
          {!!modules?.length && <ModuleActions modules={modules} onSelectModule={onSelectModule} />}
        </section>
      ) : null}
      {!!modules?.length && (
        <details className={s.details}>
          <summary>Aprende y prueba</summary>
          <ul className={s.list}>{modules.map((module) => (
            <li key={module.id}><strong>{module.name}.</strong> {module.summary} {module.test}</li>
          ))}</ul>
          <p>Para una prueba USB, pulsa <strong>Probar</strong> junto al módulo en <strong>Conecta y prueba</strong>.</p>
        </details>
      )}
      {a.hardware && <details className={s.details}><summary>Tornillería</summary><p>{a.hardware}</p></details>}
    </>
  );
}
