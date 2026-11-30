#!/usr/bin/env bash
# Compila los dos programas del kit y deja todo listo para el flasheo web.
# Uso: tools/build-firmware.sh <ruta a unit_kit_smarthome> <salida, normalmente public/firmware>
# Requiere arduino-cli en el PATH. Lo corre el workflow .github/workflows/deploy.yml.
set -euo pipefail

SRC="${1:?ruta al repositorio unit_kit_smarthome}"
OUT="${2:-public/firmware}"
ESP_SKETCH="$SRC/software/ESP32/Smart_Home_App_ESP_COMV4"
RP_SKETCH="$SRC/software/RP2040/Smart_Home_RP_V1"

# Placas. ESP32-WROOM-32 de la DualMCU ONE con la tabla de particiones por defecto (LittleFS en 0x290000, 0x160000).
ESP_FQBN="esp32:esp32:esp32"
RP_FQBN="rp2040:rp2040:rpipico"   # Verificar contra el paquete de UNIT si la DualMCU ONE necesita otra variante.
FS_OFFSET=0x290000
FS_SIZE=0x160000

arduino-cli config init --overwrite >/dev/null
arduino-cli config add board_manager.additional_urls \
  https://espressif.github.io/arduino-esp32/package_esp32_index.json \
  https://github.com/earlephilhower/arduino-pico/releases/download/global/package_rp2040_index.json
arduino-cli core update-index
arduino-cli core install esp32:esp32 rp2040:rp2040
arduino-cli lib install \
  "ArduinoJson" "Adafruit AHT10" "Adafruit GFX Library" "Adafruit SSD1306" "Adafruit NeoPixel" \
  "Adafruit PWM Servo Driver Library" "IRremote" "MFRC522" "Async TCP" "ESP Async WebServer"

BUILD="$(mktemp -d)"
mkdir -p "$OUT/esp32" "$OUT/rp2040"

echo "== ESP32"
arduino-cli compile --fqbn "$ESP_FQBN" --output-dir "$BUILD/esp32" "$ESP_SKETCH"
cp "$BUILD/esp32/Smart_Home_App_ESP_COMV4.ino.merged.bin" "$OUT/esp32/smarthome-esp32.merged.bin"

MKLITTLEFS="$(find "$HOME/.arduino15/packages/esp32/tools" -type f -name mklittlefs | head -n1)"
"$MKLITTLEFS" -c "$ESP_SKETCH/data" -p 256 -b 4096 -s "$((FS_SIZE))" "$OUT/esp32/smarthome-littlefs.bin"

echo "== RP2040"
arduino-cli compile --fqbn "$RP_FQBN" --output-dir "$BUILD/rp2040" "$RP_SKETCH"
cp "$BUILD/rp2040/Smart_Home_RP_V1.ino.uf2" "$OUT/rp2040/smarthome-rp2040.uf2"

VERSION="$(git -C "$SRC" rev-parse --short HEAD 2>/dev/null || echo local)"
cat > "$OUT/manifest.json" <<JSON
{
  "version": "$VERSION",
  "built": "$(date -u +%Y-%m-%d)",
  "esp32": {
    "chip": "ESP32",
    "parts": [
      { "path": "esp32/smarthome-esp32.merged.bin", "offset": "0x0" },
      { "path": "esp32/smarthome-littlefs.bin", "offset": "$FS_OFFSET" }
    ]
  },
  "rp2040": { "uf2": "rp2040/smarthome-rp2040.uf2" }
}
JSON
echo "Firmware listo en $OUT"
