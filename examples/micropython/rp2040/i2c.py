# Busca los modulos conectados al Hub I2C.
import casa

NOMBRES = {0x38: "AHT10 (clima)", 0x3C: "OLED", 0x40: "PCA9685 (servo y ventilador)", 0x70: "PCA9685 (todos)"}

encontrados = casa.i2c.scan()
for direccion in encontrados:
    print("0x%02X" % direccion, NOMBRES.get(direccion, "desconocido"))
if not encontrados:
    print("Sin respuesta. Revisa el cable Qwiic y el Hub.")
