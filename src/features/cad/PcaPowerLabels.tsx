import s from "./PcaPowerLabels.module.css";

/** Anclajes sobre el cabezal izquierdo y la bornera del modelo pca9685.glb. */
export function PcaPowerLabels() {
  return (
    <>
      <span slot="hotspot-vcc" className={s.label} data-position="0.068m 0.006m -0.0165m" data-normal="0 1 0" data-visibility-attribute="visible">VCC · Hub 3.3 V</span>
      <span slot="hotspot-vplus" className={s.label} data-position="0.031m 0.011m -0.0037m" data-normal="0 1 0" data-visibility-attribute="visible">V+ · Shield 3.3 V</span>
    </>
  );
}
