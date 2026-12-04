# Abre la puerta, espera tres segundos y la cierra.
import time
import casa

pca = casa.PCA9685()
try:
    print("Abriendo")
    pca.servo(casa.PUERTA_ABIERTA)
    time.sleep(3)
finally:
    print("Cerrando")
    pca.servo(casa.PUERTA_CERRADA)
