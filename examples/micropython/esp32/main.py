# UNIT Smart Home: control por Wi-Fi en MicroPython (ESP32).
# Enlaza "Control de la casa" con el RP2040. Escribe tu red de 2,4 GHz y copialo como main.py.
import binascii
import hashlib
import network
import select
import socket
import time
from machine import UART

WIFI_SSID = ""
WIFI_CLAVE = ""

GUID = b"258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


def aceptacion(clave):
    """Respuesta al saludo WebSocket del navegador."""
    return binascii.b2a_base64(hashlib.sha1(clave + GUID).digest()).strip()


def trama(datos, tipo=1):
    """Trama WebSocket del servidor."""
    largo = len(datos)
    if largo < 126:
        return bytes([0x80 | tipo, largo]) + datos
    return bytes([0x80 | tipo, 126, largo >> 8, largo & 255]) + datos


def separar(datos):
    """(tipo, contenido, resto) de la primera trama del navegador, o None si esta incompleta."""
    if len(datos) < 2:
        return None
    largo, inicio = datos[1] & 127, 2
    if largo >= 126:
        if largo == 127 or len(datos) < 4:
            if largo == 127:
                raise ValueError("trama demasiado larga")
            return None
        largo, inicio = datos[2] << 8 | datos[3], 4
    fin = inicio + 4 + largo
    if largo > 1024:
        raise ValueError("trama demasiado larga")
    if len(datos) < fin:
        return None
    mascara = datos[inicio:inicio + 4]
    contenido = bytes(b ^ mascara[i & 3] for i, b in enumerate(datos[inicio + 4:fin]))
    return datos[0] & 15, contenido, datos[fin:]


class Puente:
    def __init__(self):
        self.uart = UART(2, 115200, tx=17, rx=16, rxbuf=8192)
        self.servidor = socket.socket()
        self.servidor.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.servidor.bind(("0.0.0.0", 81))
        self.servidor.listen(1)
        self.consulta = select.poll()
        self.consulta.register(self.servidor, select.POLLIN)
        self.cliente = None
        self.activo = False
        self.datos = b""
        self.linea = b""

    def cerrar(self):
        if self.cliente:
            self.consulta.unregister(self.cliente)
            self.cliente.close()
            self.cliente = None
            self.uart.write('{"cmd":"sensors.stream","enabled":false}\n')
        self.activo = False
        self.datos = b""

    def aceptar(self):
        """La conexion mas reciente reemplaza a la anterior."""
        cliente, origen = self.servidor.accept()
        cliente.settimeout(2)
        try:
            clave = None
            while True:
                linea = cliente.readline()
                if not linea or linea == b"\r\n":
                    break
                if linea.lower().startswith(b"sec-websocket-key:"):
                    clave = linea.split(b":", 1)[1].strip()
            if not clave:
                cliente.close()
                return
            cliente.write(b"HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n"
                          b"Connection: Upgrade\r\nSec-WebSocket-Accept: " + aceptacion(clave) + b"\r\n\r\n")
        except OSError:
            cliente.close()
            return
        self.cerrar()
        self.cliente = cliente
        self.consulta.register(cliente, select.POLLIN)
        print("Wi-Fi: conectado", origen[0])

    def recibir(self):
        datos = self.cliente.recv(512)
        if not datos:
            return self.cerrar()
        self.datos += datos
        while True:
            partes = separar(self.datos)
            if not partes:
                return
            tipo, contenido, self.datos = partes
            if tipo == 8:
                return self.cerrar()
            if tipo == 9:
                self.cliente.write(trama(contenido, 10))
            elif tipo == 1 and contenido == b"\n":
                self.activo = True
                self.cliente.write(trama(b'{"event":"bridge","ok":true}\n'))
            elif tipo == 1 and self.activo and contenido.endswith(b"\n") and len(contenido) <= 255:
                self.uart.write(contenido)

    def responder(self):
        self.linea += self.uart.read() or b""
        while b"\n" in self.linea:
            linea, self.linea = self.linea.split(b"\n", 1)
            if self.activo:
                self.cliente.write(trama(linea + b"\n"))
        if len(self.linea) > 4096:
            self.linea = b""

    def paso(self):
        for canal, _ in self.consulta.poll(5):
            if canal is self.servidor:
                self.aceptar()
            elif canal is self.cliente:
                try:
                    self.recibir()
                except (OSError, ValueError):
                    self.cerrar()
        if self.uart.any():
            try:
                self.responder()
            except OSError:
                self.cerrar()


def principal():
    if not WIFI_SSID:
        print("Escribe WIFI_SSID y WIFI_CLAVE en main.py y vuelve a copiarlo.")
        return
    wlan = network.WLAN(network.STA_IF)
    wlan.active(True)
    wlan.connect(WIFI_SSID, WIFI_CLAVE)
    puente = Puente()
    anunciada = None
    while True:
        # MicroPython vuelve a conectar la red por su cuenta si se pierde.
        ip = wlan.ifconfig()[0] if wlan.isconnected() else None
        if ip != anunciada:
            anunciada = ip
            if ip:
                print("WebSocket: ws://%s:81/ws" % ip)
                time.sleep(2)  # Da tiempo a que arranque el RP2040.
                puente.uart.write('{"cmd":"oled.message","text":"LAN %s","seconds":10}\n' % ip)
        puente.paso()


if __name__ == "__main__":
    principal()
