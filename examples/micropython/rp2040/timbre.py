# Suena el timbre cada vez que tocas el boton. Pulsa Detener para salir.
import time
import casa

buzzer = casa.Buzzer()
buzzer.tocar(((1319, 150), (1047, 250)))
print("Toca el sensor de la entrada")

while True:
    if casa.hay_toque():
        print("Timbre")
        buzzer.tocar(((1319, 350), (0, 60), (1047, 650)))
    time.sleep_ms(50)
