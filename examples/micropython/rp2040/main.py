# UNIT Smart Home: casa completa en MicroPython (RP2040).
# Arranca sola al encender la placa. Necesita casa.py.
# Recibe comandos JSON por USB y por la UART que enlaza con el ESP32.
import json
import micropython
import select
import sys
import time
from machine import UART, Pin, reset

import casa

AJUSTES = "ajustes.json"
BLANCO, CALIDO, APAGADO = (255, 255, 255), (255, 140, 40), (0, 0, 0)
ZONAS = {"inside": casa.INTERIOR, "door": casa.PUERTA, "back": casa.TRASERO}
MODOS = {
    "inside": ("off", "white", "warm", "rainbow", "rgb"),
    "back": ("off", "white", "warm", "rainbow", "auto", "rgb"),
    "door": ("indicator", "on", "off", "auto", "rgb"),
}
TIMBRES = {
    "classic": ((1319, 350), (0, 60), (1047, 650)),
    "short": ((1568, 120), (0, 50), (1319, 180)),
    "soft": ((784, 250), (0, 60), (659, 350)),
}
PERMITIDO = ((1319, 90), (0, 30), (1760, 160))
DENEGADO = ((330, 150), (0, 70), (330, 150), (0, 70), (196, 450))
AVISO_LLUVIA = ((1319, 70), (0, 50), (988, 70), (0, 50), (784, 160))
SIRENA = ((1800, 250), (900, 250))
COMANDOS = (
    "status.get", "sensors.get", "sensors.stream", "ldr.get", "ldr.defaults", "door.set", "fan.set",
    "lights.set", "lights.rgb", "oled.test", "oled.message", "led.test", "diagnostic.stop",
    "sound.set", "sound.play", "cards.list", "cards.add", "cards.update", "cards.delete",
    "access.log", "access.set", "serial.help", "system.reboot",
)

ms = time.ticks_ms


def desde(marca):
    return time.ticks_diff(ms(), marca)


def entero(valor, minimo, maximo):
    return type(valor) is int and minimo <= valor <= maximo


def texto_json(valor):
    return json.dumps(valor, separators=(",", ":"))


def abrir(clase):
    """Inicia un modulo I2C. Regresa None si no esta conectado."""
    try:
        return clase()
    except OSError:
        return None


class Error(Exception):
    pass


class Filtro:
    """Confirma un sensor digital solo si se mantiene estable."""

    def __init__(self, leer, confirma, libera):
        self.leer, self.confirma, self.libera = leer, confirma, libera
        self.crudo = self.estado = False
        self.marca = ms()

    def cambio(self):
        crudo = self.leer()
        if crudo != self.crudo:
            self.crudo, self.marca = crudo, ms()
        elif crudo != self.estado and desde(self.marca) >= (self.confirma if crudo else self.libera):
            self.estado = crudo
            return True
        return False


class Sesion:
    """Un canal de comandos: USB o UART."""

    def __init__(self, entrada, escribir):
        self.escribir = escribir
        self.entrada = entrada
        self.linea = bytearray()
        self.continuo = False
        self.marca = 0


class Casa:
    def __init__(self):
        self.ajustes = {
            "inside": "off", "door": "auto", "back": "auto",
            "rgb": {"inside": "#FFAA55", "door": "#FFAA55", "back": "#FFAA55"},
            "ventilador": 50, "apertura": 3, "sonido": True, "timbre": "classic",
            "tarjetas": [], "armado": False,
        }
        try:
            with open(AJUSTES) as archivo:
                self.ajustes.update(json.load(archivo))
        except (OSError, ValueError):
            pass

        self.buzzer = casa.Buzzer()
        self.oled = abrir(casa.OLED)
        self.pca = abrir(casa.PCA9685)
        self.aht = abrir(casa.AHT10)
        self.rfid = casa.RC522()

        self.uart = UART(0, 115200, tx=Pin(0), rx=Pin(1), rxbuf=1024, txbuf=4096)
        consulta = select.poll()
        consulta.register(sys.stdin, select.POLLIN)
        self.usb = Sesion(lambda: sys.stdin.buffer.read(1) if consulta.poll(0) else None,
                          sys.stdout.write)
        self.enlace = Sesion(lambda: self.uart.read(self.uart.any()) if self.uart.any() else None,
                             self.uart.write)
        self.sesiones = (self.usb, self.enlace)

        self.flama = Filtro(casa.hay_flama, 300, 3000)
        self.lluvia = Filtro(casa.hay_lluvia, 2000, 10000)
        self.toque = Filtro(casa.hay_toque, 50, 50)
        self.boton = Filtro(lambda: casa.encoder_sw.value() == 0, 30, 30)

        self.puerta = False
        self.cierre = False
        self.abierta = 0
        self.alarma = False
        self.vent = self.vent_meta = 0
        self.vent_manual = False
        self.vent_marca = 0
        self.notas, self.nota, self.repetir, self.nota_fin = (), 0, False, 0
        self.luz, self.oscuro, self.luz_marca, self.sonda = casa.leer_luz(), False, 0, 0
        self.pausa = None
        self.pintado = None
        self.clima, self.clima_fase, self.clima_marca = None, 0, 0
        self.uid, self.rfid_marca = "", 0
        self.accesos = []
        self.timbre_marca = time.ticks_add(ms(), -3000)
        self.bienvenida = self.prueba_led = self.mensaje = None
        self.pantalla_marca = 0
        self.angulo = None
        self.reinicio = None

        self.giro, self._enc = 0, 0
        for pin in (casa.encoder_clk, casa.encoder_dt):
            pin.irq(self._girar, Pin.IRQ_RISING | Pin.IRQ_FALLING)

        if self.pca:
            self.intentar(lambda: self.pca.ventilador(0))
            if not self.ajustes["armado"]:
                self.intentar(lambda: self.pca.servo(casa.PUERTA_CERRADA))
        self.mostrar("UNIT Smart Home", "", "MicroPython")

    # ---------- Utilidades ----------
    def _girar(self, pin):
        self._enc = (self._enc << 2 | casa.encoder_clk.value() << 1 | casa.encoder_dt.value()) & 15
        self.giro += (0, -1, 1, 0, 1, 0, 0, -1, -1, 0, 0, 1, 0, 1, -1, 0)[self._enc]

    def intentar(self, accion):
        """Ejecuta una orden I2C. Regresa False si el modulo no responde."""
        try:
            accion()
            return True
        except OSError:
            return False

    def guardar(self):
        with open(AJUSTES, "w") as archivo:
            json.dump(self.ajustes, archivo)

    def emitir(self, texto):
        for sesion in self.sesiones:
            sesion.escribir(texto + "\n")

    def log(self, texto):
        self.emitir('{"event":"log","message":%s}' % texto_json(texto))

    def mostrar(self, *lineas):
        if self.oled:
            self.intentar(lambda: self.oled.lineas(*lineas))

    def tocar(self, notas, repetir=False, siempre=False):
        if self.ajustes["sonido"] or siempre:
            self.notas, self.nota, self.repetir, self.nota_fin = notas, 0, repetir, ms()

    def callar(self):
        self.notas = ()
        self.buzzer.tono(0)

    # ---------- Puerta, ventilador y alarma ----------
    def mover_puerta(self, abrir_puerta, cierre=True):
        angulo = casa.PUERTA_ABIERTA if abrir_puerta else casa.PUERTA_CERRADA
        if not self.pca or not self.intentar(lambda: self.pca.servo(angulo)):
            return False
        self.puerta, self.cierre, self.abierta = abrir_puerta, abrir_puerta and cierre, ms()
        self.log("Puerta abierta" if abrir_puerta else "Puerta cerrada")
        return True

    def poner_ventilador(self, encendido):
        self.vent_meta = self.ajustes["ventilador"] * 4095 // 100 if encendido else 0

    def atender_ventilador(self):
        if self.vent == self.vent_meta or desde(self.vent_marca) < 20:
            return
        self.vent_marca = ms()
        if self.vent_meta > self.vent:
            self.vent = min(max(self.vent + 32, 700), self.vent_meta)
        else:
            self.vent = max(self.vent - 68, self.vent_meta)
            if self.vent_meta == 0 and self.vent < 700:
                self.vent = 0
        if self.pca:
            self.intentar(lambda: self.pca.ventilador(self.vent))

    def atender_flama(self):
        if not self.flama.cambio():
            return
        self.alarma = self.flama.estado
        if self.alarma:
            self.mover_puerta(True, False)
            self.poner_ventilador(True)
            self.tocar(SIRENA, True, True)
            self.log("!!! ALARMA: FUEGO DETECTADO !!!")
        else:
            self.poner_ventilador(self.vent_manual)
            self.callar()
            self.log("Alarma terminada: sin fuego")

    # ---------- Accesos ----------
    def buscar(self, uid):
        for tarjeta in self.ajustes["tarjetas"]:
            if tarjeta["uid"] == uid:
                return tarjeta
        return None

    def atender_rfid(self):
        if desde(self.rfid_marca) < 150:
            return
        self.rfid_marca = ms()
        uid = self.rfid.leer_uid()
        if not uid:
            return
        self.uid = uid
        if self.ajustes["armado"]:
            return
        tarjeta = self.buscar(uid)
        permitido = bool(tarjeta and tarjeta["enabled"])
        self.accesos.insert(0, {"uptime_ms": ms(), "uid": uid,
                                "name": tarjeta["name"] if tarjeta else "", "granted": permitido})
        del self.accesos[12:]
        if permitido and not self.alarma:
            self.mover_puerta(True)
            self.bienvenida = ms()
        if not self.alarma:
            self.tocar(PERMITIDO if permitido else DENEGADO)
        self.log("ACCESO %s %s" % ("PERMITIDO" if permitido else "DENEGADO", uid))
        self.mensaje = ("ACCESO", "PERMITIDO" if permitido else "DENEGADO", uid), ms(), 2500

    # ---------- Luces ----------
    def color(self, zona):
        modo = self.ajustes[zona]
        if zona == "inside" and modo == "off" and self.bienvenida is not None:
            modo = "warm"
        if modo == "rgb":
            valor = int(self.ajustes["rgb"][zona][1:], 16)
            return valor >> 16, valor >> 8 & 255, valor & 255
        if modo == "auto":
            return CALIDO if self.oscuro else APAGADO
        if modo == "indicator":
            return (0, 255, 0) if self.puerta else (0, 60, 255)
        if modo == "rainbow":
            fase = ms() // 8 % 768
            tramo, x = fase >> 8, fase & 255
            return ((255 - x, x, 0), (0, 255 - x, x), (x, 0, 255 - x))[tramo]
        return {"white": BLANCO, "on": BLANCO, "warm": CALIDO}.get(modo, APAGADO)

    def pintar(self, colores):
        """Colores en el orden de la cadena. Brillo al 25 %."""
        if colores != self.pintado:
            self.pintado = colores
            for i, color in enumerate(colores):
                casa.luces[i] = tuple(c >> 2 for c in color)
            casa.luces.write()

    def atender_luces(self):
        if self.bienvenida is not None and desde(self.bienvenida) > 20000:
            self.bienvenida = None
        if self.pausa is not None and desde(self.pausa) > 3000:
            self.pausa = None
        colores = [APAGADO] * 3
        if self.prueba_led:
            led, inicio, duracion = self.prueba_led
            if desde(inicio) < duracion:
                colores[led] = ((255, 0, 0), (0, 255, 0), (0, 0, 255))[desde(inicio) // 500 % 3]
            else:
                self.prueba_led = None
        elif self.alarma:
            colores = [(255, 0, 0) if ms() // 300 % 2 else APAGADO] * 3
        elif not self.ajustes["armado"] and self.pausa is None:
            for zona, led in ZONAS.items():
                colores[led] = self.color(zona)
        self.pintar(tuple(colores))

    def atender_luz(self):
        if desde(self.luz_marca) < 200 or self.prueba_led:
            return
        self.luz_marca = ms()
        luz = casa.leer_luz()
        oscuro = luz > 450 if self.oscuro else luz >= 600
        if self.oscuro and not oscuro and any(any(color) for color in self.pintado or ()):
            # Los focos iluminan el sensor: mide apagado antes de aceptar el cambio.
            if desde(self.sonda) < 2000:
                return
            anterior, self.sonda = self.pintado, ms()
            self.pintar((APAGADO,) * 3)
            time.sleep_ms(40)
            luz = casa.leer_luz()
            oscuro = luz > 450
            self.pintar(anterior)
        if oscuro != self.oscuro:
            self.pausa = None
        self.luz, self.oscuro = luz, oscuro

    # ---------- Clima, sonido y pantalla ----------
    def atender_clima(self):
        if not self.aht or desde(self.clima_marca) < (2500, 100)[self.clima_fase]:
            return
        self.clima_marca = ms()
        try:
            if self.clima_fase:
                self.clima = self.aht.leer()
            else:
                self.aht.pedir()
            self.clima_fase ^= 1
        except OSError:
            self.clima, self.clima_fase = None, 0

    def atender_sonido(self):
        if not self.notas or time.ticks_diff(ms(), self.nota_fin) < 0:
            return
        if self.nota == len(self.notas):
            if not self.repetir:
                self.callar()
                return
            self.nota = 0
        hz, duracion = self.notas[self.nota]
        self.nota += 1
        self.nota_fin = time.ticks_add(ms(), duracion)
        self.buzzer.tono(hz)

    def atender_pantalla(self):
        if not self.oled or desde(self.pantalla_marca) < 1000:
            return
        if self.mensaje:
            lineas, inicio, duracion = self.mensaje
            if desde(inicio) < duracion:
                self.pantalla_marca = ms()
                self.mostrar(*lineas)
                return
            self.mensaje = None
        self.pantalla_marca = ms()
        if self.ajustes["armado"]:
            self.mostrar("UNIT Smart Home", "", "Modo de armado")
        elif self.alarma:
            self.mostrar("!!! FUEGO !!!", "", "Sal de la casa")
        else:
            clima = "%.1f C  %d %%" % (self.clima[0], round(self.clima[1])) if self.clima else "Sin clima"
            self.mostrar("UNIT Smart Home", clima,
                         "Puerta " + ("abierta" if self.puerta else "cerrada"),
                         "Vent. %d %%" % (self.vent * 100 // 4095),
                         "Lluvia" if self.lluvia.estado else "")

    # ---------- Datos del protocolo ----------
    def datos_ventilador(self):
        return {"fan_pct": (self.vent * 100 + 2047) // 4095,
                "fan_target_pct": (self.vent_meta * 100 + 2047) // 4095,
                "fan_speed_setting_pct": self.ajustes["ventilador"]}

    def datos_clima(self):
        return {"temperature_c": round(self.clima[0], 1) if self.clima else None,
                "humidity_pct": round(self.clima[1], 1) if self.clima else None}

    def datos_sensores(self):
        pintado = self.pintado or (APAGADO,) * 3
        focos = sum(1 << i for i, zona in enumerate(("inside", "door", "back")) if any(pintado[ZONAS[zona]]))
        datos = {"ldr": self.luz, "dark": self.oscuro, "flame": self.flama.estado,
                 "rain": self.lluvia.estado, "touch": self.toque.estado,
                 "door_open": self.puerta, "lamps": focos}
        datos.update(self.datos_clima())
        datos.update(self.datos_ventilador())
        return datos

    def datos_estado(self):
        a = self.ajustes
        datos = {"firmware": "SmartHome_MicroPython", "protocol": 2, "uptime_ms": ms(),
                 "door_open": self.puerta, "open_seconds": a["apertura"], "security": "off",
                 "fire_alarm": self.alarma, "rain": self.lluvia.estado, "door_auto_close": self.cierre,
                 "card_count": len(a["tarjetas"]), "sound_enabled": a["sonido"], "doorbell": a["timbre"],
                 "sensors": self.datos_sensores(),
                 "lights": {"inside": a["inside"], "door": a["door"], "back": a["back"], "rgb": a["rgb"],
                            "brightness_pct": 25, "override": "none" if self.pausa is None else "off"}}
        datos.update(self.datos_ventilador())
        return datos

    def datos_luz(self):
        return {"raw": self.luz, "dark": self.oscuro, "calibrated": False, "day": 450, "night": 600}

    def datos_armado(self):
        datos = {"pca": casa.responde(0x40), "pca_address": "0x40", "oled": self.oled is not None,
                 "rfid": self.rfid.presente, "uid": self.uid, "encoder": self.giro,
                 "pressed": casa.encoder_sw.value() == 0, "touch": casa.hay_toque(),
                 "rain": casa.hay_lluvia(), "flame": casa.hay_flama(), "ldr": casa.leer_luz(),
                 "servo_angle": self.angulo}
        datos.update(self.datos_clima())
        return datos

    # ---------- Comandos ----------
    def ajustar_luces(self, p):
        zona, modo = p.get("target"), p.get("mode")
        if zona == "all" and modo == "off":
            self.ajustes.update({"inside": "off", "door": "auto", "back": "auto"})
            self.pausa, self.bienvenida = ms(), None
            return
        if zona == "exterior" and modo in ("on", "off", "auto"):
            self.ajustes["door"] = modo
            self.ajustes["back"] = "white" if modo == "on" else modo
        elif zona in MODOS and modo in MODOS[zona]:
            self.ajustes[zona] = modo
            if zona == "inside":
                self.bienvenida = None
        else:
            raise Error("invalid_target_or_mode")
        self.pausa = None
        self.guardar()

    def ajustar_rgb(self, p):
        zonas = {"all": ("inside", "door", "back"), "exterior": ("door", "back"),
                 "inside": ("inside",), "door": ("door",), "back": ("back",)}.get(p.get("target"))
        if not zonas:
            raise Error("invalid_target")
        rgb = [p.get(canal) for canal in "rgb"]
        if not all(entero(valor, 0, 255) for valor in rgb):
            raise Error("invalid_rgb")
        for zona in zonas:
            self.ajustes[zona] = "rgb"
            self.ajustes["rgb"][zona] = "#%02X%02X%02X" % tuple(rgb)
        self.pausa = None
        self.guardar()

    def ajustar_puerta(self, p):
        estado = p.get("state")
        if estado not in ("open", "closed"):
            raise Error("invalid_door_state")
        if self.alarma:
            raise Error("alarm_active")
        if not self.pca:
            raise Error("pca9685_init_failed")
        if not self.mover_puerta(estado == "open", p.get("auto_close", True)):
            raise Error("pca9685_no_response")

    def ajustar_ventilador(self, p):
        encendido, velocidad = p.get("enabled"), p.get("speed_pct")
        if encendido is None and velocidad is None:
            raise Error("missing_fan_setting")
        if velocidad is not None and not entero(velocidad, 20, 100):
            raise Error("invalid_fan_speed")
        if self.alarma:
            raise Error("alarm_active")
        if not self.pca or not casa.responde(0x40):
            raise Error("pca9685_no_response")
        if velocidad is not None:
            self.ajustes["ventilador"] = velocidad
            self.guardar()
        if encendido is not None:
            self.vent_manual = bool(encendido)
        self.poner_ventilador(self.vent_manual)
        return self.datos_ventilador()

    def ajustar_sonido(self, p):
        timbre = p.get("doorbell", self.ajustes["timbre"])
        if timbre not in TIMBRES:
            raise Error("invalid_doorbell")
        self.ajustes["timbre"] = timbre
        self.ajustes["sonido"] = bool(p.get("enabled", self.ajustes["sonido"]))
        self.guardar()

    def cambiar_tarjeta(self, cmd, p):
        def uid_valido(uid):
            if not isinstance(uid, str) or len(uid) not in (8, 14, 20):
                return False
            return all(c in "0123456789ABCDEF" for c in uid.upper())

        if not uid_valido(p.get("uid")):
            raise Error("invalid_uid")
        uid, nombre = p["uid"].upper(), p.get("name")
        tarjeta, tarjetas = self.buscar(uid), self.ajustes["tarjetas"]
        if nombre is not None and not (isinstance(nombre, str) and 1 <= len(nombre) <= 8):
            raise Error("invalid_name")
        if cmd == "cards.add":
            if tarjeta:
                raise Error("uid_already_registered")
            if len(tarjetas) >= 8:
                raise Error("card_limit")
            tarjetas.append({"uid": uid, "name": nombre or "TARJ %d" % (len(tarjetas) + 1),
                             "enabled": bool(p.get("enabled", True))})
        elif not tarjeta:
            raise Error("card_not_found")
        elif cmd == "cards.delete":
            tarjetas.remove(tarjeta)
        else:
            nuevo = p.get("new_uid")
            if nuevo is not None:
                if not uid_valido(nuevo):
                    raise Error("invalid_new_uid")
                if self.buscar(nuevo.upper()) not in (None, tarjeta):
                    raise Error("uid_already_registered")
                tarjeta["uid"] = nuevo.upper()
            if nombre is not None:
                tarjeta["name"] = nombre
            if "enabled" in p:
                tarjeta["enabled"] = bool(p["enabled"])
        self.guardar()

    def probar_led(self, p):
        if p.get("target") not in ZONAS:
            raise Error("invalid_target")
        self.prueba_led = ZONAS[p["target"]], ms(), self.segundos(p)

    def probar_oled(self, p, texto):
        if not self.oled or not casa.responde(0x3C):
            raise Error("oled_no_response")
        if not isinstance(texto, str) or not 1 <= len(texto) <= 60:
            raise Error("invalid_oled_text")
        self.mensaje = [texto[i:i + 16] for i in range(0, len(texto), 16)], ms(), self.segundos(p)
        self.pantalla_marca = time.ticks_add(ms(), -1000)

    def segundos(self, p):
        if not entero(p.get("seconds"), 1, 30):
            raise Error("invalid_seconds")
        if self.alarma:
            raise Error("alarm_active")
        return p["seconds"] * 1000

    def probar_tono(self, p):
        if not entero(p.get("hz"), 100, 5000) or not entero(p.get("ms"), 20, 2000):
            raise Error("invalid_tone")
        if self.alarma:
            raise Error("alarm_active")
        self.tocar(((p["hz"], p["ms"]),), siempre=True)

    def ejecutar(self, sesion, cmd, p):
        """Ejecuta un comando y regresa sus datos. Error() lleva el codigo de fallo."""
        a = self.ajustes
        if cmd is None:
            raise Error("missing_cmd")
        if sesion is self.usb:
            if cmd == "assembly.mode":
                return {"active": a["armado"]}
            if cmd == "assembly.start":
                if not a["armado"]:
                    a["armado"] = True
                    self.guardar()
                    self.alarma = self.vent_manual = False
                    self.vent = self.vent_meta = 0
                    if self.pca:
                        self.intentar(lambda: self.pca.ventilador(0))
                    self.callar()
                return None
            if cmd == "assembly.finish":
                activo = a["armado"]
                if activo:
                    a["armado"] = False
                    self.guardar()
                    self.reinicio = ms()
                return {"rebooting": activo}
        if cmd == "system.reboot":
            self.reinicio = ms()
            return None
        if cmd == "oled.test":
            return self.probar_oled(p, "Prueba de OLED  UNIT Smart Home")
        if cmd == "oled.message":
            return self.probar_oled(p, p.get("text"))
        if cmd == "led.test":
            return self.probar_led(p)
        if cmd == "sound.play":
            return self.probar_tono(p)
        if a["armado"]:
            if cmd == "assembly.get":
                return self.datos_armado()
            if cmd != "assembly.servo":
                raise Error("assembly_mode")
            angulo = casa.PUERTA_ABIERTA if p.get("position") == "open" else casa.PUERTA_CERRADA
            if not self.pca or not self.intentar(lambda: self.pca.servo(angulo)):
                raise Error("pca9685_no_response")
            self.angulo = angulo
            return None
        if cmd == "serial.help":
            return {"baud": 115200, "format": "JSON por linea (LF)", "commands": COMANDOS}
        if cmd == "status.get":
            return self.datos_estado()
        if cmd == "sensors.get":
            return self.datos_sensores()
        if cmd == "sensors.stream":
            if type(p.get("enabled")) is not bool:
                raise Error("invalid_enabled")
            sesion.continuo, sesion.marca = p["enabled"], time.ticks_add(ms(), -1000)
            return None
        if cmd == "ldr.get":
            return self.datos_luz()
        if cmd == "ldr.defaults":
            a["door"] = a["back"] = "auto"
            self.guardar()
            return self.datos_luz()
        if cmd == "diagnostic.stop":
            self.prueba_led = self.mensaje = None
            return None
        if cmd == "cards.list":
            return a["tarjetas"]
        if cmd == "access.log":
            return self.accesos
        if cmd == "access.set":
            if not entero(p.get("open_seconds"), 1, 15):
                raise Error("invalid_open_seconds")
            a["apertura"] = p["open_seconds"]
            self.guardar()
            return None
        if cmd in ("cards.add", "cards.update", "cards.delete"):
            return self.cambiar_tarjeta(cmd, p)
        accion = {"lights.set": self.ajustar_luces, "lights.rgb": self.ajustar_rgb,
                  "door.set": self.ajustar_puerta, "fan.set": self.ajustar_ventilador,
                  "sound.set": self.ajustar_sonido}.get(cmd)
        if not accion:
            raise Error("unknown_cmd")
        return accion(p)

    def responder(self, sesion, linea):
        # El ESP32 compara el inicio de la respuesta: conserva el orden de los campos.
        try:
            p = json.loads(linea)
            if not isinstance(p, dict):
                raise ValueError
        except ValueError:
            sesion.escribir('{"event":"response","ok":false,"error":"invalid_json"}\n')
            return
        cmd, datos, error = p.get("cmd"), None, None
        try:
            datos = self.ejecutar(sesion, cmd, p)
        except Error as e:
            error = e.args[0]
        except (TypeError, AttributeError):
            error = "invalid_value"
        texto = '{"event":"response","ok":' + ("false" if error else "true")
        for clave, valor in (("id", p.get("id")), ("cmd", cmd), ("error", error), ("data", datos)):
            if valor is not None:
                texto += ',"%s":%s' % (clave, texto_json(valor))
        sesion.escribir(texto + "}\n")

    def atender_sesion(self, sesion):
        for _ in range(64):
            datos = sesion.entrada()
            if not datos:
                break
            for byte in datos:
                if byte == 10:
                    linea, sesion.linea = sesion.linea, bytearray()
                    if 0 < len(linea) <= 255 and linea.strip():
                        self.responder(sesion, bytes(linea))
                elif len(sesion.linea) <= 255:
                    sesion.linea.append(byte)
        if sesion.continuo and desde(sesion.marca) >= 1000:
            sesion.marca = ms()
            sesion.escribir('{"event":"sensors","data":%s}\n' % texto_json(self.datos_sensores()))

    # ---------- Ciclo principal ----------
    def paso(self):
        for sesion in self.sesiones:
            self.atender_sesion(sesion)
        if self.reinicio is not None and desde(self.reinicio) > 500:
            reset()
        self.atender_rfid()
        self.atender_clima()
        self.atender_sonido()
        self.atender_luces()
        self.atender_pantalla()
        if self.ajustes["armado"]:
            return
        self.atender_flama()
        self.atender_luz()
        self.atender_ventilador()
        if self.toque.cambio():
            for sesion in self.sesiones:
                sesion.marca = time.ticks_add(ms(), -1000)
            if self.toque.estado and not self.alarma and desde(self.timbre_marca) >= 3000:
                self.timbre_marca = ms()
                self.tocar(TIMBRES[self.ajustes["timbre"]])
        if self.lluvia.cambio() and self.lluvia.estado and not self.alarma:
            self.tocar(AVISO_LLUVIA)
        # Pulsar el encoder abre o cierra la puerta.
        if self.boton.cambio() and self.boton.estado and not self.alarma:
            self.mover_puerta(not self.puerta)
        if self.puerta and self.cierre and desde(self.abierta) >= self.ajustes["apertura"] * 1000:
            self.mover_puerta(False)


if __name__ == "__main__":
    hogar = Casa()
    try:
        while True:
            hogar.paso()
            time.sleep_ms(2)
    finally:
        # Al detener el programa (Ctrl+C) no deja nada encendido. Un segundo Ctrl+C no interrumpe el apagado.
        micropython.kbd_intr(-1)
        hogar.callar()
        hogar.pintar((APAGADO,) * 3)
        if hogar.pca:
            hogar.intentar(lambda: hogar.pca.ventilador(0))
        micropython.kbd_intr(3)
