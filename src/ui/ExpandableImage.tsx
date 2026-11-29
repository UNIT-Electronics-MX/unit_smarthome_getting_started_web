import { useState } from "react";
import { ManualDialog } from "./ManualDialog";
import buttons from "./ManualButton.module.css";
import s from "./ExpandableImage.module.css";

export function ExpandableImage({ src, title, compact = false }: { src: string; title: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={s.trigger}
        aria-haspopup="dialog"
        aria-label={`Ampliar ${title}`}
        onClick={() => setOpen(true)}
      >
        <img src={src} alt="" />
        <span aria-hidden="true" className={`${buttons.button} ${buttons.badge} ${s.badge}${compact ? ` ${s.compactBadge}` : ""}`}>
          {compact ? "+" : "Ampliar"}
        </span>
      </button>
      {open && <ManualDialog title={title} onClose={() => setOpen(false)}><img className={s.image} src={src} alt={title} /></ManualDialog>}
    </>
  );
}
