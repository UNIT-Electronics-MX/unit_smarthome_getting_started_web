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
src/features/flasher/         flasheo web de ESP32 (Web Serial) y RP2040 (WebUSB)
src/features/pinmap/          mapa interactivo de la Sensor Shield
src/features/checklist/       checklist con avance guardado en el navegador
public/img/                   fotos, renders y diagramas de conexión
src/features/micropython/      demos, copia de archivos y consola por USB
public/firmware/              binarios de MicroPython para el flasheo web
examples/micropython/         programas y ejemplos para ESP32 y RP2040
.github/workflows/deploy.yml  construye el sitio y publica en GitHub Pages
```

## Base compartida

`src/styles/` y los componentes comunes de `src/ui/` son iguales a los de la plantilla `unit_getting_started_template`. Lo propio de Smart Home está en `src/taller/`, `src/features/` y `src/content/`. Los cambios a la base se hacen primero en la plantilla, cuyo README explica las convenciones y cómo comparar las copias.

## MicroPython

La sección **MicroPython** (`#micropython`) programa la casa desde Chrome o Edge de escritorio:

1. Abre **Firmware**. Pon el RP2040 en modo BOOT y selecciona **Instalar MicroPython por WebUSB**. También puedes copiar el `.uf2` a `RPI-RP2`. Para el ESP32, usa el instalador esptool-js. Los binarios están en [public/firmware/](public/firmware/README.md).
2. Abre **Programas y consola** y conecta por USB. Revisa o edita los programas, ejecuta las demos y consulta su salida en la consola. Puedes enviar instrucciones Python como `print("Hola")`. Para que la placa arranque con **Casa completa**, selecciona **Guardar y arrancar**. El código está en [examples/micropython/](examples/micropython/README.md).

Puedes mantener conectados el RP2040 y el ESP32 al mismo tiempo. Selecciona cada micro y abre su puerto USB en **Programas y consola**. Cada uno conserva su consola y los mensajes de su sesión.

El flujo parte de Pulsar C5 Labs. `src/features/micropython/repl.ts` copia los archivos por el raw REPL, como `mpremote cp`.

### Control de la casa

Copia **Casa completa** al RP2040. En **Control de la casa** (`#serial`), conecta por Web Serial desde Chrome o Edge de escritorio en HTTPS o localhost. Una terminal serie también puede enviar objetos JSON, uno por línea, a 115200 baudios. Por ejemplo, `{"id":1,"cmd":"status.get"}` solicita el estado de la casa.

Para usar Wi-Fi, abre **Control por Wi-Fi** y pulsa **Configurar Wi-Fi** para aplicar la red y la contraseña a `main.py` antes de copiarlo al ESP32. Conecta el panel a la dirección IP que muestra el programa. El ESP32 se comunica con el RP2040 por la UART interna.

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
- Validar la instalación y los programas MicroPython en la DualMCU ONE.

## Futuras ampliaciones

- **PIR HC-SR505.** El módulo probado requiere 5 V. Antes de incorporarlo, queda pendiente validar su alimentación y que la señal de salida sea compatible con el RP2040.
- **Receptor IR HX1838.** La recepción del control remoto sigue pendiente de confirmar.
