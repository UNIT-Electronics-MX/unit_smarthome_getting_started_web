/** Contrato de public/firmware/manifest.json. `erase` borra toda la flash antes de escribir. */
export interface EspPart { path: string; offset: number }
export interface FirmwareManifest {
  version: string;
  built: string;
  esp32: { chip: "ESP32"; parts: EspPart[]; erase: boolean };
  rp2040: { uf2: string };
}

const SECTOR = 0x1000;

function parseOffset(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isSafeInteger(n) || n < 0 || n % SECTOR !== 0) throw new Error(`offset inválido: ${String(v)}`);
  return n;
}

export function parseManifest(raw: unknown): FirmwareManifest {
  if (typeof raw !== "object" || raw === null) throw new Error("manifest vacío");
  const r = raw as Record<string, unknown>;
  const esp = r.esp32 as Record<string, unknown> | undefined;
  const rp = r.rp2040 as Record<string, unknown> | undefined;
  if (!esp || !Array.isArray(esp.parts) || esp.parts.length === 0) throw new Error("faltan partes del ESP32");
  if (!rp || typeof rp.uf2 !== "string") throw new Error("falta el .uf2 del RP2040");
  const parts = (esp.parts as unknown[]).map((p) => {
    const o = p as Record<string, unknown>;
    if (typeof o.path !== "string" || !o.path.endsWith(".bin")) throw new Error("parte sin .bin");
    return { path: o.path, offset: parseOffset(o.offset) };
  }).sort((a, b) => a.offset - b.offset);
  return {
    version: typeof r.version === "string" ? r.version : "sin versión",
    built: typeof r.built === "string" ? r.built : "",
    esp32: { chip: "ESP32", parts, erase: esp.erase === true },
    rp2040: { uf2: rp.uf2 },
  };
}

export const firmwareUrl = (path: string) => `${import.meta.env.BASE_URL}firmware/${path}`;

export async function loadManifest(): Promise<FirmwareManifest | null> {
  try {
    const res = await fetch(firmwareUrl("manifest.json"), { cache: "no-cache" });
    if (!res.ok) return null;
    return parseManifest(await res.json());
  } catch {
    return null;
  }
}
