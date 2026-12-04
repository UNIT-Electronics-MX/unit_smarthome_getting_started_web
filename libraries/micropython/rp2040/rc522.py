import time


class RC522:
    """Lector RFID por SPI."""

    def __init__(self, spi, cs, rst):
        self.spi = spi
        self.cs = cs
        self.cs.value(1)
        rst.value(0)
        time.sleep_ms(2)
        rst.value(1)
        time.sleep_ms(50)
        # Temporizador de 5 ms: sin tarjeta, leer_uid() regresa rapido.
        for registro, valor in ((0x12, 0), (0x13, 0), (0x24, 0x26), (0x2A, 0x80), (0x2B, 0xA9),
                                (0x2C, 0), (0x2D, 200), (0x15, 0x40), (0x11, 0x3D)):
            self._escribir(registro, valor)
        self._escribir(0x14, self._leer(0x14) | 0x03)
        self.presente = self._leer(0x37) not in (0x00, 0xFF)

    def _escribir(self, registro, valor):
        self.cs.value(0)
        try:
            self.spi.write(bytes([registro << 1, valor]))
        finally:
            self.cs.value(1)

    def _leer(self, registro):
        self.cs.value(0)
        try:
            self.spi.write(bytes([registro << 1 | 0x80]))
            return self.spi.read(1)[0]
        finally:
            self.cs.value(1)

    def _enviar(self, datos, bits=0):
        self._escribir(0x01, 0x00)
        self._escribir(0x04, 0x7F)
        self._escribir(0x0A, 0x80)
        for dato in datos:
            self._escribir(0x09, dato)
        self._escribir(0x0D, bits)
        self._escribir(0x01, 0x0C)
        self._escribir(0x0D, bits | 0x80)
        inicio = time.ticks_ms()
        while True:
            irq = self._leer(0x04)
            if irq & 0x30:
                break
            if irq & 0x01 or time.ticks_diff(time.ticks_ms(), inicio) > 20:
                return None
        if self._leer(0x06) & 0x1B:
            return None
        return bytes(self._leer(0x09) for _ in range(self._leer(0x0A)))

    @staticmethod
    def _crc(datos):
        crc = 0x6363
        for dato in datos:
            dato ^= crc & 0xFF
            dato = (dato ^ dato << 4) & 0xFF
            crc = (crc >> 8) ^ (dato << 8) ^ (dato << 3) ^ (dato >> 4)
        return datos + bytes([crc & 0xFF, crc >> 8 & 0xFF])

    def leer_uid(self):
        """UID en hexadecimal, o None. Cada tarjeta se lee una vez hasta que la retiras."""
        if not self.presente or not self._enviar(b"\x26", 7):
            return None
        uid = b""
        for nivel in (0x93, 0x95, 0x97):
            parte = self._enviar(bytes([nivel, 0x20]))
            if not parte or len(parte) != 5 or parte[0] ^ parte[1] ^ parte[2] ^ parte[3] != parte[4]:
                return None
            sak = self._enviar(self._crc(bytes([nivel, 0x70]) + parte))
            if not sak:
                return None
            if not sak[0] & 0x04:
                uid += parte[:4]
                break
            uid += parte[1:4]
        self._enviar(self._crc(b"\x50\x00"))
        return "".join("%02X" % b for b in uid)
