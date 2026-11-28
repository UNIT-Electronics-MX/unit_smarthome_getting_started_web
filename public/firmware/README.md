Aquí van los binarios que usa el flasheo web. Los genera `tools/build-firmware.sh` (o el workflow).

- `manifest.json`: lista de partes y offsets
- `esp32/smarthome-esp32.merged.bin` (0x0) y `esp32/smarthome-littlefs.bin` (0x290000)
- `rp2040/smarthome-rp2040.uf2`

Si no hay `manifest.json`, la página muestra el camino con Arduino IDE.
