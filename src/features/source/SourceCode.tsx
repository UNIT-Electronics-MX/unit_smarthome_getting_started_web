import { useEffect, useState } from "react";
import {
  SOURCE_FILES, SOURCE_LICENSE, SOURCE_ZIP, sourceGithubUrl, sourceTextUrl,
  type SourceFile, type SourceRange,
} from "@/content/firmwareSources";
import s from "./SourceCode.module.css";

export function SourceCode({ file, range }: { file: SourceFile; range?: SourceRange }) {
  const [result, setResult] = useState<{ file: SourceFile; code: string | null }>();

  useEffect(() => {
    const request = new AbortController();
    void fetch(sourceTextUrl(file), { signal: request.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Archivo no disponible");
        return response.text();
      })
      .then((code) => setResult({ file, code }))
      .catch(() => {
        if (!request.signal.aborted) setResult({ file, code: null });
      });
    return () => request.abort();
  }, [file]);

  const code = result?.file === file ? result.code : undefined;
  const lines = code?.split(/\r?\n/);
  const visibleLines = range ? lines?.slice(range.start - 1, range.end) : lines;

  return (
    <div className={s.reader}>
      <div className={s.fileBar}>
        <span>{SOURCE_FILES[file].name}{range && ` · líneas ${range.start}–${range.end}`}</span>
        <a href={sourceGithubUrl(file, range)}>Ver en GitHub</a>
      </div>
      {visibleLines ? (
        <pre tabIndex={0} aria-label={SOURCE_FILES[file].name}>
          <code>{visibleLines.map((line, index) => (
            <span className={s.line} key={index}>
              <span aria-hidden="true" className={s.number}>{(range?.start ?? 1) + index}</span>
              {line}{"\n"}
            </span>
          ))}</code>
        </pre>
      ) : <p role="status">{code === null ? "No se pudo abrir el archivo. También está disponible en GitHub." : "Cargando código…"}</p>}
    </div>
  );
}

export function FirmwareSources() {
  const [file, setFile] = useState<SourceFile>("rp2040");

  return (
    <div className={s.browser}>
      <div className={s.download}>
        <div>
          <a className={s.primary} href={SOURCE_ZIP} download>Descargar proyecto de Arduino (.zip)</a>
          <p>Incluye los sketches del RP2040 y ESP32, la carpeta <code>data/</code> de LittleFS y la licencia MIT.</p>
        </div>
        <a href={SOURCE_LICENSE}>Licencia del código</a>
      </div>
      <label className={s.select}>
        <span>Archivo</span>
        <select value={file} onChange={(event) => setFile(event.target.value as SourceFile)}>
          {(Object.keys(SOURCE_FILES) as SourceFile[]).map((key) => (
            <option key={key} value={key}>{SOURCE_FILES[key].label} · {SOURCE_FILES[key].name}</option>
          ))}
        </select>
      </label>
      <SourceCode file={file} />
    </div>
  );
}
