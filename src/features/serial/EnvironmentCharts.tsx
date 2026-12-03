import { useEffect, useRef } from "react";
import { DeviceIcon } from "./DeviceIcon";
import s from "./SerialPanel.module.css";

export type EnvironmentSample = {
  time: number;
  temperature: number | null;
  dark: boolean | null;
  rain: boolean | null;
};

type Reading = "temperature" | "dark" | "rain";
const charts = [
  { key: "temperature", title: "Temperatura", color: "#a34000", states: null },
  { key: "dark", title: "Oscuridad", color: "#5a42aa", states: ["Claro", "Oscuro"] },
  { key: "rain", title: "Lluvia", color: "#096e83", states: ["Seco", "Mojado"] },
] as const;
const number = new Intl.NumberFormat("es", { maximumFractionDigits: 1 });

function HistoryChart({ samples, chart }: {
  samples: EnvironmentSample[];
  chart: (typeof charts)[number];
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = samples.at(-1)?.[chart.key];
  const current = chart.states
    ? typeof latest === "boolean" ? chart.states[Number(latest)] : "—"
    : typeof latest === "number" ? `${number.format(latest)} °C` : "—";

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const draw = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (width < 90 || !height) return;
      const scale = window.devicePixelRatio || 1;
      element.width = Math.round(width * scale);
      element.height = Math.round(height * scale);
      context.scale(scale, scale);

      const key: Reading = chart.key;
      const points = samples.map(({ time, [key]: value }) => ({
        time, value: typeof value === "boolean" ? Number(value) : value,
      }));
      const valid = points.flatMap(({ value }) => value === null ? [] : [value]);
      if (!valid.length) {
        context.font = "13px system-ui";
        context.fillStyle = "#5b6270";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText("Sin lecturas", width / 2, height / 2);
        return;
      }
      const low = chart.states ? 0 : Math.floor(Math.min(...valid) - 0.5);
      const high = chart.states ? 1 : Math.ceil(Math.max(...valid) + 0.5);
      const last = points.at(-1)?.time ?? 0;
      const right = width - 10;
      const left = 51;
      const top = 17;
      const bottom = height - 24;
      const x = (time: number) => right - (last - time) / 120000 * (right - left);
      const y = (value: number) => bottom - (value - low) / (high - low) * (bottom - top);

      context.font = "11px system-ui";
      context.strokeStyle = "#d6dae0";
      context.fillStyle = "#5b6270";
      context.textAlign = "right";
      context.textBaseline = "middle";
      for (const value of [low, high]) {
        const label = chart.states ? chart.states[Number(value)] : `${number.format(value)} °C`;
        context.fillText(label ?? "", left - 5, y(value));
        context.beginPath();
        context.moveTo(left, y(value));
        context.lineTo(right, y(value));
        context.stroke();
      }
      context.textAlign = "left";
      context.fillText("−2 min", left, height - 8);
      context.textAlign = "right";
      context.fillText("Última", right, height - 8);

      context.save();
      context.beginPath();
      context.rect(left - 3, top - 4, right - left + 7, bottom - top + 8);
      context.clip();
      context.strokeStyle = chart.color;
      context.fillStyle = chart.color;
      context.lineWidth = 2;
      context.beginPath();
      let previous: (typeof points)[number] | undefined;
      for (const point of points) {
        if (point.value === null) {
          previous = undefined;
          continue;
        }
        if (previous?.value == null || point.time - previous.time > 3200) {
          context.moveTo(x(point.time), y(point.value));
        } else {
          if (chart.states) context.lineTo(x(point.time), y(previous.value));
          context.lineTo(x(point.time), y(point.value));
        }
        previous = point;
      }
      context.stroke();
      const final = points.at(-1);
      if (final && final.value !== null) {
        context.beginPath();
        context.arc(x(final.time), y(final.value), 3, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    return () => observer.disconnect();
  }, [samples, chart]);

  return (
    <figure className={s.chart}>
      <figcaption><span className={s.deviceHeading} style={{ color: chart.color }}><DeviceIcon name={chart.key} /> {chart.title}</span><strong>{current}</strong></figcaption>
      <canvas ref={canvas} role="img" aria-label={`Historial de ${chart.title.toLowerCase()} de hasta dos minutos. Última lectura: ${current}.`} />
    </figure>
  );
}

export function EnvironmentCharts({ samples }: { samples: EnvironmentSample[] }) {
  return <div className={s.charts}>{charts.map((chart) => <HistoryChart key={chart.key} samples={samples} chart={chart} />)}</div>;
}
