import workshopSketch from "../duino/duino.ino?url";
import { useEffect, useState } from "react";
import { Section } from "@/ui/Section";
import { EspFlasher } from "@/features/flasher/EspFlasher";
import { loadManifest, firmwareUrl, type FirmwareManifest } from "@/features/flasher/manifest";
import { PinMap } from "@/features/pinmap/PinMap";
import { PcaChannelMap } from "./taller/PcaChannelMap";
import { Checklist } from "@/features/checklist/Checklist";
import {
  BUILD, CODE, DELICATE, DUALMCU_REPO, FIRMWARE, FIRST_TEST, HERO, NAV, NEEDS, ORDER_TIP, REPO, RULES, SERVO, SERVO_POWER_NOTE, SHOP,
  TROUBLE, VALIDATE, WIKI, img,
} from "@/content/kit";
import fs from "@/features/flasher/Flasher.module.css";
import s from "./App.module.css";

export function App() {
  const [manifest, setManifest] = useState<FirmwareManifest | null>(null);
  useEffect(() => { void loadManifest().then(setManifest); }, []);

  return (
    <>
      <a className={s.skip} href="#main">Saltar al contenido</a>
      <header className={s.top}>
        <a className={s.brand} href="#inicio"><span className={s.logo}>UNIT</span> Smart Home</a>
        <nav aria-label="Secciones" className={s.nav}>
          {NAV.map((n) => <a key={n.id} href={`#${n.id}`}>{n.label}</a>)}
        </nav>
      </header>

      <main id="main" className={s.wrap}>
        <section id="inicio" className={s.hero}>
          <div className={s.heroText}>
            <p className={s.kicker}>{HERO.kicker}</p>
            <h1>{HERO.title}</h1>
            <p className={s.heroLead}>{HERO.lead}</p>
            <ul className={s.facts}>{HERO.facts.map((f) => <li key={f}>{f}</li>)}</ul>
            <div className={s.ctas}>
              <a className={fs.primary} href="#firmware">Empezar por el programa</a>
              <a className={fs.secondary} href="#pines">Ver mapa de pines</a>
            </div>
          </div>
          <img className={s.heroImg} src={img("foto_casa.jpg")} alt="UNIT Smart Home armado" />
        </section>

        <Section id="antes" title="Antes de empezar" lead="Esta guía cambia el orden del manual impreso: primero cargas el programa, luego centras el servo y al final armas y conectas.">
          <div className={s.split}>
            <div>
              <h3>Qué necesitas</h3>
              <ul className={s.bullets}>{NEEDS.map((n) => <li key={n}>{n}</li>)}</ul>
            </div>
            <img className={s.photo} src={img("foto_kit.jpg")} alt="Contenido completo del kit" loading="lazy" />
          </div>
          <h3>Las 3 reglas que evitan quemar algo</h3>
          <div className={s.rules}>
            {RULES.map((r) => (
              <div key={r.n} className={s.rule}><span>{r.n}</span><h4>{r.title}</h4><p>{r.text}</p></div>
            ))}
          </div>
          <details className={s.validate}>
            <summary>Por validar por el equipo antes de publicar</summary>
            <ul>{VALIDATE.map((v) => <li key={v}>{v}</li>)}</ul>
          </details>
        </Section>

        <Section id="firmware" step="0" title="Carga el programa antes de armar" lead={FIRMWARE.intro}>
          <div className={s.two}>
            <div className={s.card}>
              <h3>{FIRMWARE.esp32.title}</h3>
              <p>{FIRMWARE.esp32.text}</p>
              <EspFlasher manifest={manifest} />
            </div>
            <div className={s.card}>
              <h3>{FIRMWARE.rp2040.title}</h3>
              <ol className={s.steps}>{FIRMWARE.rp2040.steps.map((t) => <li key={t}>{t}</li>)}</ol>
              {manifest
                ? <a className={fs.primary} href={firmwareUrl(manifest.rp2040.uf2)} download>Descargar .uf2 del RP2040</a>
                : <p className={fs.warn}>El .uf2 aún no está publicado en este sitio. Usa la opción de Arduino IDE de abajo.</p>}
            </div>
          </div>
          <figure className={s.figure}>
            <img src={img("dualmcu_botones.jpg")} alt="Botones de la DualMCU ONE" loading="lazy" />
            <figcaption>{FIRMWARE.buttons}</figcaption>
          </figure>
          <p className={s.check}>{FIRMWARE.check}</p>
          <details className={s.details}>
            <summary>{FIRMWARE.ide.title}</summary>
            <p><a href={workshopSketch} download="duino.ino">Descargar sketch RP2040 del taller</a></p>
            <p>{FIRMWARE.ide.boards} <a href={DUALMCU_REPO}>README de la DualMCU ONE</a>.</p>
            <div className={s.two}>
              <div><h4>Librerías RP2040</h4><ul className={s.chips}>{FIRMWARE.ide.libsRp.map((l) => <li key={l}>{l}</li>)}</ul></div>
              <div><h4>Librerías ESP32</h4><ul className={s.chips}>{FIRMWARE.ide.libsEsp.map((l) => <li key={l}>{l}</li>)}</ul></div>
            </div>
            <ol className={s.steps}>{FIRMWARE.ide.steps.map((t) => <li key={t}>{t}</li>)}</ol>
            <p>Código: <a href={REPO}>{REPO.replace("https://", "")}</a></p>
          </details>
        </Section>

        <Section id="servo" step="1" title="Centra el servo antes de montar la puerta" lead={SERVO.intro}>
          <PcaChannelMap module="servo" />
          <ol className={s.steps}>{SERVO.steps.map((t) => <li key={t}>{t}</li>)}</ol>
          <p className={s.warnBox}>{SERVO_POWER_NOTE}</p><p className={s.warnBox}>{SERVO.fail}</p>
        </Section>

        <Section id="armado" step="2–10" title="Arma la estructura" lead={ORDER_TIP}>
          <ol className={s.build}>
            {BUILD.map((b) => (
              <li key={b.n} className={s.buildCard}>
                <img src={img(b.image)} alt={`Paso ${b.n}: ${b.panel}`} loading="lazy" />
                <div>
                  <p className={s.buildN}>Paso {b.n}</p>
                  <h3>{b.panel}</h3>
                  <p>{b.parts}</p>
                  <p className={s.screws}>{b.screws}</p>
                  {b.watch && <p className={s.watch}>{b.watch}</p>}
                </div>
              </li>
            ))}
          </ol>
          <figure className={s.figure}>
            <video src={img("armado.mp4")} autoPlay muted loop playsInline aria-label="Animación del armado completo" />
            <figcaption>El armado completo de la estructura, de la base a la casa cerrada. La vista 3D de cada paso está en la <a href={`${REPO}/wiki/3.-How-to-Build-It`}>wiki del repositorio</a>.</figcaption>
          </figure>
        </Section>

        <Section id="pines" title="Pines y conexiones" lead="Elige un módulo para ver a qué pin va cada cable. Los pines salen del programa del RP2040 y del pinout oficial de la DualMCU ONE.">
          <PinMap />
        </Section>

        <Section id="cuidado" title="Los módulos que más se dañan" lead="Estos son los errores que queman piezas o dejan la casa sin responder.">
          <div className={s.delicate}>
            {DELICATE.map((d) => (
              <article key={d.id} className={s.card}>
                <h3>{d.title}</h3>
                <ul className={s.bullets}>{d.points.map((p) => <li key={p}>{p}</li>)}</ul>
                <img className={s.diagram} src={img(d.image)} alt={d.title} loading="lazy" />
              </article>
            ))}
          </div>
        </Section>

        <Section id="checklist" title="Checklist antes de enchufar" lead="Toma un minuto con la casa todavía abierta. Revisar aquí cuesta menos que reemplazar un módulo.">
          <Checklist />
          <h3>Primera prueba</h3>
          <ol className={s.steps}>{FIRST_TEST.map((t) => <li key={t}>{t}</li>)}</ol>
          <p>Cuando todo responde, cierra la casa: junta la planta alta con la baja con las 4 llaves de MDF y pon el panel trasero B. El panel B se quita para darle mantenimiento a la electrónica.</p>
        </Section>

        <Section id="fallas" title="Si algo falla" lead="Desconecta siempre antes de revisar. Casi todas las fallas son un cable en el pin equivocado o el programa sin cargar.">
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th>Lo que pasa</th><th>Causa más probable</th><th>Qué hacer</th></tr></thead>
              <tbody>{TROUBLE.map((t) => <tr key={t.what}><td>{t.what}</td><td>{t.why}</td><td>{t.fix}</td></tr>)}</tbody>
            </table>
          </div>
        </Section>

        <Section id="codigo" title="El código" lead={CODE.intro}>
          <div className={s.two}>
            <pre className={s.code}>{CODE.tree}</pre>
            <pre className={s.code}>{CODE.defines}</pre>
          </div>
          <p>Repositorio: <a href={REPO}>{REPO.replace("https://", "")}</a> · <a href={WIKI}>Wiki DevLab</a> · <a href={SHOP}>Tienda</a></p>
        </Section>
      </main>

      <footer className={s.footer}>
        <p>UNIT Electronics · DevLab · Licencia MIT para el código del sitio.</p>
      </footer>
    </>
  );
}
