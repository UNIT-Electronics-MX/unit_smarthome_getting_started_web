Binarios que carga el sitio desde el navegador. `manifest.json` indica qué archivo va a cada micro.

| Micro | Archivo | Carga |
| --- | --- | --- |
| ESP32 | `ESP32_GENERIC-20260824-v1.29.0.bin` | esptool-js, en `0x1000`, con borrado previo |
| RP2040 | `RPI_PICO-20260824-v1.29.0.uf2` | WebUSB (PICOBOOT) o copia a `RPI-RP2` |

Son las versiones oficiales de MicroPython para [ESP32](https://micropython.org/download/ESP32_GENERIC/) y [Raspberry Pi Pico](https://micropython.org/download/RPI_PICO/). Para actualizarlas, reemplaza los archivos y sus nombres en `manifest.json`.

Para WebUSB, abre el sitio en Chrome o Edge de escritorio mediante HTTPS o localhost. En Linux puede hacer falta la [regla udev de Raspberry Pi](https://github.com/raspberrypi/picotool/blob/master/udev/60-picotool.rules). En Windows, si el navegador no puede abrir el dispositivo, revisa el [controlador WinUSB para la interfaz PICOBOOT](https://github.com/raspberrypi/picotool#zadig). También puedes descargar el UF2 y copiarlo manualmente a `RPI-RP2`.
