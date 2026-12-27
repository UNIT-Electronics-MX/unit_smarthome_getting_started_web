import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rename, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Document, NodeIO } from "@gltf-transform/core";
import loadOcct from "occt-import-js";

const project = fileURLToPath(new URL("../", import.meta.url));
const cad = {
  dualmcu: "unit-dualmcu-one-esp32-rp2040-1.snapshot.8/UNIT DualMCU ONE.step",
  oled: "display-oled-ssd1306-de-0-96-1.snapshot.6/OLED-128x64-0.96.step",
  mx1508: "doble-puente-h-mx1508-1.snapshot.4/Doble Puente H Mx1508 v12.step",
  hub: "unit-modulo-hub-i2c-1.snapshot.2/UNIT Módulo Hub I2C.step",
  pca9685: "pca9685-servo-controller-board-1.snapshot.8/PCA9685_Servo_Controller_Board.step",
  rfid: "modulo-sensor-rfid-rc522-rf-ic-1.snapshot.4/PCB - Modulo .step",
  tarjeta: "modulo-sensor-rfid-rc522-rf-ic-1.snapshot.4/Tarjeta RFID.step",
  llavero: "modulo-sensor-rfid-rc522-rf-ic-1.snapshot.4/Llavero Tag RFID.step",
};

const selected = process.argv.slice(2);
const ids = selected.length ? selected : Object.keys(cad);
for (const id of ids) {
  if (!Object.hasOwn(cad, id)) throw new Error(`Modelo desconocido: ${id}`);
}

let occt;
const io = new NodeIO();
const output = resolve(project, "public/modelos");
await mkdir(output, { recursive: true });

function meshGroups(meshes, zUp) {
  const groups = new Map();
  for (const mesh of meshes) {
    const { position, normal } = mesh.attributes;
    const faces = mesh.brep_faces ?? [];
    const indices = mesh.index.array;
    const fallback = mesh.color ?? [0.55, 0.57, 0.61];
    const remaps = new Map();
    let faceIndex = 0;

    for (let offset = 0; offset < indices.length; offset += 3) {
      const triangle = offset / 3;
      while (faces[faceIndex]?.last < triangle) faceIndex++;
      const face = faces[faceIndex];
      const color = face && face.first <= triangle && triangle <= face.last ? face.color ?? fallback : fallback;
      const key = color.join("/");
      if (!groups.has(key)) groups.set(key, { color, positions: [], normals: [], indices: [], hasNormals: true });
      if (!remaps.has(key)) remaps.set(key, new Map());
      const group = groups.get(key);
      const remap = remaps.get(key);

      for (let corner = 0; corner < 3; corner++) {
        const vertex = indices[offset + corner];
        if (!remap.has(vertex)) {
          remap.set(vertex, group.positions.length / 3);
          const axis = vertex * 3;
          // glTF usa metros y Y arriba. El STEP del PCA9685 ya está orientado en Y.
          const yAxis = zUp ? axis + 2 : axis + 1;
          const zAxis = zUp ? axis + 1 : axis + 2;
          const zSign = zUp ? -1 : 1;
          group.positions.push(position.array[axis] / 1000, position.array[yAxis] / 1000, zSign * position.array[zAxis] / 1000);
          if (normal) {
            const x = normal.array[axis];
            const y = normal.array[yAxis];
            const z = zSign * normal.array[zAxis];
            const length = Math.hypot(x, y, z);
            if (length > 0) group.normals.push(x / length, y / length, z / length);
            else group.hasNormals = false;
          } else {
            group.hasNormals = false;
          }
        }
        group.indices.push(remap.get(vertex));
      }
    }
  }
  return groups;
}

function toGltf(id, meshes, zUp) {
  const document = new Document();
  const buffer = document.createBuffer();
  const model = document.createMesh(id);
  document.createScene().addChild(document.createNode(id).setMesh(model));

  for (const group of meshGroups(meshes, zUp).values()) {
    const positions = document.createAccessor().setType("VEC3").setArray(Float32Array.from(group.positions)).setBuffer(buffer);
    const IndexArray = group.positions.length / 3 < 65536 ? Uint16Array : Uint32Array;
    const indices = document.createAccessor().setType("SCALAR").setArray(IndexArray.from(group.indices)).setBuffer(buffer);
    const material = document.createMaterial()
      .setBaseColorFactor([...group.color, 1])
      .setMetallicFactor(0)
      .setRoughnessFactor(0.68)
      .setDoubleSided(true);
    const primitive = document.createPrimitive().setAttribute("POSITION", positions).setIndices(indices).setMaterial(material);
    if (group.hasNormals) {
      const normals = document.createAccessor().setType("VEC3").setArray(Float32Array.from(group.normals)).setBuffer(buffer);
      primitive.setAttribute("NORMAL", normals);
    }
    model.addPrimitive(primitive);
  }

  return document;
}

async function convert(id, source, destination) {
  const zUp = id !== "pca9685";
  const finerCurves = id === "hub" || id === "oled";
  const linearDeflection = finerCurves ? 0.04 : 0.12; // mm
  const angularDeflection = finerCurves ? 0.16 : 0.55; // rad
  const draw = process.env.UNIT_OCCT_DRAW;
  if (draw) {
    const commands = [
      "pload MODELING OCAFKERNEL XDE",
      "ReadStep pcb $env(UNIT_STEP_INPUT)",
      "XGetOneShape shape pcb",
      `incmesh shape ${linearDeflection} -angular ${finerCurves ? 9.2 : 32} -parallel 1`,
      `WriteGltf pcb $env(UNIT_GLB_OUTPUT) -systemCoordSys ${zUp ? "Zup" : "Yup"} -mergeFaces 1`,
    ];
    execFileSync(draw, ["-b", "-c", commands.join("\n")], {
      env: { ...process.env, UNIT_STEP_INPUT: source, UNIT_GLB_OUTPUT: destination },
      stdio: "inherit",
    });
    return;
  }

  occt ??= await loadOcct();
  const result = occt.ReadStepFile(await readFile(source), {
    linearUnit: "millimeter",
    linearDeflectionType: "absolute_value",
    linearDeflection,
    angularDeflection,
  });
  if (!result.success || !result.meshes.length) throw new Error(`No se pudo leer ${source}`);
  await io.write(destination, toGltf(id, result.meshes, zUp));
}

const temp = await mkdtemp(join(tmpdir(), "unit-cad-"));
try {
  for (const id of ids) {
    const source = resolve(project, "bk", cad[id]);
    console.log(`Convirtiendo ${id}…`);
    const glb = join(temp, `${id}.glb`);
    const zip = join(temp, `${id}-step.zip`);
    const needsOptimization = id === "dualmcu" || id === "pca9685";
    const geometry = needsOptimization ? join(temp, `${id}-unpacked.glb`) : glb;
    await convert(id, source, geometry);
    if (needsOptimization) {
      const packer = resolve(project, "node_modules/gltfpack/cli.js");
      execFileSync(process.execPath, [packer, "-i", geometry, "-o", glb, "-kn", "-km"]);
    }
    const glbSize = (await stat(glb)).size;
    execFileSync("zip", ["-j", "-9", zip, source]);
    console.log(`${id}: ${glbSize} bytes GLB, ${(await stat(zip)).size} bytes STEP comprimido`);
    await rename(glb, join(output, `${id}.glb`));
    await rename(zip, join(output, `${id}-step.zip`));
  }
} finally {
  await rm(temp, { recursive: true });
}
