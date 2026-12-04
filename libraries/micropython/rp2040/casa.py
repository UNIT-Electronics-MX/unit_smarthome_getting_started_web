# UNIT Smart Home: modulos de la casa para MicroPython en el RP2040.
# Las demos y main.py importan este archivo. Copialo a la placa como casa.py.
import time
import neopixel
from machine import ADC, I2C, PWM, SPI, Pin

from aht10 import AHT10 as _AHT10
from pca9685 import PCA9685 as _PCA9685
from rc522 import RC522 as _RC522
from ssd1306 import OLED as _OLED

# Posicion de cada LED en la cadena NeoPixel
INTERIOR, TRASERO, PUERTA = 0, 1, 2

PUERTA_ABIERTA = 0     # grados
PUERTA_CERRADA = 90

i2c = I2C(0, sda=Pin(4), scl=Pin(5), freq=400000)
luces = neopixel.NeoPixel(Pin(22), 3)

_flama = Pin(10, Pin.IN)
_lluvia = Pin(2, Pin.IN)
_toque = Pin(23, Pin.IN)
_luz = ADC(26)
encoder_clk = Pin(27, Pin.IN, Pin.PULL_UP)
encoder_dt = Pin(28, Pin.IN, Pin.PULL_UP)
encoder_sw = Pin(29, Pin.IN, Pin.PULL_UP)


def hay_flama():
    return _flama.value() == 1


def hay_lluvia():
    return _lluvia.value() == 0


def hay_toque():
    return _toque.value() == 1


def leer_luz():
    """Fotoresistor de 0 a 1023. Sube con la oscuridad."""
    return sum(_luz.read_u16() >> 6 for _ in range(8)) // 8


def responde(direccion):
    """True si hay un modulo en esa direccion del bus I2C."""
    try:
        i2c.writeto(direccion, b"\x00")
        return True
    except OSError:
        return False


class Buzzer:
    def __init__(self, pin=9):
        self.pin = Pin(pin, Pin.OUT, value=0)
        self.pwm = None

    def tono(self, hz):
        """Suena hasta la siguiente llamada. 0 lo apaga."""
        if hz:
            if self.pwm is None:
                self.pwm = PWM(self.pin)
            self.pwm.freq(hz)
            self.pwm.duty_u16(32768)
        elif self.pwm:
            self.pwm.deinit()
            self.pwm = None
            self.pin.init(Pin.OUT, value=0)

    def tocar(self, notas):
        """Toca una lista de (hz, milisegundos) y espera a que termine."""
        try:
            for hz, ms in notas:
                self.tono(hz)
                time.sleep_ms(ms)
        finally:
            self.tono(0)


def PCA9685(direccion=0x40):
    return _PCA9685(i2c, direccion)


def AHT10(direccion=0x38):
    return _AHT10(i2c, direccion)


def OLED(direccion=0x3C):
    return _OLED(i2c, direccion)


def RC522():
    spi = SPI(0, baudrate=4000000, sck=Pin(18), mosi=Pin(19), miso=Pin(16))
    cs = Pin(17, Pin.OUT, value=1)
    rst = Pin(11, Pin.OUT, value=0)
    return _RC522(spi, cs, rst)
