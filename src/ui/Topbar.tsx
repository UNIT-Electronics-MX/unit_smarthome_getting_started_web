import { useEffect, useRef, type ReactNode } from "react";
import s from "./Shell.module.css";

export type TopbarStage = {
  id: string;
  label: string;
  /** Resto de la etiqueta: se ve desde 1200 px y siempre lo anuncian los lectores de pantalla. */
  more?: string;
  current?: boolean;
} & ({ href: string; menu?: undefined } | { menu: ReactNode; href?: undefined });

export type TopbarResource = { label: string; current?: boolean } & (
  | { href: string; external?: boolean; onClick?: undefined }
  | { onClick: () => void; href?: undefined; external?: undefined }
);

/** Barra superior común: marca, etapas numeradas y recursos. */
export function Topbar({ logo, home, name, navLabel, stages, resources, action }: {
  logo: string;
  home: string;
  /** Nombre del producto; la segunda parte se pinta con el acento. */
  name: [string, string];
  navLabel: string;
  stages: TopbarStage[];
  resources: TopbarResource[];
  /** Botón opcional junto a Recursos (usa la clase `pill`). */
  action?: ReactNode;
}) {
  return (
    <header className={s.topbar} data-action={action ? "" : undefined}>
      <a className={s.brand} href={home} aria-label={`${name.join(" ")} · Inicio`}>
        <img src={logo} alt="" width="36" height="36" />
        <span className={s.brandName}>{name[0]} <b>{name[1]}</b></span>
      </a>
      <nav className={s.overviewNav} aria-label={navLabel}>
        {stages.map(({ id, label, more, current, href, menu }, index) => {
          const content = (
            <>
              <span className={s.stageNumber} aria-hidden="true">{index + 1}</span>
              <span>{label}{more && <span className={s.longLabel}> {more}</span>}</span>
            </>
          );
          const shared = {
            className: s.stageLink,
            "aria-label": more ? `${label} ${more}` : undefined,
            "aria-current": current ? "location" as const : undefined,
          };
          return menu
            ? <Menu key={id} summary={<summary {...shared}>{content}</summary>}>{menu}</Menu>
            : <a key={id} href={href} {...shared}>{content}</a>;
        })}
      </nav>
      <div className={s.topbarEnd}>
        {action}
        <Menu summary={<summary className={s.pill}>Recursos</summary>}>
          {resources.map(({ label, current, href, external, onClick }) => href
            ? <a key={label} className={s.menuItem} href={href} aria-current={current ? "page" : undefined}
                {...(external && { target: "_blank", rel: "noopener noreferrer" })}>{label}</a>
            : <button key={label} type="button" className={s.menuItem} onClick={onClick}>{label}</button>)}
        </Menu>
      </div>
    </header>
  );
}

/** Menú desplegable: se cierra al elegir una opción, al navegar, al pulsar fuera o con Escape. */
function Menu({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = () => ref.current?.removeAttribute("open");
    const outside = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) close(); };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !ref.current?.open) return;
      close();
      ref.current.querySelector("summary")?.focus();
    };
    window.addEventListener("hashchange", close);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("hashchange", close);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return (
    <details ref={ref} className={s.menu}>
      {summary}
      <div className={s.menuPanel} onClick={(event) => {
        if ((event.target as HTMLElement).closest("a, button")) ref.current?.removeAttribute("open");
      }}>{children}</div>
    </details>
  );
}
