# Enciende cada foco de la casa en rojo, verde y azul.
import time
import casa

FOCOS = (("Interior", casa.INTERIOR), ("Trasero", casa.TRASERO), ("Puerta", casa.PUERTA))
COLORES = ((60, 0, 0), (0, 60, 0), (0, 0, 60))

try:
    for nombre, foco in FOCOS:
        print(nombre)
        for color in COLORES:
            casa.luces[foco] = color
            casa.luces.write()
            time.sleep_ms(500)
        casa.luces[foco] = (0, 0, 0)
finally:
    casa.luces.fill((0, 0, 0))
    casa.luces.write()
