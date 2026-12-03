import workshopSketch from "../duino/duino.ino?url";
import { useEffect, useLayoutEffect, useState } from "react";
import { Section } from "@/ui/Section";
import { EspFlasher } from "@/features/flasher/EspFlasher";
import { loadManifest, firmwareUrl, type FirmwareManifest } from "@/features/flasher/manifest";
import { PinMap } from "@/features/pinmap/PinMap";
import { PcaChannelMap } from "./taller/PcaChannelMap";
import { Checklist } from "@/features/checklist/Checklist";
import { ComponentGuide } from "@/features/components/ComponentGuide";
import { AssemblyGuide } from "@/features/assembly/AssemblyGuide";
import { CadBrowser } from "@/features/cad/CadBrowser";
import { FirmwareSources } from "@/features/source/SourceCode";
import { ThemeSelect } from "@/ui/ThemeSelect";
import {
  DELICATE, DUALMCU_REPO, FIRMWARE, FIRST_TEST, NEEDS, REPO, RULES, SERVO, SERVO_POWER_NOTE, SHOP,
  TROUBLE, VALIDATE, WIKI, img,
} from "@/content/kit";
import s from "./ManualApp.module.css";

const NAV = [
  { id: "componentes", label: "Componentes" },
  { id: "armado", label: "Armado" },
  { id: "pines", label: "Mapa de pines" },
  { id: "modelos", label: "Modelos 3D" },
  { id: "codigo", label: "Código" },
  { id: "fallas", label: "Diagnóstico" },
] as const;

const ASSEMBLY_NAV = [
  { id: "ruta", label: "Orden de armado" },
  { id: "antes", label: "Preparación" },
  { id: "firmware", label: "Programación" },
  { id: "servo", label: "Centrar servo" },
  { id: "armado", label: "Montaje" },
  { id: "checklist", label: "Primer encendido" },
] as const;

type Page = (typeof NAV)[number]["id"] | (typeof ASSEMBLY_NAV)[number]["id"] | "cuidado";
const PAGES = new Set<string>([...NAV.map(({ id }) => id), ...ASSEMBLY_NAV.map(({ id }) => id), "cuidado"]);

function readLocation(): { page: Page; itemId?: string } {
  const [page, itemId] = window.location.hash.slice(1).split("/");
  if (page === "componentes" || page === "modelos" || page === "armado") return { page, itemId };
  return { page: page && PAGES.has(page) ? page as Page : "componentes" };
}

const JOURNEY = [
  { step: "01", title: "Carga el sistema", text: "Programa ESP32 y RP2040 con la placa todavía sobre la mesa.", href: "#firmware" },
  { step: "02", title: "Centra el servo", text: "Lleva el SG90 a su posición inicial antes de fijar la puerta.", href: "#servo" },
  { step: "03", title: "Arma la estructura", text: "Monta paneles y módulos sin conectar la alimentación.", href: "#armado" },
  { step: "04", title: "Conecta por módulo", text: "Usa la ficha de cada producto y valida su cableado.", href: "#componentes" },
  { step: "05", title: "Revisa y enciende", text: "Completa el checklist antes de conectar el eliminador.", href: "#checklist" },
];

export function ManualApp() {
  const [manifest, setManifest] = useState<FirmwareManifest | null>(null);
  const [{ page, itemId }, setLocation] = useState(readLocation);
  const assembly = ASSEMBLY_NAV.some((item) => item.id === page);
  const assemblyStep = page === "armado" ? itemId : undefined;
  const activeNav = assembly ? "armado" : page === "cuidado" ? "fallas" : page;

  useEffect(() => { void loadManifest().then(setManifest); }, []);
  useEffect(() => {
    const sync = () => setLocation(readLocation());
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [page, assemblyStep]);

  return (
    <>
      <a className={s.skip} href="#main" onClick={(event) => {
        event.preventDefault();
        document.getElementById("main")?.focus();
      }}>Saltar al contenido</a>
      <header className={s.top}>
        <a className={s.brand} href="#componentes" aria-label="UNIT Smart Home, inicio">
          <img className={s.logo} src={img("unit-logo.png")} alt="" width="44" height="44" />
          <span><strong>UNIT Smart Home</strong><small>Manual de armado</small></span>
        </a>
        <nav aria-label="Secciones principales" className={s.nav}>
          {NAV.map((item) => (
            <a key={item.id} href={`#${item.id}`} aria-current={activeNav === item.id ? (page === item.id ? "page" : "location") : undefined}>
              {item.label}
            </a>
          ))}
        </nav>
        <ThemeSelect className={s.theme} />
      </header>

      <main id="main" className={s.wrap} tabIndex={-1}>
        {assembly && (
          <nav className={s.assemblyNav} aria-label="Etapas del armado">
            {ASSEMBLY_NAV.map((item) => (
              <a key={item.id} href={`#${item.id}`} aria-current={page === item.id ? "step" : undefined}>{item.label}</a>
            ))}
          </nav>
        )}

        {page === "componentes" && (
          <section id="componentes" className={s.components} aria-labelledby="components-title">
            <h1 id="components-title">Componentes y pinouts</h1>
            <ComponentGuide moduleId={itemId} />
          </section>
        )}

        {page === "ruta" && <section id="ruta" className={s.journey} aria-labelledby="ruta-title">
          <div className={s.sectionIntro}>
            <h1 id="ruta-title">Orden de armado</h1>
          </div>
          <ol className={s.journeyGrid}>
            {JOURNEY.map((item) => (
              <li key={item.step}><a href={item.href}><span>{item.step}</span><h3>{item.title}</h3><p>{item.text}</p></a></li>
            ))}
          </ol>
        </section>}

        {page === "antes" && <Section id="antes" primary title="Antes de empezar">
          <div className={s.split}>
            <div><h3>Lo que necesitas</h3><ul className={s.bullets}>{NEEDS.map((item) => <li key={item}>{item}</li>)}</ul></div>
            <img className={s.photo} src={img("foto_kit.jpg")} alt="Contenido completo del kit UNIT Smart Home" loading="lazy" />
          </div>
          <div className={s.rules}>
            {RULES.map((rule) => <article key={rule.n} className={s.rule}><span>{rule.n.padStart(2, "0")}</span><div><h3>{rule.title}</h3><p>{rule.text}</p></div></article>)}
          </div>
          <details className={s.validate}><summary>Alimentación y voltajes</summary><ul>{VALIDATE.map((item) => <li key={item}>{item}</li>)}</ul></details>
        </Section>}

        <div hidden={page !== "firmware"}>
        <Section id="firmware" primary eyebrow="Etapa 01" title="Carga el sistema antes de armar" lead={FIRMWARE.intro}>
          <div className={s.two}>
            <article className={s.card}><span className={s.cardLabel}>Procesador WiFi</span><h3>{FIRMWARE.esp32.title}</h3><p>{FIRMWARE.esp32.text}</p><EspFlasher manifest={manifest} /></article>
            <article className={s.card}>
              <span className={s.cardLabel}>Control de hardware</span><h3>{FIRMWARE.rp2040.title}</h3>
              <ol className={s.steps}>{FIRMWARE.rp2040.steps.map((item) => <li key={item}>{item}</li>)}</ol>
              {manifest ? <a className={s.primaryLink} href={firmwareUrl(manifest.rp2040.uf2)} download>Descargar firmware RP2040</a> : <p className={s.inlineWarn}>El archivo .uf2 todavía no está publicado. Usa la opción de Arduino IDE.</p>}
            </article>
          </div>
          <figure className={s.figure}><img src={img("dualmcu_botones.jpg")} alt="Botones de programación de la DualMCU ONE" loading="lazy" /><figcaption>{FIRMWARE.buttons}</figcaption></figure>
          <p className={s.check}>{FIRMWARE.check}</p>
          <div className={s.resourceLinks}><a href="#codigo">Código y descarga para Arduino IDE</a></div>
          <details className={s.details}>
            <summary>{FIRMWARE.ide.title}</summary>
            <p><a href={workshopSketch} download="duino.ino">Descargar sketch RP2040 del taller</a></p>
            <p>{FIRMWARE.ide.boards} <a href={DUALMCU_REPO}>Consulta el README de DualMCU ONE</a>.</p>
            <div className={s.two}>
              <div><h4>Librerías RP2040</h4><ul className={s.chips}>{FIRMWARE.ide.libsRp.map((item) => <li key={item}>{item}</li>)}</ul></div>
              <div><h4>Librerías ESP32</h4><ul className={s.chips}>{FIRMWARE.ide.libsEsp.map((item) => <li key={item}>{item}</li>)}</ul></div>
            </div>
            <ol className={s.steps}>{FIRMWARE.ide.steps.map((item) => <li key={item}>{item}</li>)}</ol>
          </details>
        </Section>
        </div>

        {page === "servo" && <Section id="servo" primary eyebrow="Etapa 02" title="Centra el servo antes de montar la puerta" lead={SERVO.intro}>
          <div className={s.mediaSplit}>
            <PcaChannelMap module="servo" />
            <div><ol className={s.steps}>{SERVO.steps.map((item) => <li key={item}>{item}</li>)}</ol><p className={s.warnBox}>{SERVO_POWER_NOTE}</p><p className={s.warnBox}>{SERVO.fail}</p></div>
          </div>
        </Section>}

        {page === "armado" && <AssemblyGuide stepId={assemblyStep} />}

        {page === "pines" && <Section id="pines" primary title="Mapa de la Sensor Shield" lead="D2 y D3 están reservados para el bus I2C.">
          <PinMap />
          <div className={s.resourceLinks}>
            <a href={img("dualmcu-pinout.jpg")}>Plano de la DualMCU ONE</a>
            <a href="#modelos/dualmcu">DualMCU ONE en 3D</a>
            <a href="#modelos/hub">Hub I2C en 3D</a>
            <a href="#modelos/shield">Referencia de la Sensor Shield</a>
            <a href={`${REPO}/tree/main/hardware`}>Diagramas de UNIT Electronics</a>
          </div>
        </Section>}

        {page === "modelos" && <Section id="modelos" primary title="Modelos 3D">
          <CadBrowser modelId={itemId} />
        </Section>}

        {page === "cuidado" && <Section id="cuidado" primary title="Conexiones que debes revisar" lead="Comprueba la polaridad, el voltaje y el sentido de la señal antes de energizar.">
          <div className={s.delicate}>{DELICATE.map((item) => <article key={item.id} className={s.careCard}><img src={img(item.image)} alt={item.title} loading="lazy" /><div><h3>{item.title}</h3><ul className={s.bullets}>{item.points.map((point) => <li key={point}>{point}</li>)}</ul></div></article>)}</div>
        </Section>}

        {page === "checklist" && <Section id="checklist" primary eyebrow="Etapa 05" title="Verifica antes del primer encendido" lead="Completa los ocho puntos con la casa todavía abierta. El estado se guarda en este navegador.">
          <Checklist />
          <div className={s.firstTest}><div><span>Después del checklist</span><h3>Primera prueba</h3></div><ol className={s.steps}>{FIRST_TEST.map((item) => <li key={item}>{item}</li>)}</ol></div>
        </Section>}

        {page === "fallas" && <Section id="fallas" primary title="Diagnóstico" lead="Desconecta la alimentación antes de revisar el cableado.">
          <div className={s.resourceLinks}><a href="#cuidado">Revisar conexiones delicadas</a></div>
          <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Síntoma</th><th>Causa probable</th><th>Qué revisar</th></tr></thead><tbody>{TROUBLE.map((item) => <tr key={item.what}><td>{item.what}</td><td>{item.why}</td><td>{item.fix}</td></tr>)}</tbody></table></div>
        </Section>}

        {page === "codigo" && <Section id="codigo" primary title="Código del kit" lead="El ESP32 gestiona la red y la app. El RP2040 lee los sensores y controla la pantalla, el servo y el ventilador.">
          <FirmwareSources />
          <div className={s.resourceLinks}><a href={REPO}>Repositorio GitHub</a><a href={WIKI}>Wiki DevLab</a><a href={SHOP}>Ficha oficial del kit</a></div>
        </Section>}
      </main>

      <footer className={s.footer}>
        <div><img className={s.logo} src={img("unit-logo.png")} alt="" width="44" height="44" /><p>UNIT Smart Home · AR4623</p></div>
        <p><a href={SHOP}>UNIT Electronics</a> · <a href={REPO}>Proyecto en GitHub</a></p>
      </footer>
    </>
  );
}
