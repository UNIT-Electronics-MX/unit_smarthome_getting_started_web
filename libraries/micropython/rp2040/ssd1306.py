import framebuf


class OLED(framebuf.FrameBuffer):
    """SSD1306 de 128x64. Dibuja con text(), rect()... y termina con show()."""

    def __init__(self, i2c, direccion=0x3C):
        self.i2c = i2c
        self.direccion = direccion
        self.datos = bytearray(1025)
        self.datos[0] = 0x40
        super().__init__(memoryview(self.datos)[1:], 128, 64, framebuf.MONO_VLSB)
        self._orden(b"\xae\x20\x00\x40\xa1\xa8\x3f\xc8\xd3\x00\xda\x12\xd5\x80"
                    b"\xd9\xf1\xdb\x30\x81\xff\xa4\xa6\x8d\x14\xaf")
        self.fill(0)
        self.show()

    def _orden(self, ordenes):
        self.i2c.writeto(self.direccion, b"\x00" + ordenes)

    def show(self):
        self._orden(b"\x21\x00\x7f\x22\x00\x07")
        self.i2c.writeto(self.direccion, self.datos)

    def lineas(self, *textos):
        """Borra la pantalla y escribe hasta cinco lineas de 16 letras."""
        self.fill(0)
        for i, texto in enumerate(textos):
            self.text(texto, 0, 2 + i * 13)
        self.show()
