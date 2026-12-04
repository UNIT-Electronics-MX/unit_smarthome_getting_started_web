# Muestra temperatura y humedad en la OLED y en la consola. Pulsa Detener para salir.
import time
import casa

oled = casa.OLED()
aht = casa.AHT10()

while True:
    aht.pedir()
    time.sleep_ms(100)
    lectura = aht.leer()
    if lectura:
        temperatura, humedad = "%.1f C" % lectura[0], "%.0f %%" % lectura[1]
        print(temperatura, humedad)
        oled.lineas("UNIT Smart Home", "", temperatura, humedad)
    time.sleep(2)
