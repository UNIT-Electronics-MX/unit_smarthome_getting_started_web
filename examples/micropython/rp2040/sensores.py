# Lee los sensores de la casa dos veces por segundo. Pulsa Detener para salir.
import time
import casa

while True:
    print("luz", casa.leer_luz(), "| flama", casa.hay_flama(),
          "| lluvia", casa.hay_lluvia(), "| toque", casa.hay_toque())
    time.sleep_ms(500)
