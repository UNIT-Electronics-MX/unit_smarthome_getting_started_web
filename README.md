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

El taller usa [duino/duino.ino](duino/duino.ino) en la UNIT DualMCU RP2040. El sketch reúne en un solo archivo el menú OLED, el control de la maqueta y la interfaz JSON por USB serie. La sección **Código** (`#codigo`) muestra y descarga este sketch y los dos de [examples/](examples/README.md). Los lee directamente del repositorio. El ZIP de esa sección conserva el proyecto original del kit como referencia.

Sin `public/firmware/manifest.json` la página muestra el camino con Arduino IDE. Con él, el ESP32 se carga desde el navegador (Chrome o Edge) y el RP2040 se descarga como `.uf2`.

```bash
tools/build-firmware.sh ../unit_kit_smarthome public/firmware
```

### Iluminación y pantalla de reposo

- **KY-018**. Conecta **S → A0-S (GPIO26)**, **+ → A0-V (3.3 V)** y **− → A0-G**. En **Calibrar luces**, pulsa el encoder con el sensor iluminado y vuelve a pulsarlo con el sensor cubierto. La calibración se guarda y activa el control automático de la puerta y de atrás. Puedes reactivarlo con **Activar luz AUTO**. En **Ver sensores** aparecen la lectura de A0, el estado **CLARO** u **OSCURO** y el modo de las luces exteriores.
- **NeoPixel**. El orden del sketch es **LED 0 interior**, **LED 1 atrás**, **LED 2 puerta**. Compruébalo con **Probar LEDs**. Cuando el control por fotoresistor está activo, **3 luces** aplica un cambio temporal hasta que cambia el estado de luz ambiente.
- **Fotoresistor**. Sin calibración personalizada, el RP2040 activa el estado oscuro a partir de 600 y vuelve a claro al bajar a 450 o menos. La escala ADC va de 0 a 1023. Si en automático parece aclarar mientras los NeoPixel están encendidos, el firmware mide con los focos apagados durante unos 40 ms antes de aceptar el cambio. La comprobación se repite como máximo una vez cada dos segundos. Activa **Exterior automático** desde Monitor básico para que Puerta y Trasero sigan el fotoresistor.
- **AHT10**. Conéctalo por I²C a **SDA GPIO4**, **SCL GPIO5**, **3.3 V** y **GND**. Su dirección es `0x38`. **Ver sensores** muestra la temperatura y la humedad. Tras 30 segundos de inactividad en el menú principal, la OLED muestra esas lecturas en reposo. Gira o pulsa el encoder para volver al menú.

### Ejemplos para Wi-Fi, Bluetooth LE y USB

Los [ejemplos DualMCU](examples/README.md) usan el mismo panel **Control de la casa** (`#serial`). El RP2040 atiende el USB CDC y la UART. El ESP32 enlaza la UART con WebSocket por Wi-Fi o con Web Bluetooth por BLE.

### Comandos JSON por Web Serial

La descripción de USB y del reflejo de CDC por UART en esta sección corresponde a `duino/duino.ino`.

En la guía web, abre **Control de la casa** (`#serial`) desde Chrome o Edge de escritorio por HTTPS o localhost. Conecta un cable USB de datos al **RP2040**, cierra el monitor serie de Arduino y pulsa **Conectar por Web Serial**. El panel abre el puerto a 115200 baudios. Para **Wi-Fi** o **Bluetooth LE**, usa las opciones del **ESP32**.

Puedes encender o apagar el ventilador y ajustar su velocidad de 20 a 100 % con la barra deslizante. **PWM actual** muestra el porcentaje de control aplicado durante la rampa y se actualiza con las lecturas continuas o al pulsar **Consultar ventilador**.

El monitor abre en **Monitor básico**, con un dibujo de la casa que refleja su estado, gráficas en vivo, encendido y apagado de cada foco y del ventilador, apagado general, apertura y cierre de la puerta, último intento RFID, mensajes a la OLED y reinicio del RP2040. **Avanzado** abre los ajustes de lámparas RGB, equipos y entorno. En **Lámparas**, selecciona interior, puerta o trasero y usa las barras roja, verde y azul. Pulsa **Aplicar color** para enviarlo o elige un tono cálido o frío. **Exterior por oscuridad** vuelve a activar el fotoresistor para los focos de puerta y trasero. El estado de oscuridad se conserva durante las pruebas de NeoPixel y vuelve a actualizarse al terminar. En **Equipos**, ajusta el ventilador, prueba la OLED durante 1 a 30 segundos o reinicia el RP2040. **Entorno** muestra hasta dos minutos de temperatura, oscuridad y lluvia. **Serie** muestra los mensajes JSON.

En **Usuarios RFID** puedes registrar, editar, desactivar y eliminar tarjetas. **Puerta y accesos** muestra los últimos intentos RFID del firmware y las aperturas y cierres recibidos durante la sesión del monitor. Usa **Abrir puerta** o **Cerrar puerta** para accionar el servo. El lector instalado registra intentos por tarjeta. Confirmar la dirección del paso requiere detección adicional.

Selecciona el puerto del **RP2040** en el monitor serie de Arduino, usa **115200 baudios** y elige **Nueva línea**. Envía un objeto JSON por línea. El campo `id` es un entero opcional que se devuelve en la respuesta para identificar la solicitud.

El firmware refleja el CDC USB por **UART0 física** (`Serial1`), a **115200 baudios, 8N1**. En la DualMCU, GPIO0 es TX (D1) y GPIO1 es RX (D0). Para un adaptador de **3,3 V**, conecta RX del adaptador a GPIO0, TX a GPIO1 y GND en común. La UART0 también está conectada al ESP32 en la DualMCU. Usa un solo transmisor en GPIO1.

La UART muestra las órdenes CDC como eventos `command` con `source:"usb_cdc"` y refleja sus respuestas y eventos. También acepta comandos JSON directamente, uno por línea. `serial.help` lista los comandos, incluido `system.reboot`.

```jsonl
{"id":1,"cmd":"status.get"}
{"id":2,"cmd":"lights.set","target":"inside","mode":"white"}
{"id":3,"cmd":"lights.set","target":"exterior","mode":"auto"}
{"id":4,"cmd":"sound.set","doorbell":"soft"}
{"id":5,"cmd":"sound.play","hz":1200,"ms":200}
{"id":6,"cmd":"cards.list"}
{"id":7,"cmd":"access.log"}
```

Para controlar la maqueta desde el puerto serie, envía estas líneas individualmente:

```jsonl
{"id":11,"cmd":"ldr.get"}
{"id":12,"cmd":"door.set","state":"open"}
{"id":13,"cmd":"door.set","state":"closed"}
{"id":14,"cmd":"fan.set","enabled":true,"speed_pct":60}
{"id":15,"cmd":"fan.set","enabled":false}
{"id":16,"cmd":"lights.rgb","target":"inside","r":40,"g":100,"b":255}
```

| Comando | Parámetros y efecto |
| --- | --- |
| `serial.help` | Devuelve los comandos disponibles y el formato del puerto. |
| `system.reboot` | Reinicia el RP2040 y conserva los ajustes y las tarjetas guardadas. Tras recibir la respuesta, vuelve a conectar por USB. |
| `status.get` | Consulta sensores, modos de luz, puerta, vigilancia, ventilador, sonido y número de tarjetas. |
| `sensors.get` | Devuelve el estado de los sensores en `data`. |
| `sensors.stream` | Usa `enabled:true` para recibir un evento `sensors` cada segundo y cada vez que se toca o se suelta el sensor táctil. Usa `enabled:false` para detenerlos. |
| `oled.test` | Muestra un patrón de prueba en la OLED durante `seconds` (1 a 30). |
| `oled.message` | Muestra `text` (1 a 60 caracteres ASCII imprimibles) durante `seconds` (1 a 30). El panel básico envía el mensaje durante 10 segundos. |
| `led.test` | Alterna rojo, verde y azul en `target` (`inside`, `door` o `back`) durante `seconds` (1 a 30). |
| `diagnostic.stop` | Detiene las pruebas de OLED y NeoPixel. |
| `ldr.get` | Devuelve la lectura A0, el estado de oscuridad y los umbrales de fábrica o referencias de calibración. |
| `ldr.defaults` | Restaura los umbrales de fábrica y pone Puerta y Trasero en automático. |
| `door.set` | Usa `state:"open"` o `state:"closed"`. Al abrir, `auto_close` es opcional y se activa por defecto. La vigilancia bloquea la apertura por USB y la alarma de fuego tiene prioridad. |
| `fan.set` | `enabled` enciende o apaga el ventilador con rampa. `speed_pct` fija una velocidad de 20 a 100 y se guarda en EEPROM. Puedes enviar uno o ambos campos. La respuesta exitosa incluye `fan_pct`, `fan_target_pct` y `fan_speed_setting_pct`. |
| `lights.set` | Usa `door` con `indicator`, `on`, `off`, `auto` o `rgb`. Usa `inside` o `back` con `off`, `white`, `warm`, `rainbow` o `rgb`. `back` también acepta `auto`. Usa `exterior` con `on`, `off` o `auto` para controlar puerta y atrás a la vez. Usa `all` con `off` para apagar los tres focos. Puerta y Trasero retoman el modo automático cuando cambia el estado del fotoresistor o tras tres segundos. El modo `rgb` recupera el último color guardado. |
| `lights.rgb` | Selecciona un color fijo con `r`, `g` y `b` entre 0 y 255. `target` acepta `door`, `inside`, `back`, `exterior` o `all`. Para volver al control por el fotoresistor, envía `lights.set` con `target:"exterior"` y `mode:"auto"`. |
| `sound.set` | `enabled` para activar o desactivar el sonido general y/o `doorbell` para elegir el timbre `classic`, `short` o `soft`. |
| `sound.play` | Prueba un tono con `hz` entre 100 y 5000 y `ms` entre 20 y 2000. |
| `cards.list` | Devuelve UID, nombre y estado de las tarjetas RFID. |
| `cards.add` | Registra un `uid`. Puedes indicar `name` y `enabled`. |
| `cards.update` | Edita la tarjeta indicada en `uid`. Envía al menos uno de `name`, `enabled` o `new_uid`. |
| `cards.delete` | Elimina la tarjeta indicada en `uid`. |
| `access.log` | Devuelve hasta 12 intentos de acceso RFID desde el último arranque, del más reciente al más antiguo. |
| `access.set` | Ajusta el cierre automático con `open_seconds` entre 1 y 15. |

Escribe el UID hexadecimal sin espacios ni separadores. Los nombres de tarjeta admiten hasta ocho caracteres del menú OLED (mayúsculas, números, espacios, guion y guion bajo).

```jsonl
{"id":8,"cmd":"cards.add","uid":"A1B2C3D4","name":"ANA","enabled":true}
{"id":9,"cmd":"cards.update","uid":"A1B2C3D4","enabled":false}
{"id":10,"cmd":"access.set","open_seconds":5}
```

Cada comando devuelve un evento `response` con `ok`. Las consultas incluyen `data` y los errores incluyen `error`. Los eventos `ldr` se emiten al conectar el monitor, al cambiar entre claro y oscuro o si la lectura varía al menos 8 puntos desde el último reporte, con un intervalo mínimo de 1 segundo para cambios de lectura. El firmware también emite eventos `startup` con el diagnóstico de arranque y `log` con mensajes de operación. Los ajustes y las tarjetas se guardan en EEPROM. El historial se mantiene en RAM.

Para ver los sensores en el monitor serie, envía una de estas líneas según lo que necesites:

```jsonl
{"id":17,"cmd":"sensors.get"}
{"id":18,"cmd":"sensors.stream","enabled":true}
{"id":19,"cmd":"sensors.stream","enabled":false}
```

La consulta puntual devuelve una respuesta como esta:

```json
{"event":"response","ok":true,"id":17,"cmd":"sensors.get","data":{"ldr":420,"dark":false,"temperature_c":24.6,"humidity_pct":51.2,"flame":false,"rain":false,"touch":true}}
```

Los eventos periódicos y los cambios del sensor táctil llevan el mismo objeto `data`. El panel muestra el estado actual de `touch` y conserva la hora del último toque recibido. Cada conexión tiene su propio envío continuo. Empieza desactivado y se detiene al desconectar. `flame`, `rain` y `touch` son estados filtrados. El AHT10 actualiza sus valores aproximadamente cada 2.5 segundos y devuelve `null` si no hay una lectura válida.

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
- Validar el binario del script en la DualMCU ONE. El script usa `rp2040:rp2040:rpipico` y el sketch se compiló localmente con `Uelectronics:rp2040:DualMCU_RP2040`.
- Que `tools/build-firmware.sh` compile tal cual: no se pudo correr en el entorno donde se escribió.

## Futuras ampliaciones

- **PIR HC-SR505.** El módulo probado requiere 5 V. Antes de incorporarlo, queda pendiente validar su alimentación y que la señal de salida sea compatible con el RP2040.
- **Receptor IR HX1838.** La recepción del control remoto sigue pendiente de confirmar. [nec_test](nec_test/nec_test.ino) queda como prueba independiente del protocolo NEC.
