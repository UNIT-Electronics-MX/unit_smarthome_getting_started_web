import time


class AHT10:
    """Temperatura y humedad. Pide una medicion y leela 100 ms despues."""

    def __init__(self, i2c, direccion=0x38):
        self.i2c = i2c
        self.direccion = direccion
        self.i2c.writeto(direccion, b"\xe1\x08\x00")
        time.sleep_ms(20)

    def pedir(self):
        self.i2c.writeto(self.direccion, b"\xac\x33\x00")

    def leer(self):
        """(temperatura, humedad), o None si la medicion no esta lista."""
        d = self.i2c.readfrom(self.direccion, 6)
        if d[0] & 0x88 != 0x08:
            return None
        humedad = (d[1] << 12 | d[2] << 4 | d[3] >> 4) * 100 / 1048576
        temperatura = ((d[3] & 15) << 16 | d[4] << 8 | d[5]) * 200 / 1048576 - 50
        return temperatura, humedad
