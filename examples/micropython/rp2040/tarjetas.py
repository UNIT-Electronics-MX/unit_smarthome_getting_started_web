# Muestra el UID de cada tarjeta que acercas al lector. Pulsa Detener para salir.
import time
import casa

rfid = casa.RC522()
if not rfid.presente:
    raise SystemExit("El RC522 no responde. Revisa el cableado.")
print("Acerca una tarjeta o el llavero")

while True:
    uid = rfid.leer_uid()
    if uid:
        print("UID", uid)
    time.sleep_ms(150)
