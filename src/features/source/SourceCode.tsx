import { useState } from "react";
import { PROGRAMS, type Program } from "@/features/micropython/programs";
import s from "./SourceCode.module.css";

export function SourceCode({ program }: { program: Program }) {
  return (
    <div className={s.reader}>
      <div className={s.fileBar}>
        <span>{program.id}</span>
        <a className={s.primary} href={`data:text/plain;charset=utf-8,${encodeURIComponent(program.code)}`} download={program.file}>Descargar {program.file}</a>
      </div>
      <pre aria-label={`Código de ${program.id}`} tabIndex={0}><code>{program.code}</code></pre>
    </div>
  );
}

export function FirmwareSources() {
  const [program, setProgram] = useState(PROGRAMS[0]!);
  return (
    <div className={s.browser}>
      <div className={s.files} role="group" aria-label="Programas MicroPython">
        {PROGRAMS.map((item) => (
          <button key={item.id} type="button" aria-pressed={item === program} onClick={() => setProgram(item)}>
            {item.title}<span>{item.id}</span>
          </button>
        ))}
      </div>
      <p className={s.about}>{program.about}</p>
      <SourceCode program={program} />
    </div>
  );
}
