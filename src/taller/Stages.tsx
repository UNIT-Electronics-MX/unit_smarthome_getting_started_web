import type { Platform } from "@/features/micropython/repl";
import { useId, useState, type ReactNode } from "react";
import { img } from "@/content/kit";
import { partPhoto } from "@/content/partImages";
import { ExpandableImage } from "@/ui/ExpandableImage";
import { Board, BOARD_H, BOARD_W } from "./Board";
import { BENCH, PART_INFO, type PartId, type StageImage } from "./steps";
import s from "./Stages.module.css";

export function PartsStage({ onPick }: { onPick: (id: PartId) => void }) {
  return (
    <ul className={s.bench} aria-label="Piezas del kit">
      {BENCH.map((id) => {
        const part = PART_INFO[id];
        const photo = partPhoto(part.art);
        return (
          <li key={id}>
            <button type="button" className={s.tile} onClick={() => onPick(id)} aria-label={`${part.name}, ${part.qty} pieza${part.qty > 1 ? "s" : ""}: ver detalles`}>
              <span className={s.tileImage}>
                {photo
                  ? <img src={photo} alt="" />
                  : <svg viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} aria-hidden="true"><Board part={part.art} w={BOARD_W} h={BOARD_H} /></svg>}
              </span>
              <span className={s.tileName}>{part.name.replace(/ ×3$/, "")}</span>
              {part.qty > 1 && <span className={s.qty}>{part.qty}×</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const BOARD_MARKERS = [
  { label: "12 V", x: 193, y: 73, textX: 126, textY: 58, side: "left", group: "port" },
  { label: "FLASH", x: 258, y: 250, textX: 126, textY: 228, side: "left", group: "esp" },
  { label: "RST", x: 257, y: 277, textX: 126, textY: 302, side: "left", group: "esp" },
  { label: "USB C", x: 416, y: 77, textX: 416, textY: 19, side: "top", group: "port" },
  { label: "RP-RST", x: 480, y: 77, textX: 525, textY: 59, side: "right", group: "rp" },
  { label: "BOOT", x: 480, y: 99, textX: 525, textY: 115, side: "right", group: "rp" },
] as const;

export function BoardStage({ board }: { board?: Platform }) {
  const markers = BOARD_MARKERS.filter(({ group, label }) =>
    !board || label === "USB C" || group === (board === "rp2" ? "rp" : "esp"),
  );
  return (
    <svg className={s.svg} viewBox="42 0 575 528" role="img"
      aria-label={`DualMCU ONE vista desde arriba con ${markers.map(({ label }) => label).join(", ")} señalados.`}>
      <image href={img("componentes/dualmcu-top.webp")} x={145} y={28} width={360} height={489} />
      {markers.map(({ label, x, y, textX, textY, side, group }) => {
        const edgeX = side === "left" ? 137 : 515;
        const line = side === "top"
          ? `M${x} ${y}V${textY + 7}`
          : `M${x} ${y}L${edgeX} ${textY - 6}`;
        return (
          <g key={label} className={s.marker} data-group={group}>
            <path d={line} />
            <circle cx={x} cy={y} r={8} />
            <text x={textX} y={textY} textAnchor={side === "left" ? "end" : side === "right" ? "start" : "middle"}>{label}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function ReferenceStage({ images, preview, main, split, toolbar }: { images: readonly StageImage[]; preview?: ReactNode; main?: ReactNode; split?: boolean; toolbar?: ReactNode }) {
  const [index, select] = useState(0);
  const active = images[index]!;
  const captionId = useId();

  return (
    <div className={s.reference} data-preview={preview ? true : undefined} data-split={split || undefined}>
      {main ?? <div className={s.gallery} data-toolbar={toolbar ? true : undefined}>
        {toolbar}
        <figure className={s.frame} aria-describedby={captionId}>
          <div className={s.imageWell}>
            <ExpandableImage key={active.src} src={active.src} title={active.caption} />
          </div>
          <figcaption id={captionId} aria-live="polite">
            {images.length > 1 && <span className={s.viewCount}>{index + 1} de {images.length}</span>}
            {active.caption}
          </figcaption>
        </figure>
        {images.length > 1 && (
          <div className={s.thumbs} role="group" aria-label="Vistas de este paso">
            {images.map((image, i) => (
              <button key={image.src} type="button" className={s.thumb} aria-pressed={i === index}
                aria-label={`Vista ${i + 1}. ${image.caption}`} onClick={() => select(i)}>
                <img src={image.src} alt="" />
                <span aria-hidden="true">{i + 1}</span>
              </button>
            ))}
          </div>
        )}
      </div>}
      {preview}
    </div>
  );
}
