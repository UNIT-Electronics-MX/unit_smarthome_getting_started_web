#include <Arduino.h>
#include <WiFi.h>
#include <BLEDevice.h>
#include <BLE2902.h>
#include <Preferences.h>
#include <esp_http_server.h>
#include <atomic>
#include <mutex>

// Red inicial. La configuración guardada por Bluetooth tiene prioridad.
constexpr char WIFI_SSID[] = "";
constexpr char WIFI_PASSWORD[] = "";

constexpr int UART_RX = 16;
constexpr int UART_TX = 17;
constexpr char BLE_SERVICE[] = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
constexpr char BLE_RX[] = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
constexpr char BLE_TX[] = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";
constexpr char BLE_WIFI_SETUP[] = "6e400004-b5a3-f393-e0a9-e50e24dcca9e";
constexpr size_t COMMAND_LIMIT = 255; // Incluye LF, igual que el monitor.
constexpr size_t RESPONSE_LIMIT = 4096;
constexpr size_t BLE_WRITE_SIZE = 20;

enum Channel { NONE, WIFI, BLE };
struct Peer {
    Channel channel = NONE;
    int socket = -1;
    uint32_t generation = 0;
};

std::mutex ownerMutex;
Peer owner;
uint32_t wifiGeneration = 0;
httpd_handle_t httpServer = nullptr;

BLEServer* bleServer;
BLECharacteristic* bleTx;
BLE2902* bleTxConfig;
// Cambia en cada conexión y desconexión. Descarta fragmentos de sesiones anteriores.
std::atomic<uint32_t> bleGeneration{0};
std::atomic<uint16_t> bleMtu{23};
bool bleDelivered = false;
struct BlePacket {
    uint32_t generation;
    bool wifiSetup;
    uint8_t length;
    uint8_t bytes[BLE_WRITE_SIZE];
};
QueueHandle_t blePackets;

struct WifiCredentials {
    char ssid[33];
    char password[65];
};

WifiCredentials savedWifi{};
WifiCredentials pendingWifi{};
IPAddress oledIp;
bool configuringWifi = false;
uint32_t wifiSetupGeneration = 0;
uint32_t wifiSetupStarted = 0;
constexpr uint32_t WIFI_SETUP_TIMEOUT = 20000;

bool owns(const Peer& peer) {
    return owner.channel == peer.channel && owner.generation == peer.generation;
}

void releaseOwner() {
    owner = {};
    Serial1.println("{\"cmd\":\"sensors.stream\",\"enabled\":false}");
}

bool validCommand(const uint8_t* data, size_t length) {
    return length > 1 && length <= COMMAND_LIMIT && data[length - 1] == '\n' &&
           !memchr(data, '\n', length - 1) && !memchr(data, '\0', length);
}

const char* claim(const Peer& peer, const uint8_t* data, size_t length) {
    if (length != 1 || data[0] != '\n') return "invalid_handshake";
    if (owner.channel != NONE) return "busy";
    owner = peer;
    return nullptr;
}

size_t bridgeReply(char* data, size_t capacity, const char* error) {
    if (error) return snprintf(data, capacity, "{\"event\":\"bridge\",\"ok\":false,\"error\":\"%s\"}\n", error);
    return snprintf(data, capacity, "{\"event\":\"bridge\",\"ok\":true}\n");
}

esp_err_t onWebSocket(httpd_req_t* request) {
    if (request->method == HTTP_GET) {
        Serial.println("Wi-Fi: WebSocket abierto");
        return ESP_OK;
    }

    uint8_t bytes[COMMAND_LIMIT];
    httpd_ws_frame_t frame{};
    if (httpd_ws_recv_frame(request, &frame, 0) != ESP_OK ||
        frame.type != HTTPD_WS_TYPE_TEXT || !frame.final ||
        frame.len == 0 || frame.len > sizeof(bytes)) {
        Serial.println("Wi-Fi: trama WebSocket invalida");
        return ESP_FAIL;
    }
    frame.payload = bytes;
    if (httpd_ws_recv_frame(request, &frame, sizeof(bytes)) != ESP_OK) return ESP_FAIL;

    const int socket = httpd_req_to_sockfd(request);
    const char* error;
    {
        std::lock_guard<std::mutex> lock(ownerMutex);
        if (owner.channel == WIFI && owner.socket == socket) {
            if (frame.len != 1 || bytes[0] != '\n') {
                if (!validCommand(bytes, frame.len)) return ESP_FAIL;
                Serial1.write(bytes, frame.len);
                return ESP_OK;
            }
            error = nullptr;
        } else {
            error = claim({WIFI, socket, ++wifiGeneration}, bytes, frame.len);
        }
    }

    char response[80];
    Serial.printf("Wi-Fi: %s\n", error ? error : "sesion de control abierta");
    frame.len = bridgeReply(response, sizeof(response), error);
    frame.payload = reinterpret_cast<uint8_t*>(response);
    const esp_err_t result = httpd_ws_send_frame(request, &frame);
    if (result != ESP_OK) Serial.printf("Wi-Fi: fallo al enviar confirmacion (%s)\n", esp_err_to_name(result));
    return result;
}

void closeWebSocket(httpd_handle_t, int socket) {
    {
        std::lock_guard<std::mutex> lock(ownerMutex);
        if (owner.channel == WIFI && owner.socket == socket) releaseOwner();
    }
    close(socket);
}

struct WifiReply {
    Peer peer;
    size_t length;
    uint8_t bytes[RESPONSE_LIMIT];
};

void sendWifiReply(void* argument) {
    auto* reply = static_cast<WifiReply*>(argument);
    bool active;
    {
        std::lock_guard<std::mutex> lock(ownerMutex);
        active = owns(reply->peer);
    }
    if (active) {
        httpd_ws_frame_t frame{};
        frame.type = HTTPD_WS_TYPE_TEXT;
        frame.payload = reply->bytes;
        frame.len = reply->length;
        httpd_ws_send_frame_async(httpServer, reply->peer.socket, &frame);
    }
    delete reply;
}

class BleConnection : public BLEServerCallbacks {
    void onConnect(BLEServer*) override {
        bleMtu = 23;
        ++bleGeneration;
        Serial.println("BLE: enlace GATT abierto");
    }

    void onMtuChanged(BLEServer*, esp_ble_gatts_cb_param_t* params) override {
        bleMtu = params->mtu.mtu;
    }

    void onDisconnect(BLEServer*, esp_ble_gatts_cb_param_t* params) override {
        ++bleGeneration;
        Serial.printf("BLE: enlace GATT cerrado (motivo 0x%02x)\n", params->disconnect.reason);
        BLEDevice::startAdvertising();
    }
};

class BleInput : public BLECharacteristicCallbacks {
public:
    explicit BleInput(bool wifiSetup = false) : wifiSetup(wifiSetup) {}

private:
    const bool wifiSetup;

    void onWrite(BLECharacteristic* characteristic) override {
        const auto value = characteristic->getValue();
        if (value.length() == 0 || value.length() > BLE_WRITE_SIZE) {
            bleServer->disconnect(bleServer->getConnId());
            return;
        }
        BlePacket packet{bleGeneration.load(), wifiSetup, static_cast<uint8_t>(value.length()), {}};
        memcpy(packet.bytes, value.c_str(), packet.length);
        if (xQueueSend(blePackets, &packet, 0) != pdPASS) {
            bleServer->disconnect(bleServer->getConnId());
        }
    }
};

class BleOutput : public BLECharacteristicCallbacks {
    void onStatus(BLECharacteristic*, Status status, uint32_t) override {
        bleDelivered = status == SUCCESS_INDICATE;
    }
};

void sendBle(uint32_t generation, uint8_t* bytes, size_t length) {
    const uint16_t mtu = bleMtu.load();
    const size_t chunkSize = mtu >= 23 ? mtu - 3 : 20;
    for (size_t offset = 0; offset < length && bleGeneration.load() == generation;) {
        const size_t count = min(chunkSize, length - offset);
        bleTx->setValue(bytes + offset, count);
        bleDelivered = false;
        bleTx->indicate();
        if (!bleDelivered) {
            Serial.println("BLE: el cliente no confirmo la indicacion");
            if (bleGeneration.load() == generation) bleServer->disconnect(bleServer->getConnId());
            return;
        }
        offset += count;
    }
}

void wifiSetupReply(uint32_t generation, const char* status) {
    char response[128];
    const int length = snprintf(response, sizeof(response),
        "{\"event\":\"wifi.setup\",\"status\":\"%s\",\"ip\":\"%s\"}\n",
        status, WiFi.localIP().toString().c_str());
    sendBle(generation, reinterpret_cast<uint8_t*>(response), length);
}

int hexDigit(uint8_t digit) {
    if (digit >= '0' && digit <= '9') return digit - '0';
    if (digit >= 'a' && digit <= 'f') return digit - 'a' + 10;
    return -1;
}

bool decodeWifiField(const uint8_t* data, size_t length, char* field, size_t capacity) {
    if (length % 2 || length / 2 >= capacity) return false;
    for (size_t i = 0; i < length; i += 2) {
        const int high = hexDigit(data[i]);
        const int low = hexDigit(data[i + 1]);
        if (high < 0 || low < 0 || (high == 0 && low == 0)) return false;
        field[i / 2] = static_cast<char>(high * 16 + low);
    }
    field[length / 2] = '\0';
    return true;
}

void startWifi(const WifiCredentials& credentials) {
    if (WiFi.getMode() != WIFI_OFF) WiFi.disconnect();
    WiFi.mode(WIFI_STA);
    if (!credentials.ssid[0]) {
        Serial.println("Wi-Fi: esperando configuracion por Bluetooth");
        return;
    }
    WiFi.begin(credentials.ssid, credentials.password);
}

bool handleWifiSetup(uint32_t generation, const uint8_t* line, size_t length) {
    constexpr char statusRequest[] = "wifi.status\n";
    if (length == sizeof(statusRequest) - 1 && memcmp(line, statusRequest, length) == 0) {
        constexpr char digits[] = "0123456789abcdef";
        char ssidHex[65]{};
        for (size_t i = 0; savedWifi.ssid[i]; ++i) {
            const uint8_t byte = savedWifi.ssid[i];
            ssidHex[i * 2] = digits[byte >> 4];
            ssidHex[i * 2 + 1] = digits[byte & 15];
        }
        const IPAddress ip = !configuringWifi && WiFi.status() == WL_CONNECTED ? WiFi.localIP() : IPAddress();
        char response[144];
        const int count = snprintf(response, sizeof(response),
            "{\"event\":\"wifi.network\",\"ssid_hex\":\"%s\",\"ip\":\"%s\"}\n", ssidHex, ip.toString().c_str());
        sendBle(generation, reinterpret_cast<uint8_t*>(response), count);
        return true;
    }
    constexpr char prefix[] = "wifi.setup:";
    constexpr size_t prefixLength = sizeof(prefix) - 1;
    if (length <= prefixLength || memcmp(line, prefix, prefixLength) != 0) return false;
    if (configuringWifi) {
        wifiSetupReply(generation, "busy");
        return true;
    }
    const uint8_t* fields = line + prefixLength;
    const uint8_t* end = line + length - 1;
    const auto* separator = static_cast<const uint8_t*>(memchr(fields, ':', end - fields));
    WifiCredentials credentials{};
    if (!separator || separator == fields ||
        !decodeWifiField(fields, separator - fields, credentials.ssid, sizeof(credentials.ssid)) ||
        !decodeWifiField(separator + 1, end - separator - 1, credentials.password, sizeof(credentials.password)) ||
        (credentials.password[0] && strlen(credentials.password) < 8)) {
        wifiSetupReply(generation, "invalid");
        return true;
    }
    pendingWifi = credentials;
    wifiSetupGeneration = generation;
    wifiSetupStarted = millis();
    configuringWifi = true;
    startWifi(pendingWifi);
    return true;
}

void serviceWifiSetup() {
    if (!configuringWifi) return;
    const bool online = WiFi.status() == WL_CONNECTED && WiFi.localIP() != IPAddress();
    if (online && WiFi.SSID() == pendingWifi.ssid) {
        Preferences preferences;
        if (preferences.begin("unit-wifi") &&
            preferences.putBytes("network", &pendingWifi, sizeof(pendingWifi)) == sizeof(pendingWifi)) {
            savedWifi = pendingWifi;
            configuringWifi = false;
            oledIp = IPAddress();
            wifiSetupReply(wifiSetupGeneration, "connected");
            return;
        }
        wifiSetupReply(wifiSetupGeneration, "storage_error");
    } else {
        if (millis() - wifiSetupStarted < WIFI_SETUP_TIMEOUT) return;
        wifiSetupReply(wifiSetupGeneration, "failed");
    }
    configuringWifi = false;
    startWifi(savedWifi);
}

void serviceBle() {
    static uint8_t line[COMMAND_LIMIT];
    static size_t used = 0;
    static uint32_t generation = 0;
    static bool wifiSetup = false;
    const uint32_t current = bleGeneration.load();
    if (generation != current) {
        std::lock_guard<std::mutex> lock(ownerMutex);
        if (owner.channel == BLE && owner.generation != current) releaseOwner();
        generation = current;
        used = 0;
    }

    BlePacket packet;
    while (xQueueReceive(blePackets, &packet, 0) == pdPASS) {
        if (packet.generation != generation || generation != bleGeneration.load()) continue;
        if (packet.wifiSetup != wifiSetup) {
            used = 0;
            wifiSetup = packet.wifiSetup;
        }
        // Descarta los fragmentos de un envío anterior interrumpido.
        if (wifiSetup && packet.length == 1 && packet.bytes[0] == '!') {
            used = 0;
            continue;
        }
        for (size_t i = 0; i < packet.length; ++i) {
            if (used == sizeof(line)) {
                used = 0;
                bleServer->disconnect(bleServer->getConnId());
                return;
            }
            line[used++] = packet.bytes[i];
            if (packet.bytes[i] != '\n') continue;

            const bool hello = !wifiSetup && used == 1;
            if (hello && !bleTxConfig->getIndications()) {
                // La web envía LF después de suscribirse. Al reconectar, el sistema
                // puede reutilizar la suscripción sin volver a escribir el descriptor.
                bleTxConfig->setIndications(true);
                Serial.println("BLE: indicaciones habilitadas al recibir la solicitud");
            }
            const char* error;
            bool active;
            {
                std::lock_guard<std::mutex> lock(ownerMutex);
                const Peer peer{BLE, -1, generation};
                active = owns(peer);
                error = active || wifiSetup ? nullptr : claim(peer, line, used);
            }
            if (wifiSetup) {
                if (active) handleWifiSetup(generation, line, used);
                used = 0;
                continue;
            }
            if (active && !hello) {
                if (validCommand(line, used)) Serial1.write(line, used);
                used = 0;
                continue;
            }
            used = 0;
            uint8_t response[80];
            Serial.printf("BLE: %s\n", error ? error : "sesion de control abierta");
            const size_t length = bridgeReply(reinterpret_cast<char*>(response), sizeof(response), error);
            sendBle(generation, response, length);
        }
    }
}

// Identificadores reservados para la secuencia de arranque del puente.
constexpr char RP_BOOT_PROBE[] = "{\"cmd\":\"serial.help\",\"id\":2147483646}";
constexpr char RP_BOOT_REBOOT[] = "{\"cmd\":\"system.reboot\",\"id\":2147483647}";
constexpr char RP_BOOT_READY[] = "{\"cmd\":\"status.get\",\"id\":2147483645}";
constexpr char RP_BOOT_PROBE_REPLY[] = "{\"event\":\"response\",\"ok\":true,\"id\":2147483646,\"cmd\":\"serial.help\"";
constexpr char RP_BOOT_REBOOT_REPLY[] = "{\"event\":\"response\",\"ok\":true,\"id\":2147483647,\"cmd\":\"system.reboot\"";
constexpr char RP_BOOT_READY_REPLY[] = "{\"event\":\"response\",\"ok\":true,\"id\":2147483645,\"cmd\":\"status.get\"";
constexpr char RP_BOOT_HALTED_REPLY[] = "{\"event\":\"response\",\"ok\":false,\"id\":2147483645,\"cmd\":\"status.get\"";
enum RpBootPhase { WAITING_FOR_RP, WAITING_AFTER_REBOOT, RP_READY, RP_UNAVAILABLE };
RpBootPhase rpBootPhase = WAITING_FOR_RP;
uint32_t rpRebootRequestedAt = 0;

void serviceRpBootProbe() {
    static uint32_t started = millis();
    static uint32_t lastProbe = started - 1000;
    if (rpBootPhase == RP_READY || rpBootPhase == RP_UNAVAILABLE) return;
    const uint32_t now = millis();
    const bool rebooting = rpBootPhase == WAITING_AFTER_REBOOT;
    const uint32_t elapsed = now - (rebooting ? rpRebootRequestedAt : started);
    if (elapsed >= 15000) {
        rpBootPhase = RP_UNAVAILABLE;
        Serial.println("UART: RP2040 no reporto que esta listo");
        return;
    }
    // El RP2040 programa el reinicio 500 ms después de confirmar la solicitud.
    if (rebooting && elapsed < 1000) return;
    if (now - lastProbe < 1000) return;
    lastProbe = now;
    std::lock_guard<std::mutex> lock(ownerMutex);
    Serial1.println(rebooting ? RP_BOOT_READY : RP_BOOT_PROBE);
}

bool handleRpBootReply(const uint8_t* line, size_t length) {
    if (length >= sizeof(RP_BOOT_PROBE_REPLY) - 1 &&
        memcmp(line, RP_BOOT_PROBE_REPLY, sizeof(RP_BOOT_PROBE_REPLY) - 1) == 0) {
        if (rpBootPhase == WAITING_FOR_RP) {
            rpBootPhase = WAITING_AFTER_REBOOT;
            rpRebootRequestedAt = millis();
            std::lock_guard<std::mutex> lock(ownerMutex);
            Serial1.println(RP_BOOT_REBOOT);
            Serial.println("UART: reinicio solicitado al RP2040");
        }
        return true;
    }
    if (length >= sizeof(RP_BOOT_REBOOT_REPLY) - 1 &&
        memcmp(line, RP_BOOT_REBOOT_REPLY, sizeof(RP_BOOT_REBOOT_REPLY) - 1) == 0) {
        Serial.println("UART: RP2040 confirmo el reinicio");
        return true;
    }
    if (length >= sizeof(RP_BOOT_READY_REPLY) - 1 &&
        memcmp(line, RP_BOOT_READY_REPLY, sizeof(RP_BOOT_READY_REPLY) - 1) == 0) {
        if (rpBootPhase == WAITING_AFTER_REBOOT) rpBootPhase = RP_READY;
        return true;
    }
    if (length >= sizeof(RP_BOOT_HALTED_REPLY) - 1 &&
        memcmp(line, RP_BOOT_HALTED_REPLY, sizeof(RP_BOOT_HALTED_REPLY) - 1) == 0) return true;
    return false;
}

void serviceUart() {
    static uint8_t line[RESPONSE_LIMIT];
    static size_t used = 0;
    static bool overflow = false;
    static Peer recipient;

    for (size_t n = 0; n < RESPONSE_LIMIT && Serial1.available(); ++n) {
        const int byte = Serial1.read();
        if (byte < 0) break;
        if (!used && !overflow) {
            std::lock_guard<std::mutex> lock(ownerMutex);
            recipient = owner;
        }
        if (used < sizeof(line)) line[used++] = byte;
        else overflow = true;
        if (byte != '\n') continue;

        if (!overflow && handleRpBootReply(line, used)) {
            used = 0;
            continue;
        }
        if (!overflow && recipient.channel == WIFI) {
            auto* reply = new (std::nothrow) WifiReply{recipient, used, {}};
            if (reply) {
                memcpy(reply->bytes, line, used);
                if (httpd_queue_work(httpServer, sendWifiReply, reply) != ESP_OK) delete reply;
            }
        } else if (!overflow && recipient.channel == BLE) {
            sendBle(recipient.generation, line, used);
        }
        used = 0;
        overflow = false;
    }
}

void setup() {
    Serial.begin(115200);
    Serial.println("UNIT Smart Home: puente WebSocket y BLE");
    Serial1.setRxBufferSize(8192);
    Serial1.begin(115200, SERIAL_8N1, UART_RX, UART_TX);

    WiFi.persistent(false);
    static_assert(sizeof(WIFI_SSID) <= sizeof(savedWifi.ssid), "WIFI_SSID demasiado largo");
    static_assert(sizeof(WIFI_PASSWORD) <= sizeof(savedWifi.password), "WIFI_PASSWORD demasiado larga");
    memcpy(savedWifi.ssid, WIFI_SSID, sizeof(WIFI_SSID));
    memcpy(savedWifi.password, WIFI_PASSWORD, sizeof(WIFI_PASSWORD));
    {
        Preferences preferences;
        WifiCredentials stored{};
        if (preferences.begin("unit-wifi", true) &&
            preferences.getBytes("network", &stored, sizeof(stored)) == sizeof(stored) &&
            stored.ssid[0] && !stored.ssid[32] && !stored.password[64]) {
            savedWifi = stored;
        }
    }
    startWifi(savedWifi);

    httpd_config_t config = HTTPD_DEFAULT_CONFIG();
    config.server_port = 81;
    config.lru_purge_enable = true;
    config.send_wait_timeout = 2;
    config.recv_wait_timeout = 2;
    config.keep_alive_enable = true;
    config.keep_alive_idle = 10;
    config.keep_alive_interval = 5;
    config.keep_alive_count = 3;
    config.close_fn = closeWebSocket;
    if (httpd_start(&httpServer, &config) == ESP_OK) {
        httpd_uri_t route{};
        route.uri = "/ws";
        route.method = HTTP_GET;
        route.handler = onWebSocket;
        route.is_websocket = true;
        if (httpd_register_uri_handler(httpServer, &route) != ESP_OK) {
            Serial.println("Error al registrar /ws");
        } else {
            Serial.println("Wi-Fi: WebSocket listo en el puerto 81");
        }
    } else {
        Serial.println("Error al iniciar WebSocket");
    }

    blePackets = xQueueCreate(64, sizeof(BlePacket));
    if (!blePackets) {
        Serial.println("Error al reservar la cola BLE");
        return;
    }
    BLEDevice::init("UNIT Smart Home");
    BLEDevice::setMTU(185);
    bleServer = BLEDevice::createServer();
    bleServer->setCallbacks(new BleConnection());
    BLEService* service = bleServer->createService(BLE_SERVICE);
    service->createCharacteristic(BLE_RX, BLECharacteristic::PROPERTY_WRITE)->setCallbacks(new BleInput());
    BLECharacteristic* wifiSetup = service->createCharacteristic(BLE_WIFI_SETUP, BLECharacteristic::PROPERTY_WRITE);
    wifiSetup->setCallbacks(new BleInput(true));
    bleTx = service->createCharacteristic(BLE_TX, BLECharacteristic::PROPERTY_INDICATE);
    bleTxConfig = new BLE2902();
    bleTx->addDescriptor(bleTxConfig);
    bleTx->setCallbacks(new BleOutput());
    service->start();
    BLEDevice::getAdvertising()->setScanResponse(true);
    BLEDevice::getAdvertising()->addServiceUUID(BLE_SERVICE);
    BLEDevice::startAdvertising();
}

void announceIp() {
    static IPAddress announcedIp;
    const IPAddress ip = WiFi.status() == WL_CONNECTED ? WiFi.localIP() : IPAddress();
    if (ip == IPAddress()) {
        announcedIp = oledIp = ip;
        return;
    }
    if (ip != announcedIp) {
        announcedIp = ip;
        Serial.printf("WebSocket: ws://%s:81/ws\n", ip.toString().c_str());
    }
    const bool rpBootFinished = rpBootPhase == RP_READY || rpBootPhase == RP_UNAVAILABLE;
    if (rpBootFinished && !configuringWifi && ip != oledIp) {
        oledIp = ip;
        std::lock_guard<std::mutex> lock(ownerMutex);
        Serial1.printf("{\"cmd\":\"oled.message\",\"text\":\"LAN %s\",\"seconds\":10}\n",
            ip.toString().c_str());
    }
}

void loop() {
    if (blePackets) serviceBle();
    serviceWifiSetup();
    serviceRpBootProbe();
    serviceUart();
    announceIp();
    delay(1);
}
