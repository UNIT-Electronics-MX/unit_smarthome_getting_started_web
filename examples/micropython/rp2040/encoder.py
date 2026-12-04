# Prueba el giro y el pulsador del encoder.
import time
import casa

anterior = None
while True:
    lectura = (casa.encoder_clk.value(), casa.encoder_dt.value(),
               casa.encoder_sw.value())
    if lectura != anterior:
        print("CLK:", lectura[0], "DT:", lectura[1],
              "Pulsado:", lectura[2] == 0)
        anterior = lectura
    time.sleep_ms(5)
