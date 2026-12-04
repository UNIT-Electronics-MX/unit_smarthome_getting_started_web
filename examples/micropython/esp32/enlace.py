# Pregunta al RP2040 por el estado de la casa a traves de la UART interna.
# El RP2040 debe tener main.py y estar encendido.
import time
from machine import UART

uart = UART(2, 115200, tx=17, rx=16, rxbuf=4096)
uart.write('{"cmd":"status.get"}\n')
time.sleep_ms(500)
respuesta = uart.read()
print(respuesta.decode() if respuesta else "El RP2040 no respondio")
