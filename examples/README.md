# UNIT Smart Home por Wi-Fi, Bluetooth LE y USB

Los dos sketches usan el mismo protocolo JSON por línea de **Control de la casa** (`#serial`). El RP2040 ejecuta los controles y lee los sensores. El ESP32 reenvía comandos y respuestas por la UART.

| Conexión desde la web | Ruta hasta el RP2040 |
| --- | --- |
| Web Serial | USB CDC directo al RP2040 |
| Wi-Fi | WebSocket → ESP32 → UART |
| Bluetooth LE | Web Bluetooth → ESP32 → UART |

## Carga en Arduino IDE

1. Abre [SmartHome_RP2040.ino](SmartHome_RP2040/SmartHome_RP2040.ino). Selecciona **UNIT DualMCU RP2040** y **Tools → USB Stack → Adafruit TinyUSB**. Instala MFRC522, Adafruit GFX Library, Adafruit SSD1306 y Adafruit NeoPixel. Carga el sketch en el RP2040.
2. Abre [SmartHome_ESP32.ino](SmartHome_ESP32/SmartHome_ESP32.ino). Selecciona **UNIT DualMCU-ONE ESP32** y **Tools → Partition Scheme → No OTA (2MB APP/2MB SPIFFS)**. El sketch usa las bibliotecas incluidas en el paquete de la placa.
3. La DualMCU ONE ya conecta los micros por UART. Si los conectas como placas separadas, cruza TX y RX a **3,3 V** y une GND. El enlace usa **115200 baud, 8N1**.

Al arrancar, el ESP32 espera hasta 15 segundos una respuesta del RP2040 por UART y luego le solicita un solo reinicio. Cuando el RP2040 está listo, la OLED muestra la dirección durante 10 segundos. **LAN** identifica la dirección que asignó el router por DHCP. El monitor serie también muestra la URL WebSocket completa.

Si Arduino IDE muestra `Multiple libraries were found for "BLEDevice.h"` y selecciona `Arduino/libraries/ESP32_BLE_Arduino`, mueve esa biblioteca antigua fuera de `Arduino/libraries`. Al verificar de nuevo, el IDE debe usar la biblioteca `BLE` incluida en el paquete de placas **Uelectronics ESP32**.

| RP2040 | ESP32 |
| --- | --- |
| GPIO0 · TX | GPIO16 · RX |
| GPIO1 · RX | GPIO17 · TX |
| GND | GND |

## Conexión desde el navegador

Para armar por etapas, carga `SmartHome_RP2040.ino` una vez. Desde el paso 3, pulsa **Conectar RP2040 por USB** en **Taller**. Las pruebas y su estado aparecen junto a las instrucciones del paso. El modo de armado sigue activo al desconectar el USB. Al terminar, ve a **Enciende y prueba** y pulsa **Terminar pruebas y abrir Control de la casa** en el panel de instrucciones. Desconecta USB y toda fuente antes de cambiar cables. Deja el motor DC y el puente H desconectados durante las pruebas por USB.

- **Web Serial**. Conecta el USB del RP2040, cierra el monitor serie de Arduino y elige el puerto del RP2040 en la web.
- **Wi-Fi**. Configura el ESP32 por Bluetooth y conecta tu equipo a la misma red. En **Control de la casa**, selecciona **Wi-Fi** y usa la IP que muestra la OLED. También puedes definir una red inicial con `WIFI_SSID` y `WIFI_PASSWORD` en el sketch. En una página HTTPS, usa Chrome actualizado y concede el permiso de red local cuando lo solicite. Si tu navegador bloquea `ws://` desde HTTPS, abre la web en localhost. [Acceso a la red local en Chrome](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access)
- **Bluetooth LE**. Abre la web por HTTPS o localhost en un navegador con Web Bluetooth, como Chrome en un sistema compatible. Selecciona **Bluetooth LE**, pulsa **Conectar ESP32** y elige **UNIT Smart Home**. Si ya habías cargado una versión que pedía clave por Bluetooth, vuelve a cargar el sketch actualizado.

## Configurar la red Wi-Fi por Bluetooth

**Versión demostrativa.** Usa una red de pruebas. Bluetooth envía la contraseña Wi-Fi sin cifrar. Evita usar esta versión en producción.

1. Carga el [sketch actualizado del ESP32](SmartHome_ESP32/SmartHome_ESP32.ino). En **Control de la casa**, abre **Editar o recuperar Wi-Fi por Bluetooth**, pulsa **Conectar ESP32** y elige **UNIT Smart Home**. Puedes hacerlo aunque el ESP32 esté fuera de la red Wi-Fi. El panel rellena el nombre guardado y muestra la IP actual si está conectado.
2. Escribe el nombre y la contraseña de tu red de pruebas de **2,4 GHz** y pulsa **Guardar red Wi-Fi**. Para una red oculta, escribe su SSID exacto en el mismo campo. Al guardar la red, la OLED del RP2040 muestra la dirección **LAN** asignada durante 10 segundos. Si falla la conexión, el ESP32 recupera la configuración anterior.
3. Pulsa **Continuar por Wi-Fi** para cerrar Bluetooth y volver al panel con la IP rellenada. Conecta tu equipo a la misma red y pulsa **Conectar ESP32**.

La red guardada se usa al reiniciar y tiene prioridad sobre `WIFI_SSID`. Si todavía no hay una red configurada, el ESP32 espera la configuración por Bluetooth.

El ESP32 admite una sesión inalámbrica a la vez. El USB directo del RP2040 puede usarse al mismo tiempo. Las respuestas y suscripciones de sensores de USB y UART se mantienen independientes. Cualquier equipo en la red de pruebas puede solicitar una sesión de control por Wi-Fi. Un dispositivo cercano también puede solicitar una sesión por Bluetooth LE y cambiar la red Wi-Fi.

## Comprobación

En cada conexión, abre **Avanzado → Serie** y envía `{"cmd":"status.get"}`. Debe aparecer un evento `response` con `ok: true`. Comprueba después que llegan lecturas en **Monitor básico** y que un foco responde al encenderlo y apagarlo.

Si falla una conexión inalámbrica, abre el monitor serie del **ESP32** a **115200 baudios** y vuelve a conectar. Busca `BLE: enlace GATT abierto` o `Wi-Fi: WebSocket abierto`, seguido de `sesion de control abierta`. Si el panel indica que el RP2040 todavía no responde por UART, prueba `status.get` por USB directo al RP2040 para comprobar que ejecuta el sketch del ejemplo.
