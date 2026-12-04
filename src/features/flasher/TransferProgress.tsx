import s from "./Flasher.module.css";

/** Leaves 100% for the confirmed completion of the transfer. */
export function pendingPercent(written: number, total: number) {
  return total > 0 ? Math.max(0, Math.min(99, Math.floor(written / total * 100))) : 0;
}

export function TransferProgress({ label, percent }: { label: string; percent?: number }) {
  return (
    <div className={s.progress}>
      <progress className={s.bar} aria-label={label} max={100} value={percent} />
      {percent !== undefined && <span aria-hidden="true">{percent} %</span>}
    </div>
  );
}
