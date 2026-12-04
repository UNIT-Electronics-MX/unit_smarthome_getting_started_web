import time


class PCA9685:
    """PWM a 50 Hz para el servo y el puente H del kit."""

    def __init__(self, i2c, direccion=0x40):
        self.i2c = i2c
        self.direccion = direccion
        for registro, valor in ((0x00, 0x10), (0xFE, 121), (0x01, 0x04), (0x00, 0x20)):
            self.i2c.writeto_mem(direccion, registro, bytes([valor]))
        time.sleep_ms(5)
        self.i2c.writeto_mem(direccion, 0x00, b"\xa0")

    def pwm(self, canal, valor):
        if not 0 <= canal < 16:
            raise ValueError("canal PWM fuera de rango")
        valor = max(0, min(4095, valor))
        self.i2c.writeto_mem(self.direccion, 0x06 + 4 * canal, bytes([0, 0, valor & 0xFF, valor >> 8]))

    def servo(self, grados):
        pulso = 1000 + max(0, min(180, grados)) * 1000 // 180
        self.pwm(0, pulso * 4096 // 20000)

    def ventilador(self, valor):
        """Velocidad de 0 a 4095."""
        self.pwm(1, valor)
        self.pwm(2, 0)
