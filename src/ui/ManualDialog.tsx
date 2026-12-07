import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import buttons from "./ManualButton.module.css";
import s from "./ManualDialog.module.css";

export function ManualDialog({ title, children, onClose, wide = false }: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  const heading = useId();

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className={s.dialog}
      data-wide={wide || undefined}
      aria-labelledby={heading}
      onClose={onClose}
      onPointerDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (pressedBackdrop.current && event.target === event.currentTarget) event.currentTarget.close();
        pressedBackdrop.current = false;
      }}
    >
      <div className={s.frame}>
        <header className={s.header}>
          <h2 id={heading}>{title}</h2>
          <form method="dialog">
            <button type="submit" className={buttons.button} autoFocus>Cerrar</button>
          </form>
        </header>
        <div className={s.content}>{children}</div>
      </div>
    </dialog>
  );
}
