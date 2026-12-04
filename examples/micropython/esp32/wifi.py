# Lista las redes de 2,4 GHz que ve el ESP32.
import network

wlan = network.WLAN(network.STA_IF)
wlan.active(True)
for ssid, _, canal, senal, _, _ in sorted(wlan.scan(), key=lambda red: -red[3]):
    print("%4d dBm  canal %2d  %s" % (senal, canal, ssid.decode() or "(oculta)"))
