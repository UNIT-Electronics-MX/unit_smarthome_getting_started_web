# UNIT Smart Home · Primeros pasos

Sitio de una sola página para el kit UNIT Smart Home (AR4623): carga de firmware desde el navegador, centrado del servo, armado paso a paso, mapa interactivo de pines, checklist antes de enchufar y solución de fallas.

Misma base que Pulsar C5 Labs: Vite + React + TypeScript, los mismos design tokens (`src/styles/tokens.css`) y el mismo esptool-js local (`src/vendor/esptool-js`).

## Correr

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # sale en dist/, se puede servir desde cualquier carpeta (base "./")
```

## Estructura

```
src/content/kit.ts            todo el texto, pines, pasos y fallas (editar aquí)
src/features/flasher/         flasheo web del ESP32 (Web Serial + esptool-js) y manifest del firmware
src/features/pinmap/          mapa interactivo de la Sensor Shield
src/features/checklist/       checklist con avance guardado en el navegador
public/img/                   fotos, renders y diagramas de conexión
public/firmware/              binarios para el flasheo web (los genera tools/build-firmware.sh)
tools/build-firmware.sh       compila ESP32 + RP2040 con arduino-cli y escribe manifest.json
.github/workflows/deploy.yml  compila firmware, construye el sitio y publica en GitHub Pages
```

## Firmware

Sin `public/firmware/manifest.json` la página muestra el camino con Arduino IDE. Con él, el ESP32 se carga desde el navegador (Chrome o Edge) y el RP2040 se descarga como `.uf2`.

```bash
tools/build-firmware.sh ../unit_kit_smarthome public/firmware
```

## Modelos 3D

La sección **Modelos 3D** carga los GLB de `public/modelos/` bajo demanda. Las fichas y los diagramas usan vistas WebP capturadas desde esos mismos GLB. Las descargas ZIP conservan los STEP originales. Para regenerar los GLB y ZIP con los archivos de `bk/`, instala las dependencias del proyecto y asegúrate de tener `zip` disponible:

```bash
node tools/convert-cad.mjs
node tools/convert-cad.mjs oled mx1508 hub rfid tarjeta llavero
```

El STEP de la DualMCU ocupa unos 79 MB. Open CASCADE nativo también conserva mejor los materiales del MX1508 y el RC522. Usa `UNIT_OCCT_DRAW=/ruta/a/DRAWEXE node tools/convert-cad.mjs dualmcu mx1508 rfid` para esas piezas. La compilación web usa los archivos ya convertidos.

### Casa completa (`casa.glb`)

`bk/Ensamble.step` (unos 95 MB) es demasiado grande para la versión WebAssembly de OCCT, así que se convierte con OCCT nativo desde Python. El GLB conserva el árbol del ensamble y el taller lo usa en **Ver en 3D**: cada paso de armado muestra lo montado hasta ese paso y resalta en amarillo las piezas nuevas. Qué nodo va en cada paso se define en `src/content/casa.ts`.

```bash
python3 -m venv ~/.venvs/occt && ~/.venvs/occt/bin/pip install cadquery-ocp
node tools/convert-assembly.mjs            # UNIT_SIMPLIFY=0.5 para más detalle (≈8 MB)
```

Si el ensamble cambia de estructura en Fusion, revisa que las rutas de `casa.ts` sigan existiendo. El Sensor Shield no tiene STEP: `node tools/build-shield-glb.mjs` genera su modelo aproximado.

## Pendiente de validar

- Alimentación del RC522 (3.3 V) y jumper SEL de la Sensor Shield.
- Orden físico de la cadena de NeoPixel y alimentación del puente H.
- FQBN del RP2040 para la DualMCU ONE (el script usa `rp2040:rp2040:rpipico`).
- Que `tools/build-firmware.sh` compile tal cual: no se pudo correr en el entorno donde se escribió.
