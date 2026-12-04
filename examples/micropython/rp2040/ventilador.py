# Sube la velocidad del ventilador poco a poco y lo apaga.
# Usa la alimentacion del kit: el motor no debe tomar corriente del USB.
import time
import casa

pca = casa.PCA9685()
try:
    for porcentaje in range(20, 101, 10):
        print(porcentaje, "%")
        pca.ventilador(porcentaje * 4095 // 100)
        time.sleep_ms(700)
finally:
    pca.ventilador(0)
