import { useState } from "react";
import { MODULES, type ModuleId } from "@/content/kit";
import { partImage, partPhoto } from "@/content/partImages";
import s from "./SerialPanel.module.css";

type Reading = [label: string, key: string, unit?: string];
type Test = { text: string; readings?: Reading[]; actions?: { label: string; command: Record<string, unknown> }[] };

const tests: Record<ModuleId, Test> = {
  pca: { text: "Verifica VCC y V+ con un multímetro.", readings: [["Dirección I²C", "pca_address"], ["Respuesta del bus", "pca"]] },
  servo: {
    text: "Prueba el recorrido en CH0 con el brazo desmontado y el eje libre. Deja el servo en la posición de cierre antes de montar el brazo.",
    readings: [["Último ángulo enviado", "servo_angle", "°"]],
    actions: [
      { label: "Abrir puerta", command: { cmd: "assembly.servo", position: "open" } },
      { label: "Cerrar y centrar servo", command: { cmd: "assembly.servo", position: "closed" } },
    ],
  },
  neo: {
    text: "Comprueba que cada LED cambia entre rojo, verde y azul. Empieza por el primero de la cadena.",
    actions: [
      { label: "Interior", command: { cmd: "led.test", target: "inside", seconds: 3 } },
      { label: "Trasero", command: { cmd: "led.test", target: "back", seconds: 3 } },
      { label: "Puerta", command: { cmd: "led.test", target: "door", seconds: 3 } },
    ],
  },
  oled: { text: "Comprueba que la OLED muestra el mensaje de prueba.", readings: [["OLED responde", "oled"]], actions: [{ label: "Probar pantalla", command: { cmd: "oled.test", seconds: 3 } }] },
  enc: { text: "Gira la perilla a la derecha y luego a la izquierda. El contador debe cambiar en sentidos opuestos. Mantén presionado el eje hasta ver «Presionado» y suéltalo para ver «Suelto».", readings: [["Pulsos de giro", "encoder"], ["Pulsador", "pressed"]] },
  rfid: { text: "Acerca la tarjeta o el llavero al lector RC522. El código de la tarjeta o del llavero debe aparecer en «Último UID».", readings: [["Lector responde", "rfid"], ["Último UID", "uid"]] },
  buzzer: { text: "Escucha un tono corto en el buzzer.", actions: [{ label: "Reproducir tono", command: { cmd: "sound.play", hz: 2000, ms: 250 } }] },
  flame: { text: "Observa la salida digital del sensor. La prueba muestra la lectura sin activar la alarma de la casa.", readings: [["Detección", "flame"]] },
  touch: { text: "Toca el sensor y comprueba que cambie su estado.", readings: [["Toque", "touch"]] },
  rain: { text: "Comprueba el cambio de estado al humedecer la placa de detección.", readings: [["Placa mojada", "rain"]] },
  ldr: { text: "Tapa e ilumina el fotoresistor y comprueba que cambie la lectura.", readings: [["Lectura analógica", "ldr"]] },
  aht: { text: "Espera unos segundos para recibir temperatura y humedad.", readings: [["Temperatura", "temperature_c", " °C"], ["Humedad", "humidity_pct", " %"]] },
  motor: { text: "Mantén el motor DC y su puente H desconectados durante las pruebas por USB. Prueba el ventilador al final con la alimentación del kit." },
};

function displayReading(value: unknown, unit = "") {
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value === "number") return value.toLocaleString("es") + unit;
  return typeof value === "string" && value ? value : "—";
}

function assemblyReading(key: string, value: unknown, unit?: string) {
  if (key === "pressed" && typeof value === "boolean") return value ? "Presionado" : "Suelto";
  if (key === "pca" && typeof value === "boolean") return value ? "Responde" : "Sin respuesta";
  if (key === "pca_address") return <code>{displayReading(value)}</code>;
  return displayReading(value, unit);
}

export function AssemblyTests({ modules, data, send }: {
  modules: readonly ModuleId[];
  data?: Record<string, unknown>;
  send: (command: Record<string, unknown>) => void;
}) {
  const [results, setResults] = useState<Partial<Record<ModuleId, boolean>>>({});
  const [oledMessage, setOledMessage] = useState("");
  const oledText = oledMessage.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (!modules.length) return <p>{data ? "El RP2040 responde por USB." : "Conecta el RP2040 para comprobar que responde SmartHome_RP2040."}</p>;
  return (
    <div className={s.assemblyTests}>
      {modules.map((id) => {
        const test = tests[id];
        const name = MODULES.find((module) => module.id === id)?.name;
        const photo = partPhoto(id) ?? partImage(id)?.src;
        return (
          <section className={s.card} key={id} aria-label={`Prueba de ${name}`}>
            <header className={s.assemblyPart}>
              {photo && <img src={photo} alt="" width={72} height={72} />}
              <h2>{name}</h2>
            </header>
            <div className={s.assemblyProcedure}>
              <p>{test.text}</p>
              {test.readings && <dl className={s.sensors}>{test.readings.map(([label, key, unit]) => (
                <div key={key}><dt>{label}</dt><dd>{assemblyReading(key, data?.[key], unit)}</dd></div>
              ))}</dl>}
              {test.actions && <div className={s.actions}>{test.actions.map(({ label, command }) => (
                <button type="button" key={label} disabled={!data || (id === "servo" && data.pca === false)} onClick={() => send(command)}>{label}</button>
              ))}</div>}
              {id === "oled" && <form className={s.actions} onSubmit={(event) => {
                event.preventDefault();
                if (data?.oled === true && /^[ -~]{1,60}$/.test(oledText)) send({ cmd: "oled.message", text: oledText, seconds: 10 });
              }}>
                <label>Mensaje para la OLED
                  <input value={oledMessage} maxLength={60} onChange={(event) => setOledMessage(event.target.value)} />
                </label>
                <button type="submit" disabled={data?.oled !== true || !/^[ -~]{1,60}$/.test(oledText)}>Enviar mensaje</button>
              </form>}
              {test.readings && !test.actions && <div className={s.actions}>
                <button type="button" disabled={!data} onClick={() => send({ cmd: "assembly.get" })}>Probar lectura</button>
              </div>}
              {id !== "motor" && <div className={`${s.actions} ${s.assemblyResult}`} role="group" aria-label="Verificación manual">
                <span>Verificación manual</span>
                <button type="button" disabled={!data} aria-pressed={results[id] === true} onClick={() => setResults({ ...results, [id]: true })}>Funciona</button>
                <button type="button" disabled={!data} aria-pressed={results[id] === false} onClick={() => setResults({ ...results, [id]: false })}>No funciona</button>
              </div>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
