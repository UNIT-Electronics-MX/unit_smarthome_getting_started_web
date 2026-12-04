# UNIT Smart Home en MicroPython

Cárgalos desde la sección **MicroPython** del sitio o con `mpremote`:

```bash
mpremote connect /dev/ttyACM0 cp ../../libraries/micropython/rp2040/*.py rp2040/main.py : + reset
```

| Carpeta | Contenido |
| --- | --- |
| `rp2040/main.py` | Casa completa. Arranca sola y usa los comandos JSON de «Control de la casa» y de las pruebas de armado. |
| `rp2040/*.py` | Una demo corta por módulo. |
| `esp32/main.py` | Control por Wi-Fi. Escribe tu red en `WIFI_SSID` y `WIFI_CLAVE`. |

Las [bibliotecas del RP2040](../../libraries/micropython/rp2040/) se instalan con **Instalar bibliotecas** en el taller. Al ejecutar o guardar una demo, el taller también copia las dependencias necesarias.

## Alcance de los programas

- La OLED muestra el estado, sin menú. El encoder solo abre y cierra la puerta al pulsarlo.
- Las tarjetas se registran desde **Control de la casa → Accesos**.
- No incluye el modo de vigilancia, la calibración del fotoresistor ni la conexión por Bluetooth LE.
