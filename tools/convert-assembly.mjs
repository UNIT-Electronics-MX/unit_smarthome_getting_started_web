// Convierte bk/Ensamble.step (casa completa) a public/modelos/casa.glb conservando el árbol del
// ensamble (MDF, Electronica, Tornilleria y Cableado por letra de panel) para mostrarlo por paso.
//
// Requiere OCCT nativo en Python: la versión WebAssembly no alcanza a teselar el ensamble.
//   python3 -m venv ~/.venvs/occt && ~/.venvs/occt/bin/pip install cadquery-ocp
// Uso: node tools/convert-assembly.mjs [ruta.step]
//   UNIT_OCCT_PYTHON  intérprete con cadquery-ocp (por defecto ~/.venvs/occt/bin/python)
//   UNIT_SIMPLIFY     fracción de triángulos que conserva gltfpack (por defecto 0.25)
import { execFileSync } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";

const project = fileURLToPath(new URL("../", import.meta.url));
const source = resolve(project, process.argv[2] ?? "bk/Ensamble.step");
const output = resolve(project, "public/modelos/casa.glb");
const python = process.env.UNIT_OCCT_PYTHON ?? join(homedir(), ".venvs/occt/bin/python");
const simplify = process.env.UNIT_SIMPLIFY ?? "0.25";

const temp = await mkdtemp(join(tmpdir(), "unit-casa-"));
try {
  // Algunos editores dejan basura antes de la cabecera; OCCT exige que empiece con ISO-10303-21.
  let step = source;
  const bytes = await readFile(source);
  const start = bytes.indexOf("ISO-10303-21;");
  if (start > 0) {
    console.warn(`Aviso: ${start} byte(s) antes de la cabecera ISO-10303-21; se ignoran.`);
    step = join(temp, "ensamble.step");
    await writeFile(step, bytes.subarray(start));
  }

  const raw = join(temp, "casa-raw.glb");
  execFileSync(python, ["-I", resolve(project, "tools/step-to-glb.py"), step, raw, "0.3", "Zup"], { stdio: "inherit" });

  // Materiales por grupo del ensamble: el STEP no trae el color del MDF ni la transparencia del acrílico.
  const io = new NodeIO();
  const doc = await io.read(raw);
  const wood = doc.createMaterial("MDF").setBaseColorFactor([0.56, 0.36, 0.19, 1]).setRoughnessFactor(0.8).setMetallicFactor(0);
  const acrylic = doc.createMaterial("Acrilico").setBaseColorFactor([0.85, 0.92, 1, 0.35]).setAlphaMode("BLEND").setRoughnessFactor(0.1).setMetallicFactor(0);
  const paint = (node, material) => node.traverse((child) => {
    for (const prim of child.getMesh()?.listPrimitives() ?? []) prim.setMaterial(material);
  });
  for (const node of doc.getRoot().listNodes()) {
    const name = node.getName();
    if (name === "MDF:1") paint(node, wood);
    if (name === "Acrilico:1") paint(node, acrylic);
  }
  const painted = join(temp, "casa-painted.glb");
  await io.write(painted, doc);

  const packed = join(temp, "casa.glb");
  // -kn conserva los nodos con nombre (paneles), -km los materiales, -si simplifica la malla.
  execFileSync(process.execPath, [resolve(project, "node_modules/gltfpack/cli.js"), "-i", painted, "-o", packed, "-kn", "-km", "-si", simplify], { stdio: "inherit" });
  await copyFile(packed, output);
  console.log(`casa.glb: ${(await stat(output)).size} bytes`);
} finally {
  await rm(temp, { recursive: true });
}
