import rp2040Sketch from "../../../examples/SmartHome_RP2040/SmartHome_RP2040.ino?url";
import esp32Sketch from "../../../examples/SmartHome_ESP32/SmartHome_ESP32.ino?url";
import workshopSketch from "../../../duino/duino.ino?url";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  SOURCE_FILES, SOURCE_LICENSE, SOURCE_ZIP, sourceGithubUrl, sourceTextUrl,
  type SourceFile, type SourceRange,
} from "@/content/firmwareSources";
import s from "./SourceCode.module.css";

/** Sketches actuales. Se leen del repositorio, así que la página siempre muestra la última versión. */
const SKETCHES = [
  {
    name: "SmartHome_RP2040.ino", label: "RP2040", url: rp2040Sketch,
    about: "Lee los sensores y controla luces, puerta, ventilador y pantalla. Funciona por USB y con el ESP32.",
    setup: "Placa UNIT DualMCU RP2040. En Tools → USB Stack elige Adafruit TinyUSB. Instala MFRC522, Adafruit GFX Library, Adafruit SSD1306 y Adafruit NeoPixel.",
  },
  {
    name: "SmartHome_ESP32.ino", label: "ESP32", url: esp32Sketch,
    about: "Conecta la casa por Wi-Fi o Bluetooth LE. Necesita SmartHome_RP2040.ino cargado en el RP2040.",
    setup: "Placa UNIT DualMCU-ONE ESP32. En Tools → Partition Scheme elige No OTA (2MB APP/2MB SPIFFS). No requiere bibliotecas adicionales.",
  },
  {
    name: "duino.ino", label: "RP2040 · taller", url: workshopSketch,
    about: "Fuente del firmware del taller. Para cargar desde Arduino IDE siguiendo la guía, elige SmartHome_RP2040.ino.",
    setup: "Placa UNIT DualMCU RP2040, con el mismo USB Stack y las mismas bibliotecas que SmartHome_RP2040.ino.",
  },
] as const;

const TOKENS = new RegExp([
  String.raw`(?<comment>\/\/.*|\/\*[\s\S]*?\*\/)`,
  String.raw`(?<string>"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])+')`,
  String.raw`(?<directive>^[ \t]*#\w+)`,
  String.raw`(?<keyword>\b(?:auto|bool|break|case|char|class|const|constexpr|continue|default|delete|do|double|else|enum|false|float|for|if|inline|int|long|namespace|new|nullptr|override|private|public|return|short|signed|sizeof|static|static_assert|static_cast|struct|switch|template|true|typedef|union|unsigned|using|void|volatile|while|size_t|u?int(?:8|16|32|64)_t)\b)`,
  String.raw`(?<number>\b(?:0x[\da-f]+|\d+(?:\.\d+)?)[ulf]*\b)`,
].join("|"), "gim");

/** Separa el código en líneas y marca comentarios, textos y palabras del lenguaje. */
function highlight(code: string): ReactNode[][] {
  const lines: ReactNode[][] = [[]];
  const add = (text: string, kind?: string) => text.split("\n").forEach((part, index) => {
    if (index) lines.push([]);
    const line = lines.at(-1)!;
    if (part) line.push(kind ? <span key={line.length} className={s[kind]}>{part}</span> : part);
  });
  let end = 0;
  for (const match of code.matchAll(TOKENS)) {
    add(code.slice(end, match.index));
    add(match[0], Object.entries(match.groups!).find(([, text]) => text !== undefined)![0]);
    end = match.index + match[0].length;
  }
  add(code.slice(end));
  return lines;
}

function CodeReader({ name, url, range, action }: { name: string; url: string; range?: SourceRange; action: ReactNode }) {
  const [result, setResult] = useState<{ url: string; code: string | null }>();

  useEffect(() => {
    const request = new AbortController();
    void fetch(url, { signal: request.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Archivo no disponible");
        return response.text();
      })
      .then((code) => setResult({ url, code: code.replace(/\r\n/g, "\n").trimEnd() }))
      .catch(() => {
        if (!request.signal.aborted) setResult({ url, code: null });
      });
    return () => request.abort();
  }, [url]);

  const code = result?.url === url ? result.code : undefined;
  const lines = useMemo(() => code ? highlight(code) : undefined, [code]);
  const visibleLines = range ? lines?.slice(range.start - 1, range.end) : lines;

  return (
    <div className={s.reader}>
      <div className={s.fileBar}>
        <span>{name}{range && ` · líneas ${range.start}–${range.end}`}</span>
        {action}
      </div>
      {visibleLines ? (
        <pre key={url} tabIndex={0} aria-label={name}>
          <code>{visibleLines.map((line, index) => (
            <span className={s.line} key={index}>
              <span aria-hidden="true" className={s.lineNumber}>{(range?.start ?? 1) + index}</span>
              {line}{"\n"}
            </span>
          ))}</code>
        </pre>
      ) : <p role="status">{code === null ? "No se pudo abrir el archivo." : "Cargando código…"}</p>}
    </div>
  );
}

/** Fragmento del proyecto original del kit. */
export function SourceCode({ file, range }: { file: SourceFile; range?: SourceRange }) {
  return <CodeReader name={SOURCE_FILES[file].name} url={sourceTextUrl(file)} range={range}
    action={<a href={sourceGithubUrl(file, range)}>Ver en GitHub</a>} />;
}

export function FirmwareSources() {
  const [selected, setSelected] = useState(0);
  const sketch = SKETCHES[selected]!;

  return (
    <div className={s.browser}>
      <div className={s.files} role="group" aria-label="Elegir sketch">
        {SKETCHES.map(({ name, label }, index) => (
          <button key={name} type="button" aria-pressed={index === selected} onClick={() => setSelected(index)}>
            <strong>{label}</strong><span>{name}</span>
          </button>
        ))}
      </div>
      <div className={s.about}>
        <p>{sketch.about}</p>
        <p><strong>Arduino IDE.</strong> {sketch.setup}</p>
      </div>
      <CodeReader name={sketch.name} url={sketch.url}
        action={<a className={s.primary} href={sketch.url} download={sketch.name}>Descargar .ino</a>} />
      <p className={s.original}>
        ¿Buscas el proyecto original del kit, con PIR y receptor IR? <a href={SOURCE_ZIP} download>Descargar código original (.zip)</a> · <a href={SOURCE_LICENSE}>Licencia</a>
      </p>
    </div>
  );
}
