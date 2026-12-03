#include <Wire.h>
#include <SPI.h>
#include <EEPROM.h>
#include <MFRC522.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <Adafruit_NeoPixel.h>
#include <hardware/watchdog.h>
#if defined(USE_TINYUSB)
#include <Adafruit_TinyUSB.h>
class WebUsbPort : public Adafruit_USBD_WebUSB {
public:
    size_t write(uint8_t byte) override {
        if (used == sizeof(buffer)) {
            used = complete;
            dropping = true;
        }
        if (!dropping) buffer[used++] = byte;
        if (byte == '\n') {
            complete = used;
            dropping = false;
        }
        return 1;
    }

    size_t write(const uint8_t* bytes, size_t count) override {
        for (size_t i = 0; i < count; ++i) write(bytes[i]);
        return count;
    }

    void flush() override {
        if (!connected()) {
            used = complete = 0;
            dropping = false;
            return;
        }
        // Keep the hardware loop running if the browser stops reading.
        const size_t sent = complete ? tud_vendor_write(buffer, complete) : 0;
        if (sent) {
            used -= sent;
            complete -= sent;
            memmove(buffer, buffer + sent, used);
        }
        Adafruit_USBD_WebUSB::flush();
    }

private:
    uint8_t buffer[4096];
    size_t used = 0;
    size_t complete = 0;
    bool dropping = false;
};

WebUsbPort webUsb;
#endif

// =====================================
// I2C
// =====================================
#define SDA_PIN 4
#define SCL_PIN 5
#define I2C_FREQ 400000

// =====================================
// OLED SSD1306
// =====================================
#define OLED_ADDR 0x3C

Adafruit_SSD1306 display(
    128, 64, &Wire, -1, I2C_FREQ, I2C_FREQ
);

// =====================================
// RFID RC522
// =====================================
#define RFID_CS   17
#define RFID_SCK  18
#define RFID_MOSI 19
#define RFID_MISO 16
#define RFID_RST  11

MFRC522 rfid(RFID_CS, RFID_RST);

// =====================================
// BUZZER KY-006 (pasivo) - Shield D4
// =====================================
#define BUZZER_PIN 9

// =====================================
// SENSOR DE FLAMA KY-026 - Shield D7
// =====================================
#define FLAME_PIN     10
#define FLAME_ACTIVE  HIGH   // DO = HIGH cuando detecta fuego (como el firmware oficial)

#define FLAME_CONFIRM_MS 300    // fuego sostenido para disparar la alarma
#define FLAME_CLEAR_MS   3000   // sin fuego este tiempo para terminarla

// Vigilancia (alarma de intrusion)
#define ARM_DELAY_S      10      // tiempo para salir despues de armar
#define ENTRY_DELAY_S    10      // tiempo para pasar la tarjeta al detectar movimiento

// =====================================
// SENSOR DE LLUVIA FC-37 - Shield D8
// =====================================
#define RAIN_PIN         2
#define RAIN_ACTIVE      LOW     // DO = LOW con la placa mojada (como el firmware oficial)
#define RAIN_CONFIRM_MS  2000    // mojado sostenido para avisar
#define RAIN_CLEAR_MS    10000   // seco este tiempo para considerar que paro

// =====================================
// BOTON TACTIL TTP223B - Shield A5 (timbre)
// =====================================
#define TOUCH_PIN          23
#define TOUCH_ACTIVE       HIGH   // I/O = HIGH mientras se toca (modo por defecto)
#define TOUCH_DEBOUNCE_MS  50     // toque sostenido minimo
#define DOORBELL_COOLDOWN_MS 3000 // evita que suene sin parar si dejan el dedo

// =====================================
// FOTORESISTOR KY-018 - Shield A0 (GPIO26, 3.3 V)
// =====================================
constexpr uint8_t LDR_PIN = 26;
constexpr uint16_t LDR_ADC_MAX = 1023;
constexpr uint8_t LDR_AVERAGE_SAMPLES = 8;
constexpr bool LDR_DARK_READS_HIGH = true;
constexpr uint16_t LDR_NIGHT_THRESHOLD = 600; // Oscuridad: 0 a 1023
constexpr uint16_t LDR_DAY_THRESHOLD = 450;
constexpr unsigned long LDR_SAMPLE_MS = 200;
constexpr uint32_t LDR_CAL_MAGIC = 0x4C445231;
constexpr int LDR_MIN_SPAN = 20;
constexpr uint8_t DOORBELL_TONE_COUNT = 3;

// =====================================
// NEOPIXEL WS2812 x3 - Shield A4 (cadena)
// =====================================
#define NEO_PIN    22
#define NEO_COUNT  3

// Posicion de cada LED en la cadena
#define LED_DOOR    2   // LED 2: puerta (indicador de acceso)
#define LED_INSIDE  0   // LED 0: interior
#define LED_BACK    1   // LED 1: parte de atras
const uint8_t LED_SEQUENCE_ORDER[NEO_COUNT] = { LED_DOOR, LED_INSIDE, LED_BACK };

#define WELCOME_MS  20000   // luz interior de bienvenida tras un acceso

Adafruit_NeoPixel pixels(NEO_COUNT, NEO_PIN, NEO_GRB + NEO_KHZ800);

#define COLOR(r, g, b) ((uint32_t)(r) << 16 | (uint32_t)(g) << 8 | (b))

#define C_GREEN   COLOR(0, 255, 0)
#define C_RED     COLOR(255, 0, 0)
#define C_BLUE    COLOR(0, 60, 255)
#define C_CYAN    COLOR(0, 200, 255)
#define C_ORANGE  COLOR(255, 80, 0)
#define C_WHITE   COLOR(255, 255, 255)
#define C_WARM    COLOR(255, 140, 40)
#define C_OFF     0

// Ventilador (MX1508 en PCA9685, canales 1 y 2)
#define FAN_CH_A   1
#define FAN_CH_B   2
// Velocidad configurable desde el menu (se guarda en EEPROM)
#define FAN_SPEED_DEFAULT  50   // % al estrenar
#define FAN_SPEED_MIN      20   // % minimo seleccionable
#define FAN_SPEED_MAX     100   // % maximo seleccionable
#define FAN_SPEED_STEP      5   // % por paso del encoder

// Arranque y paro suave (rampa de PWM)
#define FAN_MIN_PWM       700   // por debajo el motor solo zumba: se arranca desde aqui
#define FAN_RAMP_UP_MS   2500   // tiempo de 0 a 100 % (a 50 % tarda la mitad)
#define FAN_RAMP_DOWN_MS 1200   // tiempo de 100 % a 0
#define FAN_STEP_MS        20   // un ajuste de PWM cada 20 ms

// =====================================
// PCA9685
// =====================================
#define PCA_ADDR  0x40
#define MODE1     0x00
#define MODE2     0x01
#define PRESCALE  0xFE
#define LED0_ON_L 0x06

#define SERVO_CH  0
#define SERVO_MIN 1000
#define SERVO_MAX 2000

// =====================================
// CERRADURA
// =====================================
#define DOOR_OPEN    0
#define DOOR_CLOSED 90

bool doorOpen = false;
bool autoClose = false;

unsigned long openTimestamp = 0;

// =====================================
// ENCODER KY-040
// =====================================
#define ENC_CLK 27
#define ENC_DT  28
#define ENC_SW  29

#define ENC_STEPS 4

volatile int32_t encoderDelta = 0;
volatile uint8_t encoderState = 0;

int encoderAccumulator = 0;

const int8_t encoderTable[16] = {
     0, -1,  1,  0,
     1,  0,  0, -1,
    -1,  0,  0,  1,
     0,  1, -1,  0
};

bool buttonRaw = HIGH;
bool buttonStable = HIGH;

unsigned long buttonTimestamp = 0;

// Pulsacion larga: encender / apagar las 3 luces desde cualquier pantalla
#define LONG_PRESS_MS 800

unsigned long pressStart = 0;
bool longPressFired = false;

// =====================================
// CONFIGURACION PERSISTENTE (EEPROM)
// =====================================
#define SETTINGS_MAGIC_V1 0x55534831   // "USH1" (version anterior)
#define SETTINGS_MAGIC    0x55534832   // "USH2"

#define MAX_CARDS      8
#define MAX_UID_LEN    10
#define NAME_LEN       8

#define OPEN_TIME_MIN  1
#define OPEN_TIME_MAX  15

struct Card {
    uint8_t len;
    uint8_t uid[MAX_UID_LEN];
    uint8_t enabled;
    char    name[NAME_LEN + 1];
};

struct Settings {
    uint32_t magic;
    uint8_t  soundOn;
    uint8_t  openSeconds;
    uint8_t  cardCount;
    Card     cards[MAX_CARDS];
    uint8_t  flameOff;     // 0 = alarma de flama activa (por defecto)
    uint8_t  ledDoor;     // DoorLedMode
    uint8_t  ledBright;    // indice en LED_BRIGHT_LEVELS
    uint8_t  ledInside;    // LightMode
    uint8_t  ledBack;      // LightMode (trasero)
    uint8_t  fanSpeed;     // % de velocidad del ventilador
    uint8_t  pirLightOff;  // campo reservado para conservar el formato EEPROM
    uint8_t  rainOff;      // 0 = cerrar la puerta al llover (por defecto)
    uint32_t ldrCalMagic;
    uint16_t ldrDayReading;
    uint16_t ldrNightReading;
    uint8_t doorbellTone;
    uint32_t ledRgb[NEO_COUNT];
};

constexpr int ASSEMBLY_MODE_ADDRESS = 511;
constexpr uint8_t ASSEMBLY_MODE_ENABLED = 0xA6;
static_assert(sizeof(Settings) <= ASSEMBLY_MODE_ADDRESS, "La configuracion invade el indicador de armado");
bool assemblyTest = false;

// Formato anterior, solo para migrar las tarjetas ya registradas
struct CardV1 {
    uint8_t len;
    uint8_t uid[MAX_UID_LEN];
};

struct SettingsV1 {
    uint32_t magic;
    uint8_t  soundOn;
    uint8_t  openSeconds;
    uint8_t  cardCount;
    CardV1   cards[MAX_CARDS];
};

// =====================================
// TIPOS
// El IDE de Arduino genera prototipos antes de la primera funcion,
// por eso todos los tipos deben declararse aqui arriba.
// =====================================
struct Note {
    uint16_t freq;   // 0 = silencio
    uint16_t ms;
};

enum Screen {
    SCR_MENU,          // menu principal
    SCR_CLIMATE_IDLE,  // temperatura y humedad en reposo
    SCR_CARDS,         // lista de tarjetas (CRUD)
    SCR_CARD_ACTIONS,  // acciones sobre una tarjeta
    SCR_CARD_INFO,     // detalle de una tarjeta
    SCR_EDIT_NAME,     // renombrar tarjeta
    SCR_ENROLL,        // esperando tarjeta (nueva o reemplazo)
    SCR_CONFIRM,       // confirmar borrado
    SCR_RESULT,        // mensaje de resultado
    SCR_LAST,          // ultimo acceso
    SCR_EDIT_TIME,     // tiempo de apertura
    SCR_LDR_CAL,       // calibrar la luz ambiental
    SCR_FLAME,         // lectura en vivo del sensor de flama
    SCR_ALARM,         // alarma de incendio
    SCR_LED_TEST,      // prueba de los NeoPixel uno por uno
    SCR_FAN_SPEED,     // ajustar velocidad del ventilador
    SCR_SECURITY       // vigilancia: armando / movimiento / intruso
};

// Estados de la vigilancia
enum SecState {
    SEC_OFF,       // desarmada
    SEC_ARMING,    // cuenta atras para salir
    SEC_ARMED,     // vigilando
    SEC_ENTRY,     // movimiento: cuenta atras para pasar la tarjeta
    SEC_ALARM      // intruso: sirena
};

struct ListView {
    int index;
    int top;
};

// Menu principal
enum MenuItem {
    M_OPEN,
    M_CLOSE,
    M_CARDS,
    M_LAST,
    M_SECURITY,
    M_FLAME_VIEW,
    M_LDR_CAL,
    M_FLAME_ALARM,
    M_RAIN,
    M_FAN,
    M_FAN_SPEED,
    M_LED_DOOR,
    M_LED_INSIDE,
    M_LED_BACK,
    M_LED_EXTERIOR_AUTO,
    M_LED_ALL,
    M_LED_BRIGHT,
    M_LED_TEST,
    M_TIME,
    M_SOUND,
    M_TEST,
    MENU_COUNT
};

// Acciones sobre una tarjeta
enum CardAction {
    A_INFO,
    A_RENAME,
    A_TOGGLE,
    A_REPLACE,
    A_DELETE,
    A_BACK,
    ACTION_COUNT
};

// Puerta: indicador de acceso
enum DoorLedMode {
    DOORLED_AUTO,    // azul cerrada, verde abierta + avisos de acceso
    DOORLED_ON,      // luz blanca fija + avisos de acceso
    DOORLED_OFF,     // apagado (la alarma de fuego si lo enciende)
    DOORLED_NIGHT,   // luz calida en oscuridad + avisos de acceso
    DOORLED_RGB,
    DOORLED_COUNT
};

// Interior y atras: iluminacion
enum LightMode {
    LIGHT_OFF,
    LIGHT_WHITE,
    LIGHT_WARM,
    LIGHT_RAINBOW,
    LIGHT_AUTO,         // Solo luz trasera
    LIGHT_RGB,
    LIGHT_COUNT
};

enum ConfirmAction { CONF_DELETE_ONE, CONF_DELETE_ALL };
enum AccessResult  { ACC_NONE, ACC_GRANTED, ACC_DENIED };

typedef void (*LabelFn)(int item, char* buf, size_t size);

// Prototipos con argumentos por defecto
void playMelody(const Note* m, uint8_t len, bool force = false, bool loop = false);
void goScreen(Screen s, unsigned long timeout = 0);
void showResult(bool ok, const char* l1, const char* l2,
                const char* detail, Screen back,
                unsigned long timeout = 2500);
void ledFlash(uint32_t color, unsigned long ms);

// =====================================
// PROTOCOLO JSON POR USB SERIE
// =====================================
// El protocolo acepta objetos planos con cadenas, booleanos y enteros sin signo.
enum SerialJsonKind { JSON_STRING, JSON_BOOL, JSON_UINT };

struct SerialJsonField {
    char* key;
    SerialJsonKind kind;
    char* string;
    uint32_t number;
};

class SerialJsonRequest {
public:
    bool parse(char* line) {
        cursor = line;
        count = 0;
        if (!take('{')) return false;
        if (take('}')) return *cursor == '\0';

        do {
            if (count == sizeof(fields) / sizeof(fields[0])) return false;
            auto& field = fields[count];
            field.key = readString();
            if (!field.key || find(field.key) || !take(':') || !readValue(field)) {
                return false;
            }
            ++count;
        } while (take(','));

        return take('}') && *cursor == '\0';
    }

    const SerialJsonField* find(const char* key) const {
        for (uint8_t i = 0; i < count; ++i) {
            if (strcmp(fields[i].key, key) == 0) return &fields[i];
        }
        return nullptr;
    }

    const char* string(const char* key) const {
        const auto* field = find(key);
        return field && field->kind == JSON_STRING ? field->string : nullptr;
    }

private:
    char* cursor = nullptr;
    uint8_t count = 0;
    SerialJsonField fields[10]{};

    void skipSpace() {
        while (*cursor == ' ' || *cursor == '\t' || *cursor == '\r') ++cursor;
    }

    bool take(char delimiter) {
        skipSpace();
        if (*cursor != delimiter) return false;
        ++cursor;
        skipSpace();
        return true;
    }

    char* readString() {
        skipSpace();
        if (*cursor != '"') return nullptr;
        char* start = ++cursor;
        char* out = start;
        while (*cursor != '"') {
            if (static_cast<uint8_t>(*cursor) < 0x20) return nullptr;
            char c = *cursor++;
            if (c == '\\') {
                if (!*cursor) return nullptr;
                c = *cursor++;
                switch (c) {
                    case '"': case '\\': case '/': break;
                    case 'b': c = '\b'; break;
                    case 'f': c = '\f'; break;
                    case 'n': c = '\n'; break;
                    case 'r': c = '\r'; break;
                    case 't': c = '\t'; break;
                    default: return nullptr;
                }
            }
            *out++ = c;
        }
        ++cursor;
        *out = '\0';
        return start;
    }

    bool readValue(SerialJsonField& field) {
        if (*cursor == '"') {
            field.kind = JSON_STRING;
            field.string = readString();
            return field.string != nullptr;
        }
        if (strncmp(cursor, "true", 4) == 0 || strncmp(cursor, "false", 5) == 0) {
            field.kind = JSON_BOOL;
            field.number = *cursor == 't';
            cursor += field.number ? 4 : 5;
            return true;
        }
        if (*cursor < '0' || *cursor > '9') return false;
        field.kind = JSON_UINT;
        field.number = 0;
        if (*cursor == '0') {
            ++cursor;
            return true;
        }
        do {
            const uint8_t digit = *cursor++ - '0';
            if (field.number > (UINT32_MAX - digit) / 10) return false;
            field.number = field.number * 10 + digit;
        } while (*cursor >= '0' && *cursor <= '9');
        return true;
    }
};

inline void printJsonString(Print& out, const char* value) {
    out.write('"');
    for (; *value; ++value) {
        const uint8_t c = *value;
        if (c == '"' || c == '\\') out.write('\\');
        if (c < 0x20) {
            char escaped[7];
            snprintf(escaped, sizeof(escaped), "\\u%04x", unsigned(c));
            out.print(escaped);
        } else {
            out.write(c);
        }
    }
    out.write('"');
}

// UART0: GPIO0 (TX), GPIO1 (RX), 115200 8N1.
class UartOutput : public Print {
public:
    size_t write(uint8_t byte) override {
        if (used == sizeof(buffer)) {
            used = complete;
            dropping = true;
        }
        if (!dropping) buffer[(head + used++) % sizeof(buffer)] = byte;
        if (byte == '\n') {
            complete = used;
            dropping = false;
        }
        return 1;
    }

    void drain() {
        // Enviar solo lo que cabe en la FIFO sin detener el bucle de control.
        for (uint8_t i = 0; i < 64 && complete && Serial1.availableForWrite(); ++i) {
            if (Serial1.write(buffer[head]) != 1) break;
            head = (head + 1) % sizeof(buffer);
            --used;
            --complete;
        }
    }

private:
    uint8_t buffer[4096];
    size_t head = 0;
    size_t used = 0;
    size_t complete = 0;
    bool dropping = false;
};

UartOutput uartOutput;

class CdcOutput : public Print {
public:
    size_t write(uint8_t byte) override {
        uartOutput.write(byte);
        return Serial.write(byte);
    }

    size_t write(const uint8_t* bytes, size_t size) override {
        for (size_t i = 0; i < size; ++i) uartOutput.write(bytes[i]);
        return Serial.write(bytes, size);
    }
};

CdcOutput cdcOutput;

struct UsbSession {
    Stream& port;
    Print& out;
    bool announced = false;
    bool ldrReported = false;
    unsigned long lastLdrReport = 0;
    uint16_t lastLdrReading = 0;
    bool lastLdrDark = false;
    bool sensorStream = false;
    bool lastTouch = false;
    unsigned long lastSensorReport = 0;
    char line[256];
    size_t used = 0;
    bool discarded = false;
};

UsbSession serialSession{Serial, cdcOutput};
UsbSession uartSession{Serial1, uartOutput};
#if defined(USE_TINYUSB)
UsbSession webUsbSession{webUsb, webUsb};
#endif
UsbSession* usbSession = &serialSession;
void serviceUsbSession(UsbSession& session, bool connected, bool bootComplete);

class SerialJsonLog : public Print {
public:
    size_t write(uint8_t c) override {
        if (c == '\n') {
            if (used) {
                message[used] = '\0';
                if (Serial) emit(Serial);
                emit(uartOutput);
#if defined(USE_TINYUSB)
                if (webUsb.connected()) emit(webUsb);
#endif
            }
            used = 0;
        } else if (c != '\r' && used < sizeof(message) - 1) {
            message[used++] = c;
        }
        return 1;
    }
private:
    void emit(Print& out) {
        out.print("{\"event\":\"log\",\"message\":");
        printJsonString(out, message);
        out.println('}');
    }

    char message[128];
    size_t used = 0;
};

SerialJsonLog serialLog;

Settings settings;

void saveSettings() {
    EEPROM.put(0, settings);
    EEPROM.commit();
}

void defaultName(char* buf, int number) {
    snprintf(buf, NAME_LEN + 1, "TARJ%d", number);
}

bool settingsValid() {
    return settings.magic == SETTINGS_MAGIC &&
           settings.cardCount <= MAX_CARDS &&
           settings.openSeconds >= OPEN_TIME_MIN &&
           settings.openSeconds <= OPEN_TIME_MAX;
}

bool hasLdrCalibration() {
    return settings.ldrCalMagic == LDR_CAL_MAGIC &&
           settings.ldrDayReading <= LDR_ADC_MAX && settings.ldrNightReading <= LDR_ADC_MAX &&
           abs(int(settings.ldrNightReading) - settings.ldrDayReading) >= LDR_MIN_SPAN;
}

void defaultLdrSettings() {
    settings.ldrCalMagic = 0;
    settings.ldrDayReading = LDR_DAY_THRESHOLD;
    settings.ldrNightReading = LDR_NIGHT_THRESHOLD;
}

void loadSettings() {

    EEPROM.begin(512);
    assemblyTest = EEPROM.read(ASSEMBLY_MODE_ADDRESS) == ASSEMBLY_MODE_ENABLED;
    EEPROM.get(0, settings);

    if (settingsValid()) {

        // Campos agregados al final: en memorias anteriores pueden venir con basura
        bool fix = false;
        if (!hasLdrCalibration() &&
            (settings.ldrCalMagic || settings.ldrDayReading != LDR_DAY_THRESHOLD ||
             settings.ldrNightReading != LDR_NIGHT_THRESHOLD)) {
            defaultLdrSettings();
            fix = true;
        }

        if (settings.flameOff > 1)                { settings.flameOff = 0;  fix = true; }
        if (settings.ledDoor >= DOORLED_COUNT)     { settings.ledDoor = 0;  fix = true; }
        if (settings.ledBright > 3)               { settings.ledBright = 1; fix = true; }
        if (settings.ledInside >= LIGHT_COUNT || settings.ledInside == LIGHT_AUTO) {
            settings.ledInside = LIGHT_OFF;
            fix = true;
        }
        if (settings.ledBack >= LIGHT_COUNT)      { settings.ledBack = 0;   fix = true; }
        if (settings.pirLightOff > 1)             { settings.pirLightOff = 0; fix = true; }
        if (settings.doorbellTone >= DOORBELL_TONE_COUNT) { settings.doorbellTone = 0; fix = true; }
        if (settings.rainOff > 1)                 { settings.rainOff = 0;   fix = true; }
        if (settings.fanSpeed < FAN_SPEED_MIN ||
            settings.fanSpeed > FAN_SPEED_MAX) {
            settings.fanSpeed = FAN_SPEED_DEFAULT;
            fix = true;
        }

        for (uint32_t& color : settings.ledRgb) {
            if (color > C_WHITE) {
                color = C_WHITE;
                fix = true;
            }
        }

        if (fix) {
            saveSettings();
        }

        return;
    }

    uint32_t magic;
    EEPROM.get(0, magic);

    if (magic == SETTINGS_MAGIC_V1) {

        // Migrar desde la version anterior
        SettingsV1 old;
        EEPROM.get(0, old);

        memset(&settings, 0, sizeof(settings));

        settings.magic       = SETTINGS_MAGIC;
        settings.soundOn     = old.soundOn;
        settings.openSeconds = constrain(old.openSeconds,
                                         OPEN_TIME_MIN, OPEN_TIME_MAX);
        settings.cardCount   = min((int)old.cardCount, MAX_CARDS);

        for (int i = 0; i < settings.cardCount; i++) {
            settings.cards[i].len = old.cards[i].len;
            memcpy(settings.cards[i].uid, old.cards[i].uid, MAX_UID_LEN);
            settings.cards[i].enabled = 1;
            defaultName(settings.cards[i].name, i + 1);
        }

        settings.ledDoor  = DOORLED_NIGHT;
        settings.ledBack  = LIGHT_AUTO;
        defaultLdrSettings();
        settings.ledBright = 1;
        settings.fanSpeed  = FAN_SPEED_DEFAULT;
        for (uint32_t& color : settings.ledRgb) color = C_WHITE;

        saveSettings();
        serialLog.println("Configuracion migrada a V2");
        return;
    }

    memset(&settings, 0, sizeof(settings));

    settings.magic       = SETTINGS_MAGIC;
    settings.soundOn     = 1;
    settings.openSeconds = 3;
    settings.cardCount   = 0;
    settings.ledDoor    = DOORLED_NIGHT;
    settings.ledBright   = 1;
    settings.ledInside   = LIGHT_OFF;
    settings.ledBack     = LIGHT_AUTO;
    defaultLdrSettings();
    settings.fanSpeed    = FAN_SPEED_DEFAULT;
    for (uint32_t& color : settings.ledRgb) color = C_WHITE;

    saveSettings();

    serialLog.println("Configuracion inicial creada");
}

// =====================================
// BUZZER: MELODIAS NO BLOQUEANTES
// =====================================
const Note MEL_CLICK[]   = { {2093, 8} };
const Note MEL_SELECT[]  = { {1568, 40} };
const Note MEL_GRANTED[] = { {1319, 90}, {0, 30}, {1760, 160} };
const Note MEL_DENIED[]  = { {330, 150}, {0, 70}, {330, 150}, {0, 70}, {196, 450} };
const Note MEL_CLOSE[]   = { {880, 60}, {0, 20}, {659, 90} };
const Note MEL_SAVED[]   = { {1047, 80}, {1319, 80}, {1568, 160} };
const Note MEL_DELETE[]  = { {1568, 80}, {1047, 80}, {523, 180} };
const Note MEL_START[]   = { {784, 80}, {1047, 80}, {1319, 80}, {1568, 160} };
const Note MEL_TEST[]    = {
    {1319, 90}, {0, 30}, {1760, 160}, {0, 400},
    {330, 150}, {0, 70}, {330, 150}, {0, 70}, {196, 450}
};

// Secuencia de luces: un tono cada 300 ms (subiendo / bajando)
const Note MEL_SEQ_ON[]  = { {1047, 90}, {0, 210}, {1319, 90}, {0, 210}, {1568, 140} };
const Note MEL_SEQ_OFF[] = { {1568, 90}, {0, 210}, {1319, 90}, {0, 210}, {1047, 140} };

const Note MEL_SIREN[]   = {
    {880, 220}, {1319, 220}, {880, 220}, {1319, 220}, {0, 120}
};

// Vigilancia
const Note MEL_BEEP[]     = { {2000, 50} };                         // cuenta atras para salir
const Note MEL_BEEP2[]    = { {2400, 40}, {0, 60}, {2400, 40} };    // cuenta atras de entrada
const Note MEL_INTRUDER[] = { {1500, 150}, {750, 150} };            // sirena de intruso

// Timbre: ding-dong (mi - do)
const Note MEL_DOORBELL[] = { {1319, 350}, {0, 60}, {1047, 650} };
const Note MEL_DOORBELL_SHORT[] = { {1568, 120}, {0, 50}, {1319, 180} };
const Note MEL_DOORBELL_SOFT[] = { {784, 250}, {0, 60}, {659, 350} };
const char* const DOORBELL_TONE_NAMES[DOORBELL_TONE_COUNT] = { "classic", "short", "soft" };

// Lluvia: gotas descendentes
const Note MEL_RAIN[] = { {1319, 70}, {0, 50}, {988, 70}, {0, 50}, {784, 160} };

#define MELODY(m) m, (uint8_t)(sizeof(m) / sizeof(m[0]))

const Note* melody = nullptr;
uint8_t melodyLen = 0;
uint8_t melodyIdx = 0;
bool melodyLoop = false;
unsigned long noteTimestamp = 0;

void startNote() {

    if (melody[melodyIdx].freq > 0) {
        tone(BUZZER_PIN, melody[melodyIdx].freq);
    } else {
        noTone(BUZZER_PIN);
    }

    noteTimestamp = millis();
}

bool alarmActive = false;   // alarma de fuego activa
SecState secState = SEC_OFF; // estado de la vigilancia

void playMelody(const Note* m, uint8_t len, bool force, bool loop) {

    if (!settings.soundOn && !force) {
        return;
    }

    // Mientras suena una sirena (melodia en bucle) no se interrumpe con
    // sonidos cortos; solo otra sirena o stopMelody() la cambian
    if (melody != nullptr && melodyLoop && !loop) {
        return;
    }

    melody = m;
    melodyLen = len;
    melodyIdx = 0;
    melodyLoop = loop;

    startNote();
}

void stopMelody() {
    noTone(BUZZER_PIN);
    melody = nullptr;
    melodyLoop = false;
}

void processBuzzer() {

    if (melody == nullptr) {
        return;
    }

    if (millis() - noteTimestamp < melody[melodyIdx].ms) {
        return;
    }

    melodyIdx++;

    if (melodyIdx >= melodyLen) {

        if (melodyLoop) {
            melodyIdx = 0;
        } else {
            stopMelody();
            return;
        }
    }

    startNote();
}

// =====================================
// PANTALLAS
// =====================================
constexpr unsigned long CLIMATE_IDLE_MS = 30000;
unsigned long lastActivityMs = 0;
Screen screen = SCR_MENU;
Screen returnScreen = SCR_MENU;     // a donde vuelve SCR_RESULT

unsigned long screenDeadline = 0;   // 0 = sin limite
bool displayDirty = true;

#define RESULT_TIME    2500
#define ENROLL_TIMEOUT 10000

// =====================================
// LISTAS DESPLAZABLES
// =====================================
#define LIST_VISIBLE 3

ListView mainList    = {0, 0};
ListView cardsList   = {0, 0};
ListView actionsList = {0, 0};

// Lista de tarjetas: [tarjetas...] + Agregar + Borrar todas + Volver
int cardsListCount() {
    return settings.cardCount + 3;
}

int selectedCard = -1;    // tarjeta sobre la que se actua
int enrollTarget = -1;    // -1 = nueva, >=0 = reemplazar

ConfirmAction confirmAction = CONF_DELETE_ONE;
bool confirmYes = false;

uint8_t editSeconds = 3;
int lastShownSecond = -1;

// Editor de nombre
const char NAME_CHARSET[] = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";
#define CHARSET_LEN ((int)sizeof(NAME_CHARSET) - 1)

char nameBuf[NAME_LEN + 1];
int namePos = 0;            // 0..NAME_LEN-1 letras, NAME_LEN = boton
bool nameSave = true;       // boton: GUARDAR / EDITAR

// Ultimo acceso
char lastUID[2 * MAX_UID_LEN + 1] = "Sin tarjeta";
char lastName[NAME_LEN + 1] = "--";
AccessResult lastResult = ACC_NONE;

constexpr uint8_t ACCESS_LOG_SIZE = 12;
struct AccessEntry {
    unsigned long timeMs;
    char uid[2 * MAX_UID_LEN + 1];
    char name[NAME_LEN + 1];
    bool granted;
};
AccessEntry accessLog[ACCESS_LOG_SIZE];
uint8_t accessLogNext = 0;
uint8_t accessLogCount = 0;

// Pantalla de resultado
bool resultOk = true;
const char* resultLine1 = "";
const char* resultLine2 = "";
char resultDetail[22] = "";
bool resultShowUid = true;

void goScreen(Screen s, unsigned long timeout) {

    // Al volver a "esperando tarjeta" tras un aviso, reiniciar su tiempo limite
    if (s == SCR_ENROLL && timeout == 0) {
        timeout = ENROLL_TIMEOUT;
    }

    screen = s;
    lastActivityMs = millis();
    screenDeadline = timeout ? millis() + timeout : 0;
    lastShownSecond = -1;
    displayDirty = true;
}

void showResult(bool ok, const char* l1, const char* l2,
                const char* detail, Screen back,
                unsigned long timeout) {

    resultOk = ok;
    resultLine1 = l1;
    resultLine2 = l2;
    snprintf(resultDetail, sizeof(resultDetail), "%s", detail);
    resultShowUid = true;

    returnScreen = back;

    if (ok) {
        playMelody(MELODY(MEL_SAVED));
        ledFlash(C_CYAN, 1200);
    } else {
        playMelody(MELODY(MEL_DENIED));
        ledFlash(C_RED, 1500);
    }

    goScreen(SCR_RESULT, timeout);
}

// =====================================
// PCA9685: ESCRIBIR REGISTRO
// =====================================
bool pcaWrite(uint8_t reg, uint8_t value) {
    Wire.beginTransmission(PCA_ADDR);
    Wire.write(reg);
    Wire.write(value);
    return Wire.endTransmission() == 0;
}

// =====================================
// PCA9685: INICIALIZACION
// =====================================
bool pcaBegin() {
    const bool sleepWritten = pcaWrite(MODE1, 0x10);
    const bool prescaleWritten = pcaWrite(PRESCALE, 121);
    const bool outputsWritten = pcaWrite(MODE2, 0x04);
    const bool wakeWritten = pcaWrite(MODE1, 0x20);

    delay(5);

    const bool restartWritten = pcaWrite(MODE1, 0xA0);
    return sleepWritten && prescaleWritten && outputsWritten && wakeWritten && restartWritten;
}

// =====================================
// CONTROL DEL SERVO
// =====================================
bool setServo(uint8_t channel, int angle) {

    angle = constrain(angle, 0, 180);

    uint16_t pulse = map(
        angle, 0, 180,
        SERVO_MIN, SERVO_MAX
    );

    uint16_t ticks =
        (uint32_t)pulse * 4096 / 20000;

    Wire.beginTransmission(PCA_ADDR);

    Wire.write(LED0_ON_L + 4 * channel);

    Wire.write(0);
    Wire.write(0);
    Wire.write(ticks & 0xFF);
    Wire.write((ticks >> 8) & 0x0F);

    return Wire.endTransmission() == 0;
}

// =====================================
// ABRIR / CERRAR PUERTA
// =====================================
bool openDoor(bool automatic) {

    if (!setServo(SERVO_CH, DOOR_OPEN)) return false;

    doorOpen = true;
    autoClose = automatic;

    openTimestamp = millis();

    displayDirty = true;

    serialLog.println("Puerta abierta");
    return true;
}

bool closeDoor() {

    if (!setServo(SERVO_CH, DOOR_CLOSED)) return false;

    doorOpen = false;
    autoClose = false;

    displayDirty = true;

    serialLog.println("Puerta cerrada");
    return true;
}

// =====================================
// VENTILADOR (PCA9685 -> MX1508)
// =====================================
void pcaSetPWM(uint8_t channel, uint16_t value) {

    value = min(value, (uint16_t)4095);

    Wire.beginTransmission(PCA_ADDR);
    Wire.write(LED0_ON_L + 4 * channel);
    Wire.write(0);
    Wire.write(0);
    Wire.write(value & 0xFF);
    Wire.write((value >> 8) & 0x0F);
    Wire.endTransmission();
}

// Estado del ventilador
uint16_t fanCurrent = 0;        // PWM aplicado ahora mismo
uint16_t fanTarget  = 0;        // PWM al que se quiere llegar
unsigned long fanStepTs = 0;
bool fanManual = false;         // encendido desde el menu
uint8_t fanSpeedEdit = FAN_SPEED_DEFAULT;   // valor en la pantalla de ajuste
int fanShownPct = -1;           // ultimo % mostrado en el menu

// % de velocidad -> valor PWM del PCA9685 (0..4095)
uint16_t fanSpeedToPwm(uint8_t pct) {
    return (uint32_t)pct * 4095 / 100;
}

// Pide encender o apagar: el cambio real lo hace la rampa en processFan()
void setFan(bool on) {
    fanTarget = on ? fanSpeedToPwm(settings.fanSpeed) : 0;
}

// Corta el motor al instante (solo al arrancar el programa)
void fanHardStop() {
    fanCurrent = 0;
    fanTarget = 0;
    pcaSetPWM(FAN_CH_A, 0);
    pcaSetPWM(FAN_CH_B, 0);
}

int fanPercent() {
    return ((long)fanCurrent * 100 + 2047) / 4095;
}

void processFan() {

    if (fanCurrent == fanTarget) {
        return;
    }

    if (millis() - fanStepTs < FAN_STEP_MS) {
        return;
    }

    fanStepTs = millis();

    // Pasos calculados sobre la escala completa (0..4095)
    const uint16_t stepUp   = max(1, 4095 * FAN_STEP_MS / FAN_RAMP_UP_MS);
    const uint16_t stepDown = max(1, 4095 * FAN_STEP_MS / FAN_RAMP_DOWN_MS);

    if (fanTarget > fanCurrent) {

        // Subir: saltar el tramo muerto y luego incrementar poco a poco
        if (fanCurrent == 0 && fanTarget >= FAN_MIN_PWM) {
            fanCurrent = min((uint16_t)FAN_MIN_PWM, fanTarget);
        } else {
            fanCurrent = min((uint16_t)(fanCurrent + stepUp), fanTarget);
        }

    } else {

        // Bajar poco a poco; bajo el minimo ya no gira: apagar
        if (fanCurrent > fanTarget + stepDown) {
            fanCurrent -= stepDown;
        } else {
            fanCurrent = fanTarget;
        }

        if (fanTarget == 0 && fanCurrent < FAN_MIN_PWM) {
            fanCurrent = 0;
        }
    }

    // IN1 = PWM, IN2 = 0 (un solo sentido de giro)
    pcaSetPWM(FAN_CH_A, fanCurrent);
    pcaSetPWM(FAN_CH_B, 0);

    bool rampDone = (fanCurrent == fanTarget);

    if (rampDone) {
        serialLog.print("Ventilador: ");
        serialLog.print(fanPercent());
        serialLog.println(" % (rampa terminada)");
    }

    // Refrescar el menu cada 10 % y SIEMPRE al terminar la rampa
    int pct = fanPercent() / 10;
    if (pct != fanShownPct || rampDone) {
        fanShownPct = pct;
        if (screen == SCR_MENU || screen == SCR_FAN_SPEED) {
            displayDirty = true;
        }
    }
}

// =====================================
// SENSOR DE FLAMA
// =====================================
bool flameRaw = false;          // lectura actual del sensor
bool flameDetected = false;     // lectura filtrada
unsigned long flameChangeTs = 0;

bool alarmSilenced = false;
unsigned long alarmStartTs = 0;
unsigned long alarmBlinkTs = 0;
bool alarmBlink = false;

Screen alarmPrevScreen = SCR_MENU;

bool readFlame() {
    return digitalRead(FLAME_PIN) == FLAME_ACTIVE;
}

void startAlarm() {

    alarmActive = true;
    alarmSilenced = false;
    alarmStartTs = millis();

    // Evacuacion: abrir la puerta sin cierre automatico y ventilar
    autoClose = false;
    openDoor(false);
    setFan(true);

    alarmPrevScreen = (screen == SCR_RESULT) ? returnScreen : screen;

    // La sirena suena aunque el sonido este apagado
    playMelody(MELODY(MEL_SIREN), true, true);

    goScreen(SCR_ALARM);

    serialLog.println("!!! ALARMA: FUEGO DETECTADO !!!");
}

void stopAlarm() {

    alarmActive = false;
    alarmSilenced = false;

    setFan(fanManual);   // si estaba encendido desde el menu, sigue encendido
    stopMelody();

    // La puerta queda abierta: se cierra desde el menu
    serialLog.println("Alarma terminada: sin fuego");

    // Si mientras tanto saltó la alarma de intruso, retomarla
    if (secState == SEC_ALARM) {
        playMelody(MELODY(MEL_INTRUDER), true, true);
        goScreen(SCR_SECURITY);
        return;
    }

    if (screen == SCR_ALARM) {
        showResult(true, "SIN", "FUEGO", "Puerta sigue abierta",
                   alarmPrevScreen == SCR_ENROLL ? SCR_MENU : alarmPrevScreen,
                   4000);
    }
}

void processFlame() {

    bool raw = readFlame();

    if (raw != flameRaw) {
        flameRaw = raw;
        flameChangeTs = millis();

        if (screen == SCR_FLAME) {
            displayDirty = true;
        }
    }

    unsigned long stable = millis() - flameChangeTs;

    // Filtro: confirmar fuego rapido, liberar lento
    if (!flameDetected && flameRaw && stable >= FLAME_CONFIRM_MS) {
        flameDetected = true;
        serialLog.println("Flama: detectada");
        if (screen == SCR_FLAME) displayDirty = true;
    }

    if (flameDetected && !flameRaw && stable >= FLAME_CLEAR_MS) {
        flameDetected = false;
        serialLog.println("Flama: normal");
        if (screen == SCR_FLAME) displayDirty = true;
    }

    // Disparar / terminar alarma
    if (flameDetected && !alarmActive && !settings.flameOff) {
        startAlarm();
    }

    if (alarmActive && !flameDetected) {
        stopAlarm();
    }

    // Parpadeo de la pantalla de alarma
    if (alarmActive && screen == SCR_ALARM &&
        millis() - alarmBlinkTs >= 400) {
        alarmBlinkTs = millis();
        alarmBlink = !alarmBlink;
        displayDirty = true;
    }
}

// =====================================
// NEOPIXEL: EFECTOS NO BLOQUEANTES
// =====================================
const uint8_t LED_BRIGHT_LEVELS[4] = { 32, 64, 128, 255 };   // ~12, 25, 50, 100 %
const uint8_t LED_BRIGHT_PCT[4]    = { 12, 25, 50, 100 };

#define LED_FRAME_MS 20

uint32_t flashColor = 0;
unsigned long flashUntil = 0;
unsigned long welcomeUntil = 0;
unsigned long ledFrameTs = 0;
uint16_t rainbowHue = 0;
uint8_t ledTestIndex = 0;   // LED encendido en la pantalla de prueba

// Secuencia al encender/apagar las 3 luces (puerta -> interior -> atras)
#define SEQ_STEP_MS 300

bool seqActive = false;
bool seqTurnOn = true;
unsigned long seqStart = 0;
uint8_t seqZones = 0;
uint32_t seqPreviousColors[NEO_COUNT] = {};

const char* DOORLED_NAMES[DOORLED_COUNT] = { "AUTO", "ON", "OFF", "NOCHE", "RGB" };
const char* LIGHT_NAMES[LIGHT_COUNT] = { "OFF", "BLANCO", "CALIDO", "ARCOIRIS", "AUTO", "RGB" };

enum LightsOverride { LIGHTS_NORMAL, LIGHTS_FORCE_ON, LIGHTS_FORCE_OFF };
LightsOverride lightsOverride = LIGHTS_NORMAL;
constexpr unsigned long EXTERIOR_PAUSE_MS = 3000;
bool exteriorPauseActive = false;
unsigned long exteriorPauseStarted = 0;
uint8_t litZones = 0;

uint16_t ldrReading = 0;
bool ldrDark = false;
unsigned long ldrSampleTs = 0;
bool ldrWaitingAfterLedTest = false;
unsigned long ldrLastLedTestFrame = 0;
enum class LdrProbe { Idle, Requested, LampsOff };
LdrProbe ldrProbe = LdrProbe::Idle;
bool ldrLampFrameLit = false;
unsigned long ldrProbeTs = 0;
unsigned long ldrLastProbe = 0;
constexpr unsigned long LDR_PROBE_SETTLE_MS = 40;
constexpr unsigned long LDR_PROBE_INTERVAL_MS = 2000;
bool ldrCaptureDark = false;
uint16_t ldrDaySample = 0;

void sampleAmbientLight() {
    uint16_t sum = 0;
    for (uint8_t i = 0; i < LDR_AVERAGE_SAMPLES; ++i) {
        sum += analogRead(LDR_PIN);
    }
    ldrReading = (sum + LDR_AVERAGE_SAMPLES / 2) / LDR_AVERAGE_SAMPLES;
    const int span = int(settings.ldrNightReading) - settings.ldrDayReading;
    if (hasLdrCalibration()) {
        // Avance desde claro hacia oscuro, en la polaridad medida.
        const int progress = (int(ldrReading) - settings.ldrDayReading) * 100 / span;
        ldrDark = ldrDark ? progress > 40 : progress >= 60;
    } else {
        const int darkness = LDR_DARK_READS_HIGH ? ldrReading : LDR_ADC_MAX - ldrReading;
        ldrDark = ldrDark ? darkness > LDR_DAY_THRESHOLD : darkness >= LDR_NIGHT_THRESHOLD;
    }
    ldrSampleTs = millis();
}

bool canProbeAmbientLight() {
    return !alarmActive && secState == SEC_OFF && !seqActive &&
           screen != SCR_LDR_CAL && screen != SCR_LED_TEST && !ldrWaitingAfterLedTest &&
           lightsOverride == LIGHTS_NORMAL &&
           (settings.ledDoor == DOORLED_NIGHT || settings.ledBack == LIGHT_AUTO);
}

void processAmbientLight() {
    const unsigned long now = millis();
    if (exteriorPauseActive && (lightsOverride != LIGHTS_FORCE_OFF ||
        now - exteriorPauseStarted >= EXTERIOR_PAUSE_MS)) {
        exteriorPauseActive = false;
        if (lightsOverride == LIGHTS_FORCE_OFF) {
            lightsOverride = LIGHTS_NORMAL;
            displayDirty = true;
        }
    }
    if (ldrWaitingAfterLedTest) {
        if (now - ldrLastLedTestFrame < LDR_SAMPLE_MS + LED_FRAME_MS) return;
        ldrWaitingAfterLedTest = false;
    }
    const bool canProbe = canProbeAmbientLight();
    if (!canProbe) ldrProbe = LdrProbe::Idle;
    const bool confirming = ldrProbe == LdrProbe::LampsOff;
    if (ldrProbe == LdrProbe::Requested ||
        (confirming ? now - ldrProbeTs < LDR_PROBE_SETTLE_MS : now - ldrSampleTs < LDR_SAMPLE_MS)) return;

    const uint16_t previous = ldrReading;
    const bool wasDark = ldrDark;
    sampleAmbientLight();
    if (confirming) {
        ldrProbe = LdrProbe::Idle;
        ldrLastProbe = now;
    } else if (wasDark && !ldrDark && canProbe && ldrLampFrameLit) {
        // Una lectura clara con las lámparas encendidas necesita confirmación.
        ldrDark = true;
        ldrReading = previous;
        if (now - ldrLastProbe >= LDR_PROBE_INTERVAL_MS) ldrProbe = LdrProbe::Requested;
        return;
    }
    if (ldrDark != wasDark) {
        exteriorPauseActive = false;
        lightsOverride = LIGHTS_NORMAL;
        if (screen == SCR_MENU || screen == SCR_FLAME) displayDirty = true;
    }
    if ((screen == SCR_FLAME || screen == SCR_LDR_CAL) && ldrReading != previous) {
        displayDirty = true;
    }
}

// AHT10 en el mismo bus I2C que la OLED y el PCA9685.
constexpr uint8_t AHT10_ADDR = 0x38;
constexpr unsigned long AHT10_INTERVAL_MS = 2500;
enum Aht10State { AHT10_INIT, AHT10_TRIGGER, AHT10_READ };
Aht10State aht10State = AHT10_INIT;
unsigned long aht10NextMs = 100; // Tiempo de arranque desde la alimentacion
bool aht10Valid = false;
const char* aht10BootStatus = nullptr;
float aht10Temperature = 0;
float aht10Humidity = 0;

bool sendAht10(uint8_t command, uint8_t argument) {
    Wire.beginTransmission(AHT10_ADDR);
    Wire.write(command);
    Wire.write(argument);
    Wire.write(uint8_t(0));
    return Wire.endTransmission() == 0;
}

void processAht10() {
    const unsigned long now = millis();
    if (int32_t(now - aht10NextMs) < 0) {
        return;
    }

    switch (aht10State) {
        case AHT10_INIT:
            if (sendAht10(0xE1, 0x08)) {
                aht10State = AHT10_TRIGGER;
                aht10NextMs = now + 20;
                return;
            }
            break;
        case AHT10_TRIGGER:
            if (sendAht10(0xAC, 0x33)) {
                aht10State = AHT10_READ;
                aht10NextMs = now + 100;
                return;
            }
            break;
        case AHT10_READ:
            if (Wire.requestFrom(AHT10_ADDR, uint8_t(6)) == 6) {
                uint8_t data[6];
                for (uint8_t& value : data) {
                    value = Wire.read();
                }
                // Bit 7 = ocupado, bit 3 = calibrado.
                if ((data[0] & 0x88) == 0x08) {
                    const uint32_t humidity = (uint32_t(data[1]) << 12) |
                                              (uint32_t(data[2]) << 4) | (data[3] >> 4);
                    const uint32_t temperature = (uint32_t(data[3] & 0x0F) << 16) |
                                                 (uint32_t(data[4]) << 8) | data[5];
                    aht10Humidity = humidity * (100.0f / 1048576.0f);
                    aht10Temperature = temperature * (200.0f / 1048576.0f) - 50.0f;
                    aht10Valid = true;
                    if (!aht10BootStatus) aht10BootStatus = "ok";
                    aht10State = AHT10_TRIGGER;
                    aht10NextMs = now + AHT10_INTERVAL_MS;
                    if (screen == SCR_FLAME || screen == SCR_CLIMATE_IDLE) displayDirty = true;
                    return;
                }
            }
            break;
    }

    if (aht10Valid && (screen == SCR_FLAME || screen == SCR_CLIMATE_IDLE)) displayDirty = true;
    aht10Valid = false;
    if (!aht10BootStatus) aht10BootStatus = "no_valid_reading";
    aht10State = AHT10_INIT;
    aht10NextMs = now + AHT10_INTERVAL_MS;
}

// Destello temporal en el LED de la puerta (acceso, error, guardado)
void ledFlash(uint32_t color, unsigned long ms) {
    flashColor = color;
    flashUntil = millis() + ms;
}

// Enciende el interior un rato al entrar (si esta apagado)
void ledWelcome() {
    welcomeUntil = millis() + WELCOME_MS;
}

// Escala un color 0..255 (para respiracion y parpadeos)
uint32_t scaleColor(uint32_t c, uint8_t k) {
    uint8_t r = ((c >> 16) & 0xFF) * k / 255;
    uint8_t g = ((c >> 8)  & 0xFF) * k / 255;
    uint8_t b = (c & 0xFF) * k / 255;
    return COLOR(r, g, b);
}

// Onda triangular 0..255 con el periodo indicado
uint8_t breathe(unsigned long periodMs) {
    unsigned long t = millis() % periodMs;
    unsigned long half = periodMs / 2;
    unsigned long v = t < half ? t : periodMs - t;
    return 20 + (uint8_t)(v * 235 / half);
}

// Color de una luz de iluminacion (interior / atras)
constexpr uint8_t savedRgbSlot(uint8_t led) {
    // La EEPROM conserva los colores en el orden interior, puerta, trasero.
    return led == LED_DOOR ? 1 : led == LED_BACK ? 2 : 0;
}


uint32_t lightColor(uint8_t mode, uint16_t hueOffset, uint8_t led) {

    switch (mode) {
        case LIGHT_WHITE:   return C_WHITE;
        case LIGHT_WARM:    return C_WARM;
        case LIGHT_RGB:     return settings.ledRgb[savedRgbSlot(led)];
        case LIGHT_RAINBOW:
            return pixels.gamma32(pixels.ColorHSV(rainbowHue + hueOffset));
        default:            return C_OFF;
    }
}

// Indicador de la puerta
uint32_t doorLedColor() {

    // Vigilancia: siempre visible, aunque el LED este en OFF
    if (secState == SEC_ARMING) {
        return (millis() / 500) % 2 ? C_RED : C_OFF;       // parpadeo lento
    }

    if (secState == SEC_ENTRY) {
        return (millis() / 150) % 2 ? C_ORANGE : C_OFF;    // parpadeo rapido
    }

    if (settings.ledDoor == DOORLED_OFF && lightsOverride != LIGHTS_FORCE_ON) {
        return C_OFF;
    }

    // Aviso de un evento (acceso, error, guardado)
    if ((long)(flashUntil - millis()) > 0) {
        // Los errores (rojo) parpadean rapido
        bool on = flashColor != C_RED || (millis() / 120) % 2 == 0;
        return on ? flashColor : C_OFF;
    }

    // Esperando tarjeta: azul claro respirando
    if (screen == SCR_ENROLL) {
        return scaleColor(C_CYAN, breathe(1200));
    }

    if (lightsOverride == LIGHTS_FORCE_ON ||
        (lightsOverride == LIGHTS_NORMAL && settings.ledDoor == DOORLED_ON)) {
        return C_WHITE;
    }

    // Armada: rojo respirando
    if (secState == SEC_ARMED && !doorOpen) {
        return scaleColor(C_RED, breathe(3000));
    }

    if (lightsOverride == LIGHTS_FORCE_OFF) {
        return C_OFF;
    }

    if (settings.ledDoor == DOORLED_NIGHT) {
        return ldrDark ? C_WARM : C_OFF;
    }

    if (settings.ledDoor == DOORLED_RGB) {
        return settings.ledRgb[savedRgbSlot(LED_DOOR)];
    }

    // AUTO: verde abierta, azul respirando cerrada
    return doorOpen ? C_GREEN : scaleColor(C_BLUE, breathe(3000));
}

struct SerialDiagnostic {
    unsigned long started = 0;
    unsigned long duration = 0;
    bool fromUart = false;

    bool active(unsigned long now) {
        if (now - started >= duration) duration = 0;
        return duration != 0;
    }
};

SerialDiagnostic serialLedTest;
SerialDiagnostic serialOledTest;
constexpr size_t OLED_MESSAGE_LENGTH = 60;
char serialOledMessage[OLED_MESSAGE_LENGTH + 1] = {};
bool serialOledNeedsRedraw = false;
uint8_t serialLedIndex = LED_INSIDE;

void processLeds() {

    if (millis() - ledFrameTs < LED_FRAME_MS) {
        return;
    }

    ledFrameTs = millis();

    // Alarma de fuego: los 3 LED a maximo brillo, rojo/naranja alternado
    if (alarmActive) {

        ldrProbe = LdrProbe::Idle;
        pixels.setBrightness(255);

        bool phase = (millis() / 150) % 2;

        for (int i = 0; i < NEO_COUNT; i++) {
            pixels.setPixelColor(i, ((i + phase) % 2) ? C_RED : C_ORANGE);
        }

        pixels.show();
        return;
    }

    // Intruso: los 3 LED rojo/azul alternado (tipo patrulla)
    if (secState == SEC_ALARM) {

        ldrProbe = LdrProbe::Idle;
        pixels.setBrightness(255);

        bool phase = (millis() / 200) % 2;

        for (int i = 0; i < NEO_COUNT; i++) {
            pixels.setPixelColor(i, ((i + phase) % 2) ? C_RED : C_BLUE);
        }

        pixels.show();
        return;
    }

    static bool assemblyLedActive = false;
    const bool usbTest = serialLedTest.active(ledFrameTs);
    if (usbTest || screen == SCR_LED_TEST) {
        ldrProbe = LdrProbe::Idle;
        const uint32_t colors[] = { C_RED, C_GREEN, C_BLUE };
        const unsigned long phaseTime = usbTest ? ledFrameTs - serialLedTest.started : ledFrameTs;
        const uint8_t led = usbTest ? serialLedIndex : ledTestIndex;
        pixels.setBrightness(128);
        pixels.clear();
        pixels.setPixelColor(led, colors[(phaseTime / 400) % 3]);
        pixels.show();
        if (assemblyTest) assemblyLedActive = true;
        ldrLastLedTestFrame = ledFrameTs;
        ldrWaitingAfterLedTest = true;
        return;
    }
    if (assemblyTest) {
        if (assemblyLedActive) {
            pixels.clear();
            pixels.show();
            assemblyLedActive = false;
        }
        return;
    }

    pixels.setBrightness(LED_BRIGHT_LEVELS[settings.ledBright]);

    rainbowHue += 256;

    // Interior: si esta apagado, luz calida de bienvenida tras un acceso
    uint8_t inside = settings.ledInside;

    if (inside == LIGHT_OFF && (long)(welcomeUntil - millis()) > 0) {
        inside = LIGHT_WARM;
    }

    pixels.setPixelColor(LED_DOOR,  doorLedColor());
    pixels.setPixelColor(LED_INSIDE, lightColor(inside, 0, LED_INSIDE));
    if (lightsOverride != LIGHTS_NORMAL) {
        const uint32_t color = lightsOverride == LIGHTS_FORCE_ON ? C_WHITE : C_OFF;
        pixels.setPixelColor(LED_INSIDE, color);
        pixels.setPixelColor(LED_BACK, color);
    } else {
        const uint8_t back = settings.ledBack == LIGHT_AUTO
                           ? (ldrDark ? LIGHT_WARM : LIGHT_OFF)
                           : settings.ledBack;
        pixels.setPixelColor(LED_BACK, lightColor(back, 21845, LED_BACK));
    }

    // Encender de puerta a atrás y apagar en sentido inverso.
    if (seqActive) {
        const unsigned long step = (ledFrameTs - seqStart) / SEQ_STEP_MS;
        if (step >= NEO_COUNT || !seqZones) {
            seqActive = false;
        } else {
            for (uint8_t i = 0; i < NEO_COUNT; ++i) {
                const uint8_t led = LED_SEQUENCE_ORDER[i];
                if (!(seqZones & (1U << led)) || (led == LED_DOOR && secState != SEC_OFF)) continue;

                if (seqTurnOn && i > step) {
                    pixels.setPixelColor(led, C_OFF);
                } else if (!seqTurnOn && step < static_cast<unsigned long>(NEO_COUNT - 1 - i)) {
                    pixels.setPixelColor(led, seqPreviousColors[led]);
                }
            }
        }
    }

    // Evitar que las luces exteriores alteren la calibracion.
    if (screen == SCR_LDR_CAL) {
        pixels.setPixelColor(LED_BACK, C_OFF);
        if (secState == SEC_OFF) {
            pixels.setPixelColor(LED_DOOR, C_OFF);
        }
    }
    litZones = (pixels.getPixelColor(LED_INSIDE) ? 1U : 0U) |
               (pixels.getPixelColor(LED_DOOR) ? 2U : 0U) |
               (pixels.getPixelColor(LED_BACK) ? 4U : 0U);
    ldrLampFrameLit = litZones != 0;
    if (ldrProbe != LdrProbe::Idle && canProbeAmbientLight()) {
        pixels.clear();
        if (ldrProbe == LdrProbe::Requested) {
            ldrProbeTs = ledFrameTs;
            ldrProbe = LdrProbe::LampsOff;
        }
    }
    pixels.show();
}

// =====================================
// VIGILANCIA
// =====================================
unsigned long secTs = 0;        // inicio de la cuenta atras actual
int secLastShown = -1;          // ultimo segundo mostrado / pitido
unsigned long secBlinkTs = 0;
bool secBlink = false;

int secRemaining(unsigned long totalSeconds) {
    long r = (long)(totalSeconds * 1000) - (long)(millis() - secTs);
    return r > 0 ? (r + 999) / 1000 : 0;
}

void securityArm() {
    secState = SEC_ARMING;
    secTs = millis();
    secLastShown = -1;
    goScreen(SCR_SECURITY);
    serialLog.println("Vigilancia: armando, sal de la casa");
}

void securityDisarm() {
    SecState prev = secState;
    secState = SEC_OFF;

    // Apagar la sirena de intruso (la de fuego, si hay, se queda)
    if (prev == SEC_ALARM && !alarmActive) {
        stopMelody();
    }

    serialLog.println("Vigilancia: desarmada");
}

void startIntrusion() {

    secState = SEC_ALARM;
    serialLog.println("!!! ALARMA: INTRUSO !!!");

    // Si hay fuego, esa alarma tiene prioridad en pantalla y sonido
    if (!alarmActive) {
        playMelody(MELODY(MEL_INTRUDER), true, true);
        goScreen(SCR_SECURITY);
    }
}

void processSecurity() {

    // Cuentas atras de la vigilancia
    switch (secState) {

        case SEC_ARMING: {
            int r = secRemaining(ARM_DELAY_S);
            if (r != secLastShown) {
                secLastShown = r;
                if (r > 0) playMelody(MELODY(MEL_BEEP), true);
                if (screen == SCR_SECURITY) displayDirty = true;
            }
            if (r == 0) {
                secState = SEC_ARMED;
                playMelody(MELODY(MEL_SAVED), true);
                serialLog.println("Vigilancia: ARMADA");
                if (screen == SCR_SECURITY) goScreen(SCR_MENU);
            }
            break;
        }

        case SEC_ENTRY: {
            int r = secRemaining(ENTRY_DELAY_S);
            if (r != secLastShown) {
                secLastShown = r;
                if (r > 0) playMelody(MELODY(MEL_BEEP2), true);
                if (screen == SCR_SECURITY) displayDirty = true;
            }
            if (r == 0) {
                startIntrusion();
            }
            break;
        }

        case SEC_ALARM:
            if (screen == SCR_SECURITY && millis() - secBlinkTs >= 400) {
                secBlinkTs = millis();
                secBlink = !secBlink;
                displayDirty = true;
            }
            break;

        default:
            break;
    }
}

// =====================================
// SENSOR DE LLUVIA
// =====================================
bool rainRaw = false;           // lectura actual
bool rainDetected = false;      // lectura filtrada
unsigned long rainChangeTs = 0;

bool readRain() {
    return digitalRead(RAIN_PIN) == RAIN_ACTIVE;
}

void onRainStart() {

    if (settings.rainOff) {
        return;
    }

    // Con fuego la puerta se queda abierta para evacuar
    if (alarmActive) {
        return;
    }

    bool closed = false;

    if (doorOpen) {
        closeDoor();
        closed = true;
        serialLog.println("Lluvia: puerta cerrada");
    }

    // No tapar la pantalla de movimiento / intruso
    if (secState == SEC_ENTRY || secState == SEC_ALARM) {
        return;
    }

    Screen back = (screen == SCR_RESULT) ? returnScreen : screen;

    showResult(true, "LLUVIA", "DETECTADA",
               closed ? "Puerta cerrada" : "Puerta ya cerrada",
               back, 3000);

    resultShowUid = false;
    playMelody(MELODY(MEL_RAIN));
}

void processRain() {

    bool raw = readRain();

    if (raw != rainRaw) {
        rainRaw = raw;
        rainChangeTs = millis();
        if (screen == SCR_FLAME) displayDirty = true;
    }

    unsigned long stable = millis() - rainChangeTs;

    if (!rainDetected && rainRaw && stable >= RAIN_CONFIRM_MS) {
        rainDetected = true;
        serialLog.println("Lluvia: detectada");
        onRainStart();
        if (screen == SCR_FLAME) displayDirty = true;
    }

    if (rainDetected && !rainRaw && stable >= RAIN_CLEAR_MS) {
        rainDetected = false;
        serialLog.println("Lluvia: paro");
        if (screen == SCR_FLAME) displayDirty = true;
    }
}

// =====================================
// BOTON TACTIL: TIMBRE
// =====================================
bool touchRaw = false;          // lectura actual
bool touchStable = false;       // lectura filtrada
unsigned long touchChangeTs = 0;
unsigned long lastRingTs = 0;
unsigned long ringCount = 0;
bool hasRung = false;

void ringDoorbell() {

    // Con fuego o intruso las alarmas tienen prioridad
    if (alarmActive || secState == SEC_ENTRY || secState == SEC_ALARM) {
        return;
    }

    // No repetir mientras dure el enfriamiento
    if (hasRung && millis() - lastRingTs < DOORBELL_COOLDOWN_MS) {
        return;
    }

    if (screen == SCR_CLIMATE_IDLE) goScreen(SCR_MENU);
    hasRung = true;
    lastRingTs = millis();
    ringCount++;

    serialLog.println("Timbre: ding-dong");

    Screen back = (screen == SCR_RESULT) ? returnScreen : screen;

    showResult(true, "TIMBRE", "DING DONG", "Alguien en la puerta",
               back, 3000);
    resultShowUid = false;

    // El timbre suena aunque el sonido de la interfaz este apagado
    switch (settings.doorbellTone) {
        case 1: playMelody(MELODY(MEL_DOORBELL_SHORT), true); break;
        case 2: playMelody(MELODY(MEL_DOORBELL_SOFT), true); break;
        default: playMelody(MELODY(MEL_DOORBELL), true); break;
    }

    // LED de la puerta en blanco mientras suena
    ledFlash(C_WHITE, 2000);
}

void processTouch() {

    bool raw = digitalRead(TOUCH_PIN) == TOUCH_ACTIVE;

    if (raw != touchRaw) {
        touchRaw = raw;
        touchChangeTs = millis();
    }

    if (touchStable != touchRaw &&
        millis() - touchChangeTs >= TOUCH_DEBOUNCE_MS) {

        touchStable = touchRaw;

        if (screen == SCR_FLAME) {
            displayDirty = true;
        }

        if (touchStable) {
            ringDoorbell();
        }
    }
}

// =====================================
// LAS 3 LUCES A LA VEZ
// =====================================
void enableExteriorAuto() {
    settings.ledDoor = DOORLED_NIGHT;
    settings.ledBack = LIGHT_AUTO;
    exteriorPauseActive = false;
    lightsOverride = LIGHTS_NORMAL;
    saveSettings();
}

bool anyLightOn() {
    if (lightsOverride != LIGHTS_NORMAL) {
        return lightsOverride == LIGHTS_FORCE_ON;
    }
    return settings.ledDoor == DOORLED_ON ||
           (settings.ledDoor == DOORLED_NIGHT && ldrDark) ||
           (settings.ledDoor == DOORLED_RGB && settings.ledRgb[savedRgbSlot(LED_DOOR)] != C_OFF) ||
           lightColor(settings.ledInside, 0, LED_INSIDE) != C_OFF ||
           (settings.ledBack == LIGHT_AUTO ? ldrDark :
            lightColor(settings.ledBack, 21845, LED_BACK) != C_OFF);
}

// Con el fotoresistor activo, la orden manual dura hasta el cambio de luz.
void toggleAllLights() {

    exteriorPauseActive = false;
    bool turnOn = !anyLightOn();
    const bool temporary = settings.ledDoor == DOORLED_NIGHT || settings.ledBack == LIGHT_AUTO;

    if (temporary) {
        lightsOverride = turnOn ? LIGHTS_FORCE_ON : LIGHTS_FORCE_OFF;
    } else if (turnOn) {
        settings.ledDoor   = DOORLED_ON;
        settings.ledInside = LIGHT_WHITE;
        settings.ledBack   = LIGHT_WHITE;
    } else {
        settings.ledDoor   = DOORLED_AUTO;
        settings.ledInside = LIGHT_OFF;
        settings.ledBack   = LIGHT_OFF;
    }

    welcomeUntil = 0;
    if (!temporary) saveSettings();

    serialLog.println(turnOn ? "Luces: las 3 encendidas" : "Luces: las 3 apagadas");

    Screen back = (screen == SCR_RESULT) ? returnScreen : screen;

    showResult(true, "LUCES", turnOn ? "ENCENDIDAS" : "APAGADAS",
               temporary ? "Hasta cambio de luz" : "Mantener: cambiar", back, 1200);

    resultShowUid = false;

    // Arrancar la secuencia (sin el destello de "guardado" en la puerta)
    flashUntil = 0;
    for (uint8_t led = 0; led < NEO_COUNT; ++led) {
        seqPreviousColors[led] = pixels.getPixelColor(led);
    }
    seqZones = (1U << NEO_COUNT) - 1;
    seqActive = true;
    seqTurnOn = turnOn;
    seqStart = millis();

    // Un tono por LED, al ritmo de la secuencia
    if (turnOn) {
        playMelody(MELODY(MEL_SEQ_ON));
    } else {
        playMelody(MELODY(MEL_SEQ_OFF));
    }
}

// =====================================
// TARJETAS: CRUD
// =====================================
void uidToText(const uint8_t* uid, uint8_t len, char* buf, size_t size) {

    buf[0] = '\0';

    for (uint8_t i = 0; i < len && (size_t)(i * 2 + 2) < size; i++) {
        snprintf(buf + i * 2, size - i * 2, "%02X", (unsigned int)uid[i]);
    }
}

int findCard(const uint8_t* uid, uint8_t len) {

    for (int i = 0; i < settings.cardCount; i++) {

        if (settings.cards[i].len == len &&
            memcmp(settings.cards[i].uid, uid, len) == 0) {
            return i;
        }
    }

    return -1;
}

int enabledCount() {

    int n = 0;

    for (int i = 0; i < settings.cardCount; i++) {
        if (settings.cards[i].enabled) {
            n++;
        }
    }

    return n;
}

// Create
int addCardWithOptions(const uint8_t* uid, uint8_t len, const char* name, bool enabled) {

    if (settings.cardCount >= MAX_CARDS) {
        return -1;
    }

    int i = settings.cardCount++;
    Card& c = settings.cards[i];

    memset(&c, 0, sizeof(c));
    c.len = len;
    memcpy(c.uid, uid, len);
    c.enabled = enabled;

    if (name) {
        strcpy(c.name, name);
        saveSettings();
        return i;
    }

    // Primer nombre TARJn que no este en uso
    char candidate[NAME_LEN + 1];

    for (int n = 1; n <= MAX_CARDS + 1; n++) {

        defaultName(candidate, n);

        bool used = false;

        for (int j = 0; j < i; j++) {
            if (strcmp(settings.cards[j].name, candidate) == 0) {
                used = true;
                break;
            }
        }

        if (!used) {
            break;
        }
    }

    strcpy(c.name, candidate);

    saveSettings();

    return i;
}

int addCard(const uint8_t* uid, uint8_t len) {
    return addCardWithOptions(uid, len, nullptr, true);
}

// Update (UID)
void replaceCard(int i, const uint8_t* uid, uint8_t len) {

    Card& c = settings.cards[i];

    memset(c.uid, 0, sizeof(c.uid));
    c.len = len;
    memcpy(c.uid, uid, len);

    saveSettings();
}

// Delete
void deleteCard(int i) {

    for (int j = i; j < settings.cardCount - 1; j++) {
        settings.cards[j] = settings.cards[j + 1];
    }

    settings.cardCount--;
    memset(&settings.cards[settings.cardCount], 0, sizeof(Card));

    saveSettings();
}

void deleteAllCards() {

    settings.cardCount = 0;
    memset(settings.cards, 0, sizeof(settings.cards));

    saveSettings();
}

// =====================================
// INTERRUPCION DEL ENCODER
// =====================================
void encoderISR() {

    uint8_t currentState =
        (digitalRead(ENC_CLK) << 1) |
         digitalRead(ENC_DT);

    uint8_t index =
        (encoderState << 2) | currentState;

    encoderDelta += encoderTable[index];

    encoderState = currentState;
}

// =====================================
// OLED: ELEMENTOS COMUNES
// =====================================
void drawHeader(const char* title) {

    display.clearDisplay();
    display.setTextSize(1);
    display.setTextColor(SSD1306_WHITE);

    display.setCursor(0, 0);
    display.print(title);

    // Indicador de sonido
    display.setCursor(116, 0);
    display.print(settings.soundOn ? "))" : "x");

    display.drawLine(0, 10, 127, 10, SSD1306_WHITE);
}

void drawFooter(const char* text) {

    display.drawLine(0, 52, 127, 52, SSD1306_WHITE);
    display.setCursor(0, 56);
    display.print(text);
}

void printCentered(const char* text, int y, int size) {

    int w = strlen(text) * 6 * size;

    display.setTextSize(size);
    display.setCursor(max(0, (128 - w) / 2), y);
    display.print(text);
    display.setTextSize(1);
}

void drawList(const char* title, ListView& v, int count,
              LabelFn label, const char* footer) {

    drawHeader(title);

    if (v.index >= count) v.index = count - 1;
    if (v.index < 0)      v.index = 0;

    // Ajustar ventana de desplazamiento
    if (v.index < v.top) {
        v.top = v.index;
    }

    if (v.index >= v.top + LIST_VISIBLE) {
        v.top = v.index - LIST_VISIBLE + 1;
    }

    if (v.top > max(0, count - LIST_VISIBLE)) {
        v.top = max(0, count - LIST_VISIBLE);
    }

    char text[22];

    for (int row = 0; row < LIST_VISIBLE; row++) {

        int item = v.top + row;

        if (item >= count) {
            break;
        }

        int y = 14 + row * 12;

        label(item, text, sizeof(text));

        if (item == v.index) {
            display.fillRect(0, y - 2, 122, 11, SSD1306_WHITE);
            display.setTextColor(SSD1306_BLACK);
            display.setCursor(2, y);
            display.print("> ");
        } else {
            display.setTextColor(SSD1306_WHITE);
            display.setCursor(2, y);
            display.print("  ");
        }

        display.print(text);
    }

    display.setTextColor(SSD1306_WHITE);

    // Barra de desplazamiento
    if (count > LIST_VISIBLE) {

        int barH = max(4, (36 * LIST_VISIBLE) / count);
        int barY = 12 + (36 - barH) * v.index / (count - 1);

        display.drawFastVLine(125, 12, 38, SSD1306_WHITE);
        display.fillRect(124, barY, 3, barH, SSD1306_WHITE);
    }

    drawFooter(footer);

    display.display();
}

// =====================================
// ETIQUETAS DE LAS LISTAS
// =====================================
void mainLabel(int item, char* buf, size_t size) {

    switch (item) {
        case M_OPEN:  snprintf(buf, size, "Abrir puerta");  break;
        case M_CLOSE: snprintf(buf, size, "Cerrar puerta"); break;
        case M_CARDS: snprintf(buf, size, "Tarjetas (%u)", settings.cardCount); break;
        case M_LAST:  snprintf(buf, size, "Ultimo acceso"); break;
        case M_SECURITY: {
            const char* st[] = { "OFF", "...", "ON", "!!", "!!" };
            snprintf(buf, size, "Vigilancia: %s", st[secState]);
            break;
        }
        case M_LDR_CAL:
            snprintf(buf, size, "Calibrar luces");
            break;
        case M_FLAME_VIEW:
            snprintf(buf, size, "Ver sensores");
            break;
        case M_RAIN:
            snprintf(buf, size, "Aviso lluvia: %s",
                     settings.rainOff ? "OFF" : "ON");
            break;
        case M_FLAME_ALARM:
            snprintf(buf, size, "Alarma fuego: %s",
                     settings.flameOff ? "OFF" : "ON");
            break;
        case M_FAN:
            if (fanCurrent != fanTarget) {
                // En rampa: flecha de subida/bajada y porcentaje actual
                snprintf(buf, size, "Ventilador %c %d%%",
                         fanTarget > fanCurrent ? '^' : 'v', fanPercent());
            } else if (fanCurrent > 0) {
                snprintf(buf, size, "Ventilador: ON %d%%", fanPercent());
            } else {
                snprintf(buf, size, "Ventilador: OFF");
            }
            break;
        case M_FAN_SPEED:
            snprintf(buf, size, "Vel. vent.: %u%%", settings.fanSpeed);
            break;
        case M_LED_DOOR:
            snprintf(buf, size, "Puerta: %s", DOORLED_NAMES[settings.ledDoor]);
            break;
        case M_LED_INSIDE:
            snprintf(buf, size, "Interior: %s", LIGHT_NAMES[settings.ledInside]);
            break;
        case M_LED_BACK:
            snprintf(buf, size, "Atras: %s", LIGHT_NAMES[settings.ledBack]);
            break;
        case M_LED_EXTERIOR_AUTO:
            snprintf(buf, size, "Activar luz AUTO");
            break;
        case M_LED_BRIGHT:
            snprintf(buf, size, "Brillo: %u%%",
                     LED_BRIGHT_PCT[settings.ledBright]);
            break;
        case M_LED_ALL:
            snprintf(buf, size, anyLightOn() ? "3 luces: apagar"
                                             : "3 luces: encender");
            break;
        case M_LED_TEST:
            snprintf(buf, size, "Probar LEDs");
            break;
        case M_TIME:
            snprintf(buf, size, "Apertura: %u s", settings.openSeconds);
            break;
        case M_SOUND:
            snprintf(buf, size, "Sonido: %s",
                     settings.soundOn ? "ON" : "OFF");
            break;
        case M_TEST:  snprintf(buf, size, "Probar buzzer"); break;
        default:      buf[0] = '\0';                        break;
    }
}

void cardsLabel(int item, char* buf, size_t size) {

    int n = settings.cardCount;

    if (item < n) {
        const Card& c = settings.cards[item];
        snprintf(buf, size, "%-8s %s", c.name, c.enabled ? "ON" : "OFF");
    } else if (item == n) {
        snprintf(buf, size, "+ Agregar");
    } else if (item == n + 1) {
        snprintf(buf, size, "x Borrar todas");
    } else {
        snprintf(buf, size, "< Volver");
    }
}

void actionsLabel(int item, char* buf, size_t size) {

    const Card& c = settings.cards[selectedCard];

    switch (item) {
        case A_INFO:    snprintf(buf, size, "Ver detalle");     break;
        case A_RENAME:  snprintf(buf, size, "Renombrar");       break;
        case A_TOGGLE:
            snprintf(buf, size, c.enabled ? "Desactivar" : "Activar");
            break;
        case A_REPLACE: snprintf(buf, size, "Reemplazar tarj."); break;
        case A_DELETE:  snprintf(buf, size, "Eliminar");        break;
        case A_BACK:    snprintf(buf, size, "< Volver");        break;
        default:        buf[0] = '\0';                          break;
    }
}

// =====================================
// PANTALLAS
// =====================================
void drawMenu() {

    char footer[22];

    const char* state = doorOpen ? "ABIERTA" : "CERRADA";

    if (secState == SEC_ARMED) {
        state = "VIGILANDO";
    }

    snprintf(footer, sizeof(footer), "%s  Tarj:%u/%u",
             state, settings.cardCount, MAX_CARDS);

    drawList("UNIT Smart Home", mainList, MENU_COUNT, mainLabel, footer);
}

void drawCards() {

    char footer[22];

    snprintf(footer, sizeof(footer), "Total %u/%u  Activas %d",
             settings.cardCount, MAX_CARDS, enabledCount());

    drawList("Tarjetas", cardsList, cardsListCount(), cardsLabel, footer);
}

void drawCardActions() {

    const Card& c = settings.cards[selectedCard];

    char uid[2 * MAX_UID_LEN + 1];
    uidToText(c.uid, c.len, uid, sizeof(uid));

    drawList(c.name, actionsList, ACTION_COUNT, actionsLabel, uid);
}

void drawCardInfo() {

    const Card& c = settings.cards[selectedCard];

    char uid[2 * MAX_UID_LEN + 1];
    uidToText(c.uid, c.len, uid, sizeof(uid));

    drawHeader("Detalle tarjeta");

    display.setCursor(0, 14);
    display.print("Pos:    ");
    display.print(selectedCard + 1);
    display.print("/");
    display.print(settings.cardCount);

    display.setCursor(0, 24);
    display.print("Nombre: ");
    display.print(c.name);

    display.setCursor(0, 34);
    display.print("UID: ");
    display.print(uid);

    display.setCursor(0, 44);
    display.print("Estado: ");
    display.print(c.enabled ? "ACTIVA" : "DESACTIVADA");

    drawFooter("Pulsa para volver");

    display.display();
}

void drawEditName() {

    drawHeader("Renombrar");

    // Letras (tamano 2: 12 px por caracter)
    display.setTextSize(2);

    for (int i = 0; i < NAME_LEN; i++) {

        int x = 16 + i * 12;

        display.setCursor(x, 15);
        display.print(nameBuf[i] == ' ' ? '.' : nameBuf[i]);

        if (i == namePos) {
            display.fillRect(x, 31, 10, 2, SSD1306_WHITE);
        }
    }

    display.setTextSize(1);

    // Boton GUARDAR / EDITAR
    const char* btn = nameSave ? "GUARDAR" : "EDITAR";
    int w = strlen(btn) * 6 + 8;
    int x = (128 - w) / 2;

    if (namePos == NAME_LEN) {
        display.fillRect(x, 37, w, 11, SSD1306_WHITE);
        display.setTextColor(SSD1306_BLACK);
    } else {
        display.drawRect(x, 37, w, 11, SSD1306_WHITE);
    }

    display.setCursor(x + 4, 39);
    display.print(btn);
    display.setTextColor(SSD1306_WHITE);

    drawFooter(namePos < NAME_LEN ? "Gira:letra Pulsa:sig"
                                  : "Gira:opcion Pulsa:ok");

    display.display();
}

void drawEnroll() {

    drawHeader(enrollTarget < 0 ? "Agregar tarjeta" : "Reemplazar");

    display.setCursor(0, 16);

    if (enrollTarget < 0) {
        display.println("Acerca la tarjeta");
        display.println("nueva al lector...");
    } else {
        display.print("Nueva para ");
        display.println(settings.cards[enrollTarget].name);
        display.println("Acerca la tarjeta...");
    }

    long remaining = (long)(screenDeadline - millis());
    int seconds = remaining > 0 ? (remaining + 999) / 1000 : 0;

    display.setCursor(0, 38);
    display.print("Tiempo: ");
    display.print(seconds);
    display.print(" s");

    drawFooter("Pulsa para cancelar");

    display.display();

    lastShownSecond = seconds;
}

void drawConfirm() {

    if (confirmAction == CONF_DELETE_ALL) {

        drawHeader("Borrar todas");

        display.setCursor(0, 16);
        display.print("Borrar las ");
        display.print(settings.cardCount);
        display.print(" tarjetas?");

    } else {

        drawHeader("Eliminar tarjeta");

        display.setCursor(0, 16);
        display.print("Eliminar ");
        display.print(settings.cards[selectedCard].name);
        display.print("?");
    }

    const char* opts[2] = { "NO", "SI" };

    for (int i = 0; i < 2; i++) {

        int x = 20 + i * 56;
        bool selected = (i == 1) == confirmYes;

        if (selected) {
            display.fillRect(x - 4, 30, 32, 13, SSD1306_WHITE);
            display.setTextColor(SSD1306_BLACK);
        } else {
            display.drawRect(x - 4, 30, 32, 13, SSD1306_WHITE);
            display.setTextColor(SSD1306_WHITE);
        }

        display.setCursor(x + 6, 33);
        display.print(opts[i]);
    }

    display.setTextColor(SSD1306_WHITE);

    drawFooter("Gira y pulsa");

    display.display();
}

void drawResult() {

    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);

    if (!resultOk) {
        // Marco doble para resaltar el error
        display.drawRect(0, 0, 128, 64, SSD1306_WHITE);
        display.drawRect(1, 1, 126, 62, SSD1306_WHITE);
    }

    printCentered(resultLine1, 6, 2);
    printCentered(resultLine2, 24, 2);

    if (resultShowUid) {
        display.setCursor(6, 44);
        display.print("UID ");
        display.print(lastUID);
    }

    display.setCursor(6, 54);
    display.print(resultDetail);

    display.display();
}

void drawLast() {

    drawHeader("Ultimo acceso");

    display.setCursor(0, 14);
    display.print("UID: ");
    display.print(lastUID);

    display.setCursor(0, 24);
    display.print("Nombre: ");
    display.print(lastName);

    display.setCursor(0, 34);
    display.print("Res: ");

    switch (lastResult) {
        case ACC_GRANTED: display.print("PERMITIDO"); break;
        case ACC_DENIED:  display.print("DENEGADO");  break;
        default:          display.print("--");        break;
    }

    drawFooter("Pulsa para volver");

    display.display();
}

// Imprime un valor; si esta activo lo muestra en negativo para resaltarlo
void printState(int x, int y, const char* text, bool active) {

    int w = strlen(text) * 6 + 2;

    if (active) {
        display.fillRect(x - 1, y - 1, w, 9, SSD1306_WHITE);
        display.setTextColor(SSD1306_BLACK);
    }

    display.setCursor(x, y);
    display.print(text);
    display.setTextColor(SSD1306_WHITE);
}

void drawLightCalibration() {
    drawHeader("Calibrar luces");
    display.setCursor(0, 15);
    display.print(ldrCaptureDark ? "Cubre el sensor" : "Ilumina el sensor");
    display.setCursor(0, 30);
    display.print("Lectura A0: ");
    display.print(ldrReading);
    if (ldrCaptureDark) {
        display.setCursor(0, 41);
        display.print("Claro medido: ");
        display.print(ldrDaySample);
    }
    drawFooter(ldrCaptureDark ? "Pulsa: guardar" : "Pulsa: medir claro");
    display.display();
}

void drawClimateIdle() {
    drawHeader("Temperatura");
    if (aht10Valid) {
        display.setTextSize(2);
        display.setCursor(8, 17);
        display.print(aht10Temperature, 1);
        display.print(" C");
        display.setTextSize(1);
        display.setCursor(8, 40);
        display.print("Humedad ");
        display.print(aht10Humidity, 1);
        display.print(" %");
    } else {
        printCentered("AHT10: sin lectura", 28, 1);
    }
    drawFooter("Gira o pulsa: menu");
    display.display();
}

void drawFlame() {

    drawHeader("Sensores");

    // Flama (D7)
    display.setCursor(0, 12);
    display.print("Flama  D7:");
    printState(64, 12, flameRaw ? "FUEGO" : "normal", flameRaw);

    // Fotoresistor (A0)
    char light[22];
    const bool doorAuto = settings.ledDoor == DOORLED_NIGHT;
    const bool backAuto = settings.ledBack == LIGHT_AUTO;
    const char* mode = lightsOverride != LIGHTS_NORMAL ? "TEMP" :
                       doorAuto && backAuto ? "AUTO" :
                       doorAuto || backAuto ? "MIX" : "MAN";
    snprintf(light, sizeof(light), "A0:%4u %s %s",
             static_cast<unsigned>(ldrReading), ldrDark ? "OSCURO" : "CLARO", mode);
    display.setCursor(0, 20);
    display.print(light);

    // Lluvia (D8)
    display.setCursor(0, 28);
    display.print("Lluvia D8:");
    printState(64, 28, rainRaw ? "MOJADO" : "seco", rainRaw);

    // Boton tactil (A5) y total de timbres
    display.setCursor(0, 36);
    display.print("Toque:");
    printState(36, 36, touchStable ? "SI" : "NO", touchStable);
    display.setCursor(54, 36);
    display.print("T:");
    display.print(ringCount);

    display.setCursor(0, 44);
    if (aht10Valid) {
        display.print(aht10Temperature, 1);
        display.print(" C  ");
        display.print(aht10Humidity, 1);
        display.print(" %HR");
    } else {
        display.print("AHT10: sin lectura");
    }

    drawFooter("Pulsa para volver");

    display.display();
}

void drawSecurity() {

    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);

    char line[22];

    switch (secState) {

        case SEC_ARMING:
            drawHeader("Vigilancia");
            printCentered("ARMANDO", 16, 2);
            snprintf(line, sizeof(line), "Sal de la casa: %d s",
                     secRemaining(ARM_DELAY_S));
            display.setCursor(4, 38);
            display.print(line);
            drawFooter("Pulsa: cancelar");
            break;

        case SEC_ENTRY:
            display.drawRect(0, 0, 128, 64, SSD1306_WHITE);
            display.drawRect(1, 1, 126, 62, SSD1306_WHITE);
            printCentered("MOVIMIENTO", 6, 2);
            display.setCursor(10, 28);
            display.print("Pasa tu tarjeta");
            snprintf(line, sizeof(line), "Alarma en %d s",
                     secRemaining(ENTRY_DELAY_S));
            printCentered(line, 42, 1);
            break;

        case SEC_ALARM: {
            // Fondo parpadeante como en la alarma de fuego
            uint16_t fg = secBlink ? SSD1306_BLACK : SSD1306_WHITE;

            if (secBlink) {
                display.fillRect(0, 0, 128, 64, SSD1306_WHITE);
            } else {
                display.drawRect(0, 0, 128, 64, SSD1306_WHITE);
                display.drawRect(1, 1, 126, 62, SSD1306_WHITE);
            }

            display.setTextColor(fg);
            printCentered("INTRUSO", 8, 2);
            display.setCursor(10, 32);
            display.print("Pasa una tarjeta");
            display.setCursor(10, 44);
            display.print("para desactivar");
            display.setTextColor(SSD1306_WHITE);
            break;
        }

        default:
            drawHeader("Vigilancia");
            printCentered(secState == SEC_ARMED ? "ARMADA" : "APAGADA", 20, 2);
            drawFooter("Pulsa para volver");
            break;
    }

    display.display();
}

void drawAlarm() {

    display.clearDisplay();

    // Fondo parpadeante
    uint16_t fg = alarmBlink ? SSD1306_BLACK : SSD1306_WHITE;

    if (alarmBlink) {
        display.fillRect(0, 0, 128, 64, SSD1306_WHITE);
    } else {
        display.drawRect(0, 0, 128, 64, SSD1306_WHITE);
        display.drawRect(1, 1, 126, 62, SSD1306_WHITE);
    }

    display.setTextColor(fg);

    printCentered("! FUEGO !", 6, 2);

    display.setCursor(8, 26);
    display.print("Puerta ABIERTA");
    display.setCursor(8, 36);
    display.print("Ventilador ON");

    display.setCursor(8, 50);
    display.print(alarmSilenced ? "Sirena silenciada"
                                : "Pulsa: silenciar");

    display.setTextColor(SSD1306_WHITE);

    display.display();
}

void drawLedTest() {

    drawHeader("Probar LEDs");

    display.setTextSize(2);
    display.setCursor(4, 16);
    display.print("LED ");
    display.print(ledTestIndex);
    display.setTextSize(1);

    display.setCursor(4, 36);
    display.print(ledTestIndex == LED_DOOR ? "Puerta" :
                  ledTestIndex == LED_INSIDE ? "Interior" : "Atras");
    display.print(" (R/G/B)");

    // Marcadores 0 1 2
    for (int i = 0; i < NEO_COUNT; i++) {
        int x = 92 + i * 12;
        if (i == ledTestIndex) {
            display.fillRect(x, 18, 9, 9, SSD1306_WHITE);
        } else {
            display.drawRect(x, 18, 9, 9, SSD1306_WHITE);
        }
    }

    drawFooter("Gira:LED Pulsa:salir");

    display.display();
}

void drawFanSpeed() {

    drawHeader("Vel. ventilador");

    display.setTextSize(2);
    display.setCursor(34, 16);
    display.print(fanSpeedEdit);
    display.print(" %");
    display.setTextSize(1);

    int w = map(fanSpeedEdit, 0, 100, 0, 124);
    display.drawRect(2, 36, 124, 6, SSD1306_WHITE);
    display.fillRect(2, 36, w, 6, SSD1306_WHITE);

    // Estado real del motor (sigue la rampa en vivo)
    display.setCursor(2, 44);
    if (fanTarget > 0 || fanCurrent > 0) {
        display.print("Motor: ");
        display.print(fanPercent());
        display.print(" %");
    } else {
        display.print("Motor apagado");
    }

    drawFooter("Gira y pulsa: guardar");

    display.display();
}

void drawEditTime() {

    drawHeader("Tiempo apertura");

    display.setTextSize(2);
    display.setCursor(40, 22);
    display.print(editSeconds);
    display.print(" s");
    display.setTextSize(1);

    int w = map(editSeconds, OPEN_TIME_MIN, OPEN_TIME_MAX, 4, 124);
    display.drawRect(2, 42, 124, 6, SSD1306_WHITE);
    display.fillRect(2, 42, w, 6, SSD1306_WHITE);

    drawFooter("Gira y pulsa: guardar");

    display.display();
}

// =====================================
// ACCIONES DE LOS MENUS
// =====================================
void startEnroll(int target) {

    if (target < 0 && settings.cardCount >= MAX_CARDS) {
        strcpy(lastUID, "--");
        showResult(false, "MEMORIA", "LLENA", "Elimina una tarjeta", SCR_CARDS);
        return;
    }

    enrollTarget = target;
    playMelody(MELODY(MEL_SELECT));
    goScreen(SCR_ENROLL, ENROLL_TIMEOUT);
}

void startRename() {

    memset(nameBuf, ' ', NAME_LEN);
    nameBuf[NAME_LEN] = '\0';

    const char* name = settings.cards[selectedCard].name;
    memcpy(nameBuf, name, min((int)strlen(name), NAME_LEN));

    namePos = 0;
    nameSave = true;

    playMelody(MELODY(MEL_SELECT));
    goScreen(SCR_EDIT_NAME);
}

void saveName() {

    // Quitar espacios finales
    int end = NAME_LEN;
    while (end > 0 && nameBuf[end - 1] == ' ') {
        end--;
    }

    Card& c = settings.cards[selectedCard];

    if (end == 0) {
        defaultName(c.name, selectedCard + 1);
    } else {
        memcpy(c.name, nameBuf, end);
        c.name[end] = '\0';
    }

    saveSettings();

    serialLog.print("Tarjeta renombrada: ");
    serialLog.println(c.name);

    playMelody(MELODY(MEL_SAVED));
    goScreen(SCR_CARD_ACTIONS);
}

void executeMenuItem(int item) {

    switch (item) {

        case M_OPEN:
            // Apertura manual permanente
            openDoor(false);
            playMelody(MELODY(MEL_GRANTED));
            ledFlash(C_GREEN, 1000);
            break;

        case M_LED_DOOR:
            // AUTO -> ON -> OFF -> NOCHE -> RGB
            lightsOverride = LIGHTS_NORMAL;
            settings.ledDoor = (settings.ledDoor + 1) % DOORLED_COUNT;
            saveSettings();
            playMelody(MELODY(MEL_SELECT));
            break;

        case M_LED_INSIDE:
            // OFF -> BLANCO -> CALIDO -> ARCOIRIS -> RGB
            lightsOverride = LIGHTS_NORMAL;
            settings.ledInside = (settings.ledInside + 1) % LIGHT_COUNT;
            if (settings.ledInside == LIGHT_AUTO) settings.ledInside = LIGHT_RGB;
            welcomeUntil = 0;   // el usuario manda sobre la bienvenida
            saveSettings();
            playMelody(MELODY(MEL_SELECT));
            break;

        case M_LED_BACK:
            lightsOverride = LIGHTS_NORMAL;
            settings.ledBack = (settings.ledBack + 1) % LIGHT_COUNT;
            saveSettings();
            playMelody(MELODY(MEL_SELECT));
            break;

        case M_LED_BRIGHT:
            settings.ledBright = (settings.ledBright + 1) % 4;
            saveSettings();
            playMelody(MELODY(MEL_SELECT));
            break;

        case M_CLOSE:
            closeDoor();
            playMelody(MELODY(MEL_CLOSE));
            break;

        case M_CARDS:
            cardsList = {0, 0};
            playMelody(MELODY(MEL_SELECT));
            goScreen(SCR_CARDS);
            return;

        case M_LAST:
            playMelody(MELODY(MEL_SELECT));
            goScreen(SCR_LAST);
            return;

        case M_LDR_CAL:
            ldrCaptureDark = false;
            goScreen(SCR_LDR_CAL);
            return;

        case M_FLAME_VIEW:
            playMelody(MELODY(MEL_SELECT));
            goScreen(SCR_FLAME);
            return;

        case M_FLAME_ALARM:
            settings.flameOff = !settings.flameOff;
            saveSettings();
            serialLog.println(settings.flameOff ? "Alarma de fuego desactivada"
                                             : "Alarma de fuego activada");
            playMelody(MELODY(MEL_SELECT));
            break;

        case M_FAN:
            fanManual = !fanManual;
            setFan(fanManual || alarmActive);
            serialLog.println(fanManual ? "Ventilador: arranque suave"
                                     : "Ventilador: paro suave");
            playMelody(MELODY(MEL_SELECT));
            break;

        case M_SECURITY:
            if (secState == SEC_OFF) {

                playMelody(MELODY(MEL_SELECT));
                securityArm();

            } else {
                // Por seguridad solo se desarma con una tarjeta autorizada
                showResult(false, "USA TU", "TARJETA",
                           "para desarmar", SCR_MENU);
                resultShowUid = false;
            }
            return;

        case M_RAIN:
            settings.rainOff = !settings.rainOff;
            saveSettings();
            playMelody(MELODY(MEL_SELECT));
            break;

        case M_FAN_SPEED:
            fanSpeedEdit = settings.fanSpeed;
            playMelody(MELODY(MEL_SELECT));
            goScreen(SCR_FAN_SPEED);
            return;

        case M_LED_ALL:
            toggleAllLights();
            return;

        case M_LED_EXTERIOR_AUTO:
            enableExteriorAuto();
            showResult(true, "AUTO", "ACTIVO", "Puerta y atras", SCR_MENU);
            resultShowUid = false;
            return;

        case M_LED_TEST:
            ledTestIndex = 0;
            serialLog.println("Prueba LEDs: LED 0");
            playMelody(MELODY(MEL_SELECT));
            goScreen(SCR_LED_TEST);
            return;

        case M_TIME:
            editSeconds = settings.openSeconds;
            playMelody(MELODY(MEL_SELECT));
            goScreen(SCR_EDIT_TIME);
            return;

        case M_SOUND:
            settings.soundOn = !settings.soundOn;
            saveSettings();
            playMelody(MELODY(MEL_SELECT));
            break;

        case M_TEST:
            playMelody(MELODY(MEL_TEST), true);
            ledFlash(C_GREEN, 700);
            break;
    }

    displayDirty = true;
}

void executeMenu() {
    executeMenuItem(mainList.index);
}

void executeCards() {

    int n = settings.cardCount;
    int item = cardsList.index;

    if (item < n) {
        // Abrir acciones de la tarjeta
        selectedCard = item;
        actionsList = {0, 0};
        playMelody(MELODY(MEL_SELECT));
        goScreen(SCR_CARD_ACTIONS);

    } else if (item == n) {
        startEnroll(-1);

    } else if (item == n + 1) {

        if (n == 0) {
            strcpy(lastUID, "--");
            showResult(false, "SIN", "TARJETAS", "Nada que borrar", SCR_CARDS);
            return;
        }

        confirmAction = CONF_DELETE_ALL;
        confirmYes = false;
        playMelody(MELODY(MEL_SELECT));
        goScreen(SCR_CONFIRM);

    } else {
        playMelody(MELODY(MEL_CLOSE));
        goScreen(SCR_MENU);
    }
}

void executeAction() {

    Card& c = settings.cards[selectedCard];

    switch (actionsList.index) {

        case A_INFO:
            playMelody(MELODY(MEL_SELECT));
            goScreen(SCR_CARD_INFO);
            break;

        case A_RENAME:
            startRename();
            break;

        case A_TOGGLE:
            c.enabled = !c.enabled;
            saveSettings();
            serialLog.print(c.name);
            serialLog.println(c.enabled ? " activada" : " desactivada");
            if (c.enabled) {
                playMelody(MELODY(MEL_SAVED));
            } else {
                playMelody(MELODY(MEL_CLOSE));
            }
            displayDirty = true;
            break;

        case A_REPLACE:
            startEnroll(selectedCard);
            break;

        case A_DELETE:
            confirmAction = CONF_DELETE_ONE;
            confirmYes = false;
            playMelody(MELODY(MEL_SELECT));
            goScreen(SCR_CONFIRM);
            break;

        case A_BACK:
            playMelody(MELODY(MEL_CLOSE));
            goScreen(SCR_CARDS);
            break;
    }
}

void executeConfirm() {

    if (!confirmYes) {
        playMelody(MELODY(MEL_CLOSE));
        goScreen(confirmAction == CONF_DELETE_ONE
                 ? SCR_CARD_ACTIONS : SCR_CARDS);
        return;
    }

    if (confirmAction == CONF_DELETE_ALL) {
        deleteAllCards();
        serialLog.println("Tarjetas borradas");
        cardsList = {0, 0};
    } else {
        serialLog.print("Tarjeta eliminada: ");
        serialLog.println(settings.cards[selectedCard].name);
        deleteCard(selectedCard);
        cardsList.index = min(selectedCard, cardsListCount() - 1);
    }

    selectedCard = -1;

    playMelody(MELODY(MEL_DELETE));
    goScreen(SCR_CARDS);
}

// =====================================
// PULSADOR SEGUN LA PANTALLA
// =====================================
void onPress() {

    switch (screen) {

        case SCR_MENU:         executeMenu();    break;
        case SCR_CARDS:        executeCards();   break;
        case SCR_CARD_ACTIONS: executeAction();  break;
        case SCR_CONFIRM:      executeConfirm(); break;

        case SCR_CARD_INFO:
            goScreen(SCR_CARD_ACTIONS);
            break;

        case SCR_EDIT_NAME:
            if (namePos < NAME_LEN) {
                namePos++;
                playMelody(MELODY(MEL_CLICK));
                displayDirty = true;
            } else if (nameSave) {
                saveName();
            } else {
                namePos = 0;
                nameSave = true;
                playMelody(MELODY(MEL_SELECT));
                displayDirty = true;
            }
            break;

        case SCR_ENROLL:
            playMelody(MELODY(MEL_CLOSE));
            goScreen(enrollTarget < 0 ? SCR_CARDS : SCR_CARD_ACTIONS);
            break;

        case SCR_RESULT:
            goScreen(returnScreen);
            break;

        case SCR_LDR_CAL: {
            sampleAmbientLight();
            if (!ldrCaptureDark) {
                ldrDaySample = ldrReading;
                ldrCaptureDark = true;
                displayDirty = true;
            } else {
                char readings[22];
                snprintf(readings, sizeof(readings), "A0 C:%u O:%u",
                         unsigned(ldrDaySample), unsigned(ldrReading));
                serialLog.println(readings);
                if (abs(int(ldrReading) - ldrDaySample) < LDR_MIN_SPAN) {
                    ldrCaptureDark = false;
                    showResult(false, "POCO", "CAMBIO", readings, SCR_LDR_CAL);
                } else {
                    settings.ldrDayReading = ldrDaySample;
                    settings.ldrNightReading = ldrReading;
                    settings.ldrCalMagic = LDR_CAL_MAGIC;
                    enableExteriorAuto();
                    sampleAmbientLight();
                    showResult(true, "AUTO", "ACTIVO", readings, SCR_MENU);
                }
            }
            break;
        }

        case SCR_LAST:
        case SCR_FLAME:
        case SCR_LED_TEST:
            goScreen(SCR_MENU);
            break;

        case SCR_ALARM:
            if (!alarmSilenced) {
                alarmSilenced = true;
                stopMelody();
                serialLog.println("Sirena silenciada");
                displayDirty = true;
            }
            break;

        case SCR_EDIT_TIME:
            settings.openSeconds = editSeconds;
            saveSettings();
            playMelody(MELODY(MEL_SAVED));
            goScreen(SCR_MENU);
            break;

        case SCR_SECURITY:
            if (secState == SEC_ARMING) {
                // Cancelar antes de que quede armada
                secState = SEC_OFF;
                playMelody(MELODY(MEL_CLOSE));
                serialLog.println("Vigilancia: cancelada");
                goScreen(SCR_MENU);
            } else if (secState == SEC_OFF || secState == SEC_ARMED) {
                goScreen(SCR_MENU);
            }
            // En movimiento / intruso solo la tarjeta desactiva
            break;

        case SCR_FAN_SPEED:
            settings.fanSpeed = fanSpeedEdit;
            saveSettings();
            serialLog.print("Velocidad ventilador guardada: ");
            serialLog.print(settings.fanSpeed);
            serialLog.println(" %");
            playMelody(MELODY(MEL_SAVED));
            goScreen(SCR_MENU);
            break;
    }
}

// =====================================
// GIRO DEL ENCODER SEGUN LA PANTALLA
// =====================================
void scrollList(ListView& v, int count, int dir) {
    v.index = (v.index + dir + count) % count;
}

void onRotate(int dir) {

    switch (screen) {

        case SCR_MENU:
            scrollList(mainList, MENU_COUNT, dir);
            break;

        case SCR_CARDS:
            scrollList(cardsList, cardsListCount(), dir);
            break;

        case SCR_CARD_ACTIONS:
            scrollList(actionsList, ACTION_COUNT, dir);
            break;

        case SCR_CONFIRM:
            confirmYes = !confirmYes;
            break;

        case SCR_EDIT_NAME:
            if (namePos < NAME_LEN) {
                const char* p = strchr(NAME_CHARSET, nameBuf[namePos]);
                int idx = p ? (p - NAME_CHARSET) : 0;
                idx = (idx + dir + CHARSET_LEN) % CHARSET_LEN;
                nameBuf[namePos] = NAME_CHARSET[idx];
            } else {
                nameSave = !nameSave;
            }
            break;

        case SCR_LED_TEST:
            ledTestIndex = (ledTestIndex + dir + NEO_COUNT) % NEO_COUNT;
            serialLog.print("Prueba LEDs: LED ");
            serialLog.println(ledTestIndex);
            break;

        case SCR_EDIT_TIME:
            editSeconds = constrain(
                editSeconds + dir, OPEN_TIME_MIN, OPEN_TIME_MAX
            );
            break;

        case SCR_FAN_SPEED:
            fanSpeedEdit = constrain(
                fanSpeedEdit + dir * FAN_SPEED_STEP,
                FAN_SPEED_MIN, FAN_SPEED_MAX
            );
            // Si el motor esta girando, ir al nuevo valor con rampa suave
            if (fanTarget > 0) {
                fanTarget = fanSpeedToPwm(fanSpeedEdit);
            }
            break;

        default:
            return;   // En otras pantallas el giro no hace nada
    }

    playMelody(MELODY(MEL_CLICK));
    displayDirty = true;
}

// =====================================
// PROCESAR ENCODER
// =====================================
void processEncoder() {

    noInterrupts();

    int32_t delta = encoderDelta;
    encoderDelta = 0;

    interrupts();

    if (delta != 0) {
        lastActivityMs = millis();
        if (screen == SCR_CLIMATE_IDLE) {
            goScreen(SCR_MENU);
            encoderAccumulator = 0;
            delta = 0;
        }
    }
    encoderAccumulator += delta;

    while (encoderAccumulator >= ENC_STEPS) {
        encoderAccumulator -= ENC_STEPS;
        onRotate(1);
    }

    while (encoderAccumulator <= -ENC_STEPS) {
        encoderAccumulator += ENC_STEPS;
        onRotate(-1);
    }

    // Antirrebote del pulsador
    bool currentButton = digitalRead(ENC_SW);

    if (currentButton != buttonRaw) {

        buttonRaw = currentButton;
        buttonTimestamp = millis();
    }

    if (millis() - buttonTimestamp >= 25) {

        if (buttonStable != buttonRaw) {

            buttonStable = buttonRaw;

            if (buttonStable == LOW) {
                // Se presiona: esperar para saber si es corta o larga
                pressStart = millis();
                longPressFired = false;
                lastActivityMs = pressStart;
                if (screen == SCR_CLIMATE_IDLE) {
                    goScreen(SCR_MENU);
                    longPressFired = true; // Consumir la pulsacion que despierta la pantalla.
                }

                // En la alarma se responde al instante (silenciar)
                if (screen == SCR_ALARM) {
                    longPressFired = true;
                    onPress();
                }

            } else if (!longPressFired) {
                // Se suelta antes del tiempo largo: pulsacion corta
                onPress();
            }
        }
    }

    // Pulsacion larga: salir de la calibracion o conmutar las 3 luces.
    if (buttonStable == LOW && !longPressFired &&
        millis() - pressStart >= LONG_PRESS_MS) {

        longPressFired = true;
        if (screen == SCR_LDR_CAL) {
            goScreen(SCR_MENU);
        } else {
            toggleAllLights();
        }
    }
}

// =====================================
// PROCESAR RFID
// =====================================
void processRFID() {

    if (!rfid.PICC_IsNewCardPresent()) {
        return;
    }

    if (!rfid.PICC_ReadCardSerial()) {
        return;
    }

    // Durante la alarma la puerta ya esta abierta: se ignoran tarjetas
    if (alarmActive) {
        rfid.PICC_HaltA();
        rfid.PCD_StopCrypto1();
        return;
    }

    if (screen == SCR_CLIMATE_IDLE) goScreen(SCR_MENU);
    uint8_t len = min((uint8_t)rfid.uid.size, (uint8_t)MAX_UID_LEN);
    uint8_t uid[MAX_UID_LEN];
    memcpy(uid, rfid.uid.uidByte, len);

    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();

    uidToText(uid, len, lastUID, sizeof(lastUID));

    serialLog.print("UID: ");
    serialLog.print(lastUID);

    int idx = findCard(uid, len);

    // ---- Registro: agregar o reemplazar ----
    if (screen == SCR_ENROLL) {

        Screen back = enrollTarget < 0 ? SCR_CARDS : SCR_CARD_ACTIONS;

        if (idx >= 0 && idx != enrollTarget) {
            serialLog.println(" -> ya registrada");
            char detail[22];
            snprintf(detail, sizeof(detail), "Es %s", settings.cards[idx].name);
            showResult(false, "YA", "REGISTRADA", detail, back);
            return;
        }

        if (enrollTarget < 0) {

            int i = addCard(uid, len);

            if (i < 0) {
                showResult(false, "MEMORIA", "LLENA", "Elimina una tarjeta", back);
                return;
            }

            serialLog.println(" -> agregada");
            cardsList.index = i;

            char detail[22];
            snprintf(detail, sizeof(detail), "Guardada como %s",
                     settings.cards[i].name);
            showResult(true, "TARJETA", "AGREGADA", detail, back);

        } else {

            replaceCard(enrollTarget, uid, len);

            serialLog.println(" -> reemplazada");
            showResult(true, "TARJETA", "CAMBIADA",
                       settings.cards[enrollTarget].name, back);
        }

        return;
    }

    // ---- Control de acceso ----
    // Al terminar el mensaje se vuelve a la pantalla en la que estaba
    Screen back = (screen == SCR_RESULT) ? returnScreen : screen;

    if (back == SCR_SECURITY) {
        back = SCR_MENU;
    }

    if (idx >= 0 && settings.cards[idx].enabled) {

        serialLog.print(" -> ACCESO PERMITIDO (");
        serialLog.print(settings.cards[idx].name);
        serialLog.println(")");

        snprintf(lastName, sizeof(lastName), "%s", settings.cards[idx].name);
        lastResult = ACC_GRANTED;

        // Una tarjeta valida tambien desarma la vigilancia
        bool wasArmed = (secState != SEC_OFF);

        if (wasArmed) {
            securityDisarm();
        }

        openDoor(true);

        showResult(true,
                   wasArmed ? "ALARMA" : "ACCESO",
                   wasArmed ? "DESARMADA" : "PERMITIDO",
                   "Hola", back,
                   (unsigned long)settings.openSeconds * 1000);

        // Sobrescribe la melodia y el destello de guardado por los de acceso
        playMelody(MELODY(MEL_GRANTED));
        ledFlash(C_GREEN, 1500);
        ledWelcome();

        snprintf(resultDetail, sizeof(resultDetail), "Hola %s",
                 settings.cards[idx].name);

    } else {

        const char* detail;

        if (idx >= 0) {
            detail = "Tarjeta desactivada";
            snprintf(lastName, sizeof(lastName), "%s", settings.cards[idx].name);
        } else if (settings.cardCount == 0) {
            detail = "Registra una tarjeta";
            strcpy(lastName, "--");
        } else {
            detail = "Tarjeta no valida";
            strcpy(lastName, "--");
        }

        serialLog.print(" -> ACCESO DENEGADO: ");
        serialLog.println(detail);

        lastResult = ACC_DENIED;

        showResult(false, "ACCESO", "DENEGADO", detail, back);
    }

    AccessEntry& entry = accessLog[accessLogNext];
    entry.timeMs = millis();
    strcpy(entry.uid, lastUID);
    strcpy(entry.name, lastName);
    entry.granted = lastResult == ACC_GRANTED;
    accessLogNext = (accessLogNext + 1) % ACCESS_LOG_SIZE;
    if (accessLogCount < ACCESS_LOG_SIZE) ++accessLogCount;
}

// =====================================
// CIERRE AUTOMATICO
// =====================================
void processDoor() {

    if (doorOpen && autoClose && !alarmActive) {

        unsigned long openTime =
            (unsigned long)settings.openSeconds * 1000;

        if (millis() - openTimestamp >= openTime) {
            if (closeDoor()) {
                playMelody(MELODY(MEL_CLOSE));
            } else {
                openTimestamp = millis();
            }
        }
    }
}

// =====================================
// TIEMPOS LIMITE DE PANTALLAS
// =====================================
void processScreen() {

    if (screenDeadline == 0) {
        return;
    }

    if ((long)(millis() - screenDeadline) >= 0) {

        if (screen == SCR_ENROLL) {
            serialLog.println("Registro: tiempo agotado");
            playMelody(MELODY(MEL_CLOSE));
            goScreen(enrollTarget < 0 ? SCR_CARDS : SCR_CARD_ACTIONS);
        } else if (screen == SCR_RESULT) {
            goScreen(returnScreen);
        } else {
            goScreen(SCR_MENU);
        }

        return;
    }

    // Refrescar cuenta regresiva del registro
    if (screen == SCR_ENROLL) {

        long remaining = (long)(screenDeadline - millis());
        int seconds = (remaining + 999) / 1000;

        if (seconds != lastShownSecond) {
            displayDirty = true;
        }
    }
}

// =====================================
// ACTUALIZAR OLED
// =====================================
void processDisplay() {
    static bool testVisible = false;
    if (serialOledTest.active(millis())) {
        if (!testVisible || serialOledNeedsRedraw) {
            display.clearDisplay();
            display.drawRect(0, 0, display.width(), display.height(), SSD1306_WHITE);
            display.setTextSize(1);
            display.setTextColor(SSD1306_WHITE);
            display.setCursor(8, 8);
            display.print(serialOledMessage[0] ? serialOledMessage : "PRUEBA OLED");
            display.display();
            serialOledNeedsRedraw = false;
            testVisible = true;
        }
        return;
    }
    if (testVisible) {
        testVisible = false;
        if (assemblyTest) {
            display.clearDisplay();
            display.display();
        }
        displayDirty = true;
    }
    if (assemblyTest) return;


    if (!displayDirty) {
        return;
    }

    displayDirty = false;

    // Si la tarjeta seleccionada ya no existe, volver a la lista
    bool needsCard = screen == SCR_CARD_ACTIONS ||
                     screen == SCR_CARD_INFO ||
                     screen == SCR_EDIT_NAME ||
                     (screen == SCR_CONFIRM && confirmAction == CONF_DELETE_ONE);

    if (needsCard &&
        (selectedCard < 0 || selectedCard >= settings.cardCount)) {
        screen = SCR_CARDS;
    }

    switch (screen) {
        case SCR_MENU:         drawMenu();        break;
        case SCR_CLIMATE_IDLE: drawClimateIdle(); break;
        case SCR_CARDS:        drawCards();       break;
        case SCR_CARD_ACTIONS: drawCardActions(); break;
        case SCR_CARD_INFO:    drawCardInfo();    break;
        case SCR_EDIT_NAME:    drawEditName();    break;
        case SCR_ENROLL:       drawEnroll();      break;
        case SCR_CONFIRM:      drawConfirm();     break;
        case SCR_RESULT:       drawResult();      break;
        case SCR_LAST:         drawLast();        break;
        case SCR_EDIT_TIME:    drawEditTime();    break;
        case SCR_FLAME:        drawFlame();       break;
        case SCR_LDR_CAL:      drawLightCalibration(); break;
        case SCR_ALARM:        drawAlarm();       break;
        case SCR_LED_TEST:     drawLedTest();     break;
        case SCR_FAN_SPEED:    drawFanSpeed();    break;
        case SCR_SECURITY:     drawSecurity();    break;
    }
}

// =====================================
// DIAGNOSTICO DE ARRANQUE
// =====================================
bool pcaBootOk = false;
bool oledBootOk = false;
uint8_t rfidBootVersion = 0;

void processSerialStatus(bool bootComplete) {
    if (usbSession->announced || (bootComplete && !aht10BootStatus)) return;
    usbSession->announced = true;

    const bool rfidResponded = rfidBootVersion != 0 && rfidBootVersion != 0xFF;
    char json[480];
    snprintf(json, sizeof(json),
             "{\"event\":\"startup\",\"firmware\":\"UNIT Smart Home\",\"status\":\"%s\","
             "\"cards\":%u,\"i2c\":{\"sda\":%u,\"scl\":%u,\"hz\":%lu},"
             "\"modules\":{\"oled\":\"%s\",\"pca9685\":\"%s\",\"aht10\":\"%s\","
             "\"rfid\":\"%s\",\"rfid_version\":\"0x%02X\"},"
             "\"configured\":[\"buzzer\",\"neopixel\",\"rain\",\"touch\",\"flame\",\"ldr\"%s]}",
             bootComplete ? "ready" : "halted",
             unsigned(settings.cardCount), unsigned(SDA_PIN), unsigned(SCL_PIN),
             static_cast<unsigned long>(I2C_FREQ),
             oledBootOk ? "ok" : "error", pcaBootOk ? "ok" : "i2c_error",
             aht10BootStatus ? aht10BootStatus : "not_checked",
             !bootComplete ? "not_checked" : rfidResponded ? "responding" : "no_response",
             unsigned(rfidBootVersion), bootComplete ? ",\"encoder\"" : "");
    usbSession->out.println(json);
}

// =====================================
// COMANDOS JSON POR USB SERIE
// =====================================
inline void beginSerialResponse(const SerialJsonRequest& request, const char* error = nullptr) {
    usbSession->out.print("{\"event\":\"response\",\"ok\":");
    usbSession->out.print(error ? "false" : "true");
    if (const auto* id = request.find("id")) {
        if (id->kind == JSON_UINT) {
            usbSession->out.print(",\"id\":");
            usbSession->out.print(id->number);
        }
    }
    if (const char* command = request.string("cmd")) {
        usbSession->out.print(",\"cmd\":");
        printJsonString(usbSession->out, command);
    }
    if (error) {
        usbSession->out.print(",\"error\":");
        printJsonString(usbSession->out, error);
    }
}

inline int serialOption(const char* text, const char* const* options, size_t count) {
    if (text) {
        for (size_t i = 0; i < count; ++i) {
            if (strcmp(text, options[i]) == 0) return i;
        }
    }
    return -1;
}

const char* const SERIAL_DOOR_MODES[] = { "indicator", "on", "off", "auto", "rgb" };
const char* const SERIAL_LIGHT_MODES[] = { "off", "white", "warm", "rainbow", "auto", "rgb" };
static_assert(sizeof(SERIAL_DOOR_MODES) / sizeof(*SERIAL_DOOR_MODES) == DOORLED_COUNT &&
              sizeof(SERIAL_LIGHT_MODES) / sizeof(*SERIAL_LIGHT_MODES) == LIGHT_COUNT,
              "Actualizar los modos de luz del protocolo");

inline void printSerialLdr() {
    usbSession->out.print("{\"raw\":");
    usbSession->out.print(ldrReading);
    usbSession->out.print(",\"dark\":");
    usbSession->out.print(ldrDark ? "true" : "false");
    const bool calibrated = hasLdrCalibration();
    usbSession->out.print(",\"calibrated\":");
    usbSession->out.print(calibrated ? "true" : "false");
    usbSession->out.print(",\"day\":");
    usbSession->out.print(calibrated ? settings.ldrDayReading : LDR_DAY_THRESHOLD);
    usbSession->out.print(",\"night\":");
    usbSession->out.print(calibrated ? settings.ldrNightReading : LDR_NIGHT_THRESHOLD);
    usbSession->out.print('}');
}

inline void reportSerialLdr() {
    const unsigned long now = millis();
    if (usbSession->ldrReported && usbSession->lastLdrDark == ldrDark &&
        (now - usbSession->lastLdrReport < 1000 || abs(int(ldrReading) - usbSession->lastLdrReading) < 8)) {
        return;
    }

    usbSession->out.print("{\"event\":\"ldr\",\"data\":");
    printSerialLdr();
    usbSession->out.println('}');
    usbSession->lastLdrReport = now;
    usbSession->lastLdrReading = ldrReading;
    usbSession->lastLdrDark = ldrDark;
    usbSession->ldrReported = true;
}

inline void printSerialRgb(uint8_t led) {
    char hex[8];
    snprintf(hex, sizeof(hex), "#%06lX", static_cast<unsigned long>(settings.ledRgb[savedRgbSlot(led)] & C_WHITE));
    printJsonString(usbSession->out, hex);
}

inline void printSerialFan() {
    usbSession->out.print("\"fan_pct\":");
    usbSession->out.print(fanPercent());
    usbSession->out.print(",\"fan_target_pct\":");
    usbSession->out.print((static_cast<unsigned long>(fanTarget) * 100 + 2047) / 4095);
    usbSession->out.print(",\"fan_speed_setting_pct\":");
    usbSession->out.print(settings.fanSpeed);
}

inline void printSerialSensors() {
    usbSession->out.print("{\"ldr\":");
    usbSession->out.print(ldrReading);
    usbSession->out.print(",\"dark\":");
    usbSession->out.print(ldrDark ? "true" : "false");
    usbSession->out.print(",\"temperature_c\":");
    if (aht10Valid) usbSession->out.print(aht10Temperature, 1);
    else usbSession->out.print("null");
    usbSession->out.print(",\"humidity_pct\":");
    if (aht10Valid) usbSession->out.print(aht10Humidity, 1);
    else usbSession->out.print("null");
    usbSession->out.print(",\"flame\":");
    usbSession->out.print(flameDetected ? "true" : "false");
    usbSession->out.print(",\"rain\":");
    usbSession->out.print(rainDetected ? "true" : "false");
    usbSession->out.print(",\"touch\":");
    usbSession->out.print(touchStable ? "true" : "false");
    usbSession->out.print(",\"door_open\":");
    usbSession->out.print(doorOpen ? "true" : "false");
    usbSession->out.print(",\"lamps\":");
    usbSession->out.print(litZones);
    usbSession->out.print(',');
    printSerialFan();
    usbSession->out.print('}');
}

constexpr unsigned long SERIAL_SENSOR_INTERVAL_MS = 1000;

inline void reportSerialSensors() {
    if (!usbSession->sensorStream) return;
    const unsigned long now = millis();
    const bool periodic = now - usbSession->lastSensorReport >= SERIAL_SENSOR_INTERVAL_MS;
    if (!periodic && touchStable == usbSession->lastTouch) return;

    if (periodic) usbSession->lastSensorReport = now;
    usbSession->lastTouch = touchStable;
    usbSession->out.print("{\"event\":\"sensors\",\"data\":");
    printSerialSensors();
    usbSession->out.println('}');
}

inline void printSerialStatus() {
    const char* const securityStates[] = { "off", "arming", "armed", "entry", "alarm" };
    usbSession->out.print(",\"data\":{\"firmware\":\"duino\",\"protocol\":2,\"uptime_ms\":");
    usbSession->out.print(millis());
    usbSession->out.print(",\"door_open\":");
    usbSession->out.print(doorOpen ? "true" : "false");
    usbSession->out.print(",\"open_seconds\":");
    usbSession->out.print(settings.openSeconds);
    usbSession->out.print(",\"security\":");
    printJsonString(usbSession->out, securityStates[secState]);
    usbSession->out.print(",\"fire_alarm\":");
    usbSession->out.print(alarmActive ? "true" : "false");
    usbSession->out.print(",\"rain\":");
    usbSession->out.print(rainDetected ? "true" : "false");
    usbSession->out.print(',');
    printSerialFan();
    usbSession->out.print(",\"door_auto_close\":");
    usbSession->out.print(autoClose ? "true" : "false");
    usbSession->out.print(",\"card_count\":");
    usbSession->out.print(settings.cardCount);
    usbSession->out.print(",\"sound_enabled\":");
    usbSession->out.print(settings.soundOn ? "true" : "false");
    usbSession->out.print(",\"doorbell\":");
    printJsonString(usbSession->out, DOORBELL_TONE_NAMES[settings.doorbellTone]);
    usbSession->out.print(",\"sensors\":");
    printSerialSensors();
    usbSession->out.print(",\"lights\":{\"door\":");
    printJsonString(usbSession->out, SERIAL_DOOR_MODES[settings.ledDoor]);
    usbSession->out.print(",\"inside\":");
    printJsonString(usbSession->out, SERIAL_LIGHT_MODES[settings.ledInside]);
    usbSession->out.print(",\"back\":");
    printJsonString(usbSession->out, SERIAL_LIGHT_MODES[settings.ledBack]);
    usbSession->out.print(",\"rgb\":{\"door\":");
    printSerialRgb(LED_DOOR);
    usbSession->out.print(",\"inside\":");
    printSerialRgb(LED_INSIDE);
    usbSession->out.print(",\"back\":");
    printSerialRgb(LED_BACK);
    usbSession->out.print('}');
    usbSession->out.print(",\"brightness_pct\":");
    usbSession->out.print(LED_BRIGHT_PCT[settings.ledBright]);
    usbSession->out.print(",\"override\":");
    printJsonString(usbSession->out, lightsOverride == LIGHTS_FORCE_ON ? "on" :
                            lightsOverride == LIGHTS_FORCE_OFF ? "off" : "none");
    usbSession->out.print("}}");
}

inline const char* setSerialLights(const SerialJsonRequest& request) {
    const char* target = request.string("target");
    const char* mode = request.string("mode");
    if (!target || !mode) return "invalid_target_or_mode";

    uint8_t zones;
    if (strcmp(target, "all") == 0) {
        if (strcmp(mode, "off") != 0) return "invalid_target_or_mode";
        settings.ledInside = LIGHT_OFF;
        enableExteriorAuto();
        // La pausa termina al cambiar la luz ambiente o después de tres segundos.
        lightsOverride = LIGHTS_FORCE_OFF;
        exteriorPauseActive = true;
        exteriorPauseStarted = millis();
        seqActive = false;
        seqZones = 0;
        welcomeUntil = 0;
        flashUntil = 0;
        serialLedTest.duration = 0;
        ldrProbe = LdrProbe::Idle;
        displayDirty = true;
        return nullptr;
    } else if (strcmp(target, "exterior") == 0) {
        zones = (1U << LED_DOOR) | (1U << LED_BACK);
        if (strcmp(mode, "auto") == 0) {
            enableExteriorAuto();
            seqZones &= ~zones;
            displayDirty = true;
            return nullptr;
        }
        if (strcmp(mode, "on") == 0) {
            settings.ledDoor = DOORLED_ON;
            settings.ledBack = LIGHT_WHITE;
        } else if (strcmp(mode, "off") == 0) {
            settings.ledDoor = DOORLED_OFF;
            settings.ledBack = LIGHT_OFF;
        } else {
            return "invalid_target_or_mode";
        }
    } else if (strcmp(target, "door") == 0) {
        const int value = serialOption(mode, SERIAL_DOOR_MODES, DOORLED_COUNT);
        if (value < 0) return "invalid_target_or_mode";
        settings.ledDoor = value;
        zones = 1U << LED_DOOR;
    } else if (strcmp(target, "inside") == 0 || strcmp(target, "back") == 0) {
        const bool inside = strcmp(target, "inside") == 0;
        const int value = serialOption(mode, SERIAL_LIGHT_MODES, LIGHT_COUNT);
        if (value < 0 || (inside && value == LIGHT_AUTO)) return "invalid_target_or_mode";
        zones = 1U << (inside ? LED_INSIDE : LED_BACK);
        if (inside) {
            settings.ledInside = value;
            welcomeUntil = 0;
        } else {
            settings.ledBack = value;
        }
    } else {
        return "invalid_target_or_mode";
    }
    lightsOverride = LIGHTS_NORMAL;
    seqZones &= ~zones;
    saveSettings();
    displayDirty = true;
    return nullptr;
}

inline const char* setSerialRgb(const SerialJsonRequest& request) {
    const char* target = request.string("target");
    if (!target) return "invalid_target";
    const bool all = strcmp(target, "all") == 0;
    const bool exterior = strcmp(target, "exterior") == 0;
    const bool door = all || exterior || strcmp(target, "door") == 0;
    const bool inside = all || strcmp(target, "inside") == 0;
    const bool back = all || exterior || strcmp(target, "back") == 0;
    if (!door && !inside && !back) return "invalid_target";

    const auto* r = request.find("r");
    const auto* g = request.find("g");
    const auto* b = request.find("b");
    if (!r || !g || !b || r->kind != JSON_UINT || g->kind != JSON_UINT ||
        b->kind != JSON_UINT || r->number > 255 || g->number > 255 || b->number > 255) {
        return "invalid_rgb";
    }

    const uint32_t color = COLOR(r->number, g->number, b->number);
    if (door) {
        settings.ledDoor = DOORLED_RGB;
        settings.ledRgb[savedRgbSlot(LED_DOOR)] = color;
        seqZones &= ~(1U << LED_DOOR);
    }
    if (inside) {
        settings.ledInside = LIGHT_RGB;
        settings.ledRgb[savedRgbSlot(LED_INSIDE)] = color;
        seqZones &= ~(1U << LED_INSIDE);
        welcomeUntil = 0;
    }
    if (back) {
        settings.ledBack = LIGHT_RGB;
        settings.ledRgb[savedRgbSlot(LED_BACK)] = color;
        seqZones &= ~(1U << LED_BACK);
    }
    lightsOverride = LIGHTS_NORMAL;
    saveSettings();
    displayDirty = true;
    return nullptr;
}

inline const char* setSerialDoor(const SerialJsonRequest& request) {
    const char* state = request.string("state");
    if (!state) return "invalid_door_state";
    const bool opening = strcmp(state, "open") == 0;
    if (!opening && strcmp(state, "closed") != 0) return "invalid_door_state";
    const auto* automatic = request.find("auto_close");
    if (automatic && (!opening || automatic->kind != JSON_BOOL)) return "invalid_auto_close";
    if (alarmActive) return "alarm_active";
    if (opening && secState != SEC_OFF) return "security_active";
    if (!pcaBootOk) return "pca9685_init_failed";
    const bool accepted = opening ? openDoor(!automatic || automatic->number) : closeDoor();
    if (!accepted) return "pca9685_no_response";
    lastActivityMs = millis();
    if (screen == SCR_CLIMATE_IDLE) goScreen(SCR_MENU);
    return nullptr;
}

inline const char* setSerialFan(const SerialJsonRequest& request) {
    const auto* enabled = request.find("enabled");
    const auto* speed = request.find("speed_pct");
    if (!enabled && !speed) return "missing_fan_setting";
    if (enabled && enabled->kind != JSON_BOOL) return "invalid_enabled";
    if (speed && (speed->kind != JSON_UINT ||
                  speed->number < FAN_SPEED_MIN || speed->number > FAN_SPEED_MAX)) {
        return "invalid_fan_speed";
    }
    if (alarmActive) return "alarm_active";
    const Screen current = screen == SCR_RESULT ? returnScreen : screen;
    if (current == SCR_FAN_SPEED) return "fan_editor_busy";
    if (!pcaBootOk) return "pca9685_init_failed";
    Wire.beginTransmission(PCA_ADDR);
    if (Wire.endTransmission() != 0) return "pca9685_no_response";

    if (speed) {
        settings.fanSpeed = speed->number;
        saveSettings();
    }
    if (enabled) fanManual = enabled->number;
    setFan(fanManual);
    displayDirty = true;
    lastActivityMs = millis();
    if (screen == SCR_CLIMATE_IDLE) goScreen(SCR_MENU);
    return nullptr;
}

inline const char* setSerialSound(const SerialJsonRequest& request) {
    const auto* enabled = request.find("enabled");
    const auto* doorbell = request.find("doorbell");
    if (!enabled && !doorbell) return "missing_sound_setting";
    if (enabled && enabled->kind != JSON_BOOL) return "invalid_enabled";
    const int profile = doorbell ? serialOption(request.string("doorbell"), DOORBELL_TONE_NAMES,
                                               DOORBELL_TONE_COUNT) : settings.doorbellTone;
    if (profile < 0) return "invalid_doorbell";
    if (enabled) settings.soundOn = enabled->number;
    settings.doorbellTone = profile;
    saveSettings();
    displayDirty = true;
    return nullptr;
}

inline const char* playSerialTone(const SerialJsonRequest& request) {
    const auto* hz = request.find("hz");
    const auto* ms = request.find("ms");
    if (!hz || hz->kind != JSON_UINT || hz->number < 100 || hz->number > 5000 ||
        !ms || ms->kind != JSON_UINT || ms->number < 20 || ms->number > 2000) {
        return "invalid_tone";
    }
    if (alarmActive || secState == SEC_ALARM || melodyLoop) return "alarm_active";
    static Note preview;
    preview = { uint16_t(hz->number), uint16_t(ms->number) };
    playMelody(&preview, 1, true);
    return nullptr;
}

inline int serialHexDigit(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    return -1;
}

inline uint8_t parseSerialUid(const char* text, uint8_t* uid) {
    if (!text) return 0;
    const size_t length = strlen(text);
    if (length != 8 && length != 14 && length != 20) return 0;
    for (size_t i = 0; i < length; i += 2) {
        const int high = serialHexDigit(text[i]);
        const int low = serialHexDigit(text[i + 1]);
        if (high < 0 || low < 0) return 0;
        uid[i / 2] = (high << 4) | low;
    }
    return length / 2;
}

inline bool validSerialCardName(const char* name) {
    if (!name || !name[0] || strlen(name) > NAME_LEN) return false;
    return strspn(name, NAME_CHARSET) == strlen(name);
}

inline bool serialCardEditorBusy() {
    const Screen current = screen == SCR_RESULT ? returnScreen : screen;
    return current == SCR_CARD_ACTIONS || current == SCR_CARD_INFO || current == SCR_EDIT_NAME ||
           current == SCR_ENROLL || current == SCR_CONFIRM;
}

inline const char* changeSerialCard(const SerialJsonRequest& request, const char* command) {
    if (serialCardEditorBusy()) return "card_editor_busy";

    uint8_t uid[MAX_UID_LEN];
    const uint8_t length = parseSerialUid(request.string("uid"), uid);
    if (!length) return "invalid_uid";
    const int index = findCard(uid, length);

    if (strcmp(command, "cards.delete") == 0) {
        if (index < 0) return "card_not_found";
        deleteCard(index);
        displayDirty = true;
        return nullptr;
    }

    const auto* enabled = request.find("enabled");
    const char* name = request.string("name");
    if (request.find("name") && !validSerialCardName(name)) return "invalid_name";
    if (enabled && enabled->kind != JSON_BOOL) return "invalid_enabled";

    if (strcmp(command, "cards.add") == 0) {
        if (index >= 0) return "uid_already_registered";
        if (addCardWithOptions(uid, length, name, !enabled || enabled->number) < 0) return "card_limit";
    } else {
        if (index < 0) return "card_not_found";
        const auto* replacement = request.find("new_uid");
        if (!name && !enabled && !replacement) return "missing_card_fields";
        Card card = settings.cards[index];
        if (replacement) {
            memset(card.uid, 0, sizeof(card.uid));
            card.len = parseSerialUid(request.string("new_uid"), card.uid);
            if (!card.len) return "invalid_new_uid";
            const int duplicate = findCard(card.uid, card.len);
            if (duplicate >= 0 && duplicate != index) return "uid_already_registered";
        }
        if (name) strcpy(card.name, name);
        if (enabled) card.enabled = enabled->number;
        settings.cards[index] = card;
        saveSettings();
    }
    displayDirty = true;
    return nullptr;
}

inline void printSerialCards() {
    usbSession->out.print(",\"data\":[");
    for (uint8_t i = 0; i < settings.cardCount; ++i) {
        const Card& card = settings.cards[i];
        char uid[2 * MAX_UID_LEN + 1];
        uidToText(card.uid, min(card.len, uint8_t(MAX_UID_LEN)), uid, sizeof(uid));
        if (i) usbSession->out.print(',');
        usbSession->out.print("{\"uid\":");
        printJsonString(usbSession->out, uid);
        usbSession->out.print(",\"name\":");
        printJsonString(usbSession->out, card.name);
        usbSession->out.print(",\"enabled\":");
        usbSession->out.print(card.enabled ? "true}" : "false}");
    }
    usbSession->out.print(']');
}

inline void printSerialAccessLog() {
    usbSession->out.print(",\"data\":[");
    for (uint8_t i = 0; i < accessLogCount; ++i) {
        const uint8_t index = (ACCESS_LOG_SIZE + accessLogNext - 1 - i) % ACCESS_LOG_SIZE;
        const auto& entry = accessLog[index];
        if (i) usbSession->out.print(',');
        usbSession->out.print("{\"uptime_ms\":");
        usbSession->out.print(entry.timeMs);
        usbSession->out.print(",\"uid\":");
        printJsonString(usbSession->out, entry.uid);
        usbSession->out.print(",\"name\":");
        printJsonString(usbSession->out, entry.name);
        usbSession->out.print(",\"granted\":");
        usbSession->out.print(entry.granted ? "true}" : "false}");
    }
    usbSession->out.print(']');
}

inline const char* setSerialAccess(const SerialJsonRequest& request) {
    const auto* seconds = request.find("open_seconds");
    if (!seconds || seconds->kind != JSON_UINT ||
        seconds->number < OPEN_TIME_MIN || seconds->number > OPEN_TIME_MAX) {
        return "invalid_open_seconds";
    }
    const Screen current = screen == SCR_RESULT ? returnScreen : screen;
    if (current == SCR_EDIT_TIME) return "access_editor_busy";
    settings.openSeconds = seconds->number;
    saveSettings();
    displayDirty = true;
    return nullptr;
}

inline const char* startSerialDiagnostic(const SerialJsonRequest& request, bool oled, bool message = false) {
    const auto* seconds = request.find("seconds");
    if (!seconds || seconds->kind != JSON_UINT || seconds->number < 1 || seconds->number > 30) {
        return "invalid_seconds";
    }
    if (alarmActive || secState == SEC_ALARM) return "alarm_active";
    if (oled) {
        const char* text = message ? request.string("text") : "";
        if (!text || (message && !*text) || strlen(text) > OLED_MESSAGE_LENGTH) return "invalid_oled_text";
        for (const char* character = text; *character; ++character) {
            if (*character < ' ' || *character > '~') return "invalid_oled_text";
        }
        Wire.beginTransmission(OLED_ADDR);
        if (Wire.endTransmission() != 0) return "oled_no_response";
        strcpy(serialOledMessage, text);
        serialOledNeedsRedraw = true;
    } else {
        const char* const targets[] = { "inside", "door", "back" };
        const uint8_t indices[] = { LED_INSIDE, LED_DOOR, LED_BACK };
        const int target = serialOption(request.string("target"), targets, 3);
        if (target < 0) return "invalid_target";
        serialLedIndex = indices[target];
    }
    SerialDiagnostic& test = oled ? serialOledTest : serialLedTest;
    test.started = millis();
    test.duration = seconds->number * 1000UL;
    test.fromUart = usbSession == &uartSession;
    return nullptr;
}

int assemblyServoAngle = -1;

void printAssemblyReadings() {
    static char lastUid[21]{};
    if (rfidBootVersion != 0 && rfidBootVersion != 0xFF &&
        rfid.PICC_IsNewCardPresent() && rfid.PICC_ReadCardSerial()) {
        for (uint8_t i = 0; i < rfid.uid.size && i < 10; ++i) {
            snprintf(lastUid + i * 2, sizeof(lastUid) - i * 2, "%02X", unsigned(rfid.uid.uidByte[i]));
        }
        rfid.PICC_HaltA();
    }
    noInterrupts();
    const int32_t turns = encoderDelta;
    interrupts();
    usbSession->out.print(",\"data\":");
    Wire.beginTransmission(PCA_ADDR);
    const bool pcaResponded = Wire.endTransmission() == 0;
    char readings[300];
    snprintf(readings, sizeof(readings),
        "{\"pca\":%s,\"pca_address\":\"0x%02X\",\"oled\":%s,\"rfid\":%s,\"uid\":\"%s\",\"encoder\":%ld,"
        "\"pressed\":%s,\"touch\":%s,\"rain\":%s,\"flame\":%s,\"ldr\":%u",
        pcaResponded ? "true" : "false", unsigned(PCA_ADDR), oledBootOk ? "true" : "false",
        rfidBootVersion != 0 && rfidBootVersion != 0xFF ? "true" : "false",
        lastUid, static_cast<long>(turns), digitalRead(ENC_SW) == LOW ? "true" : "false",
        digitalRead(TOUCH_PIN) == TOUCH_ACTIVE ? "true" : "false",
        readRain() ? "true" : "false", readFlame() ? "true" : "false", unsigned(analogRead(LDR_PIN)));
    usbSession->out.print(readings);
    usbSession->out.print(",\"servo_angle\":");
    if (assemblyServoAngle >= 0) usbSession->out.print(assemblyServoAngle);
    else usbSession->out.print("null");
    usbSession->out.print(",\"temperature_c\":");
    if (aht10Valid) usbSession->out.print(aht10Temperature, 1);
    else usbSession->out.print("null");
    usbSession->out.print(",\"humidity_pct\":");
    if (aht10Valid) usbSession->out.print(aht10Humidity, 1);
    else usbSession->out.print("null");
    usbSession->out.print('}');
}

void runAssemblyCommand(const SerialJsonRequest& request, const char* command) {
    if (strcmp(command, "assembly.get") == 0) {
        beginSerialResponse(request);
        printAssemblyReadings();
    } else if (strcmp(command, "assembly.servo") == 0) {
        const char* position = request.string("position");
        const bool open = position && strcmp(position, "open") == 0;
        const int angle = open ? DOOR_OPEN : DOOR_CLOSED;
        if (request.find("position") && !open && (!position || strcmp(position, "closed") != 0)) {
            beginSerialResponse(request, "invalid_servo_position");
        } else if (!pcaBootOk || !setServo(SERVO_CH, angle)) {
            beginSerialResponse(request, "pca9685_no_response");
        } else {
            assemblyServoAngle = angle;
            beginSerialResponse(request);
        }
    } else if (strcmp(command, "oled.test") == 0 || strcmp(command, "oled.message") == 0) {
        beginSerialResponse(request, oledBootOk
            ? startSerialDiagnostic(request, true, strcmp(command, "oled.message") == 0)
            : "oled_no_response");
    } else if (strcmp(command, "led.test") == 0) {
        beginSerialResponse(request, startSerialDiagnostic(request, false));
    } else if (strcmp(command, "sound.play") == 0) {
        beginSerialResponse(request, playSerialTone(request));
    } else {
        beginSerialResponse(request, "assembly_mode");
    }
    usbSession->out.println('}');
}

inline void runSerialCommand(char* line, bool bootComplete) {
    SerialJsonRequest request;
    if (!request.parse(line)) {
        usbSession->out.println("{\"event\":\"response\",\"ok\":false,\"error\":\"invalid_json\"}");
        return;
    }

    const char* command = request.string("cmd");
    if (command && usbSession == &serialSession && strcmp(command, "assembly.start") == 0) {
        if (!assemblyTest) {
            EEPROM.write(ASSEMBLY_MODE_ADDRESS, ASSEMBLY_MODE_ENABLED);
            if (!EEPROM.commit()) {
                EEPROM.write(ASSEMBLY_MODE_ADDRESS, 0);
                beginSerialResponse(request, "assembly_storage_error");
                usbSession->out.println('}');
                return;
            }
            assemblyTest = true;
            if (pcaBootOk) fanHardStop();
            stopMelody();
            alarmActive = false;
            secState = SEC_OFF;
            serialLedTest.duration = 0;
            serialOledTest.duration = 0;
            pixels.clear();
            pixels.show();
        }
        beginSerialResponse(request);
        usbSession->out.println('}');
        return;
    }
    if (command && usbSession == &serialSession && strcmp(command, "assembly.mode") == 0) {
        beginSerialResponse(request);
        usbSession->out.println(assemblyTest ? ",\"data\":{\"active\":true}}" : ",\"data\":{\"active\":false}}");
        return;
    }
    if (command && usbSession == &serialSession && strcmp(command, "assembly.finish") == 0) {
        const bool reboot = assemblyTest;
        if (reboot) {
            EEPROM.write(ASSEMBLY_MODE_ADDRESS, 0);
            if (!EEPROM.commit()) {
                EEPROM.write(ASSEMBLY_MODE_ADDRESS, ASSEMBLY_MODE_ENABLED);
                beginSerialResponse(request, "assembly_storage_error");
                usbSession->out.println('}');
                return;
            }
        }
        beginSerialResponse(request);
        usbSession->out.println(reboot ? ",\"data\":{\"rebooting\":true}}" : ",\"data\":{\"rebooting\":false}}");
        if (reboot) watchdog_reboot(0, 0, 500);
        return;
    }
    if (assemblyTest && command && usbSession == &serialSession) {
        runAssemblyCommand(request, command);
        return;
    }
    if (!command) {
        beginSerialResponse(request, "missing_cmd");
    } else if (strcmp(command, "system.reboot") == 0) {
        beginSerialResponse(request);
        usbSession->out.println('}');
        // Give USB time to send the response before resetting the chip.
        watchdog_reboot(0, 0, 500);
        return;
    } else if (strcmp(command, "serial.help") == 0) {
        beginSerialResponse(request);
        usbSession->out.print(
            ",\"data\":{\"baud\":115200,\"format\":\"JSON por linea (LF)\","
            "\"commands\":[\"status.get\",\"sensors.get\",\"sensors.stream\",\"ldr.get\",\"ldr.defaults\",\"door.set\","
            "\"fan.set\",\"lights.set\",\"lights.rgb\",\"oled.test\",\"oled.message\",\"led.test\",\"diagnostic.stop\","
            "\"sound.set\",\"sound.play\",\"cards.list\",\"cards.add\",\"cards.update\",\"cards.delete\","
            "\"access.log\",\"access.set\",\"serial.help\",\"system.reboot\"],"
            "\"uart\":{\"tx_gpio\":0,\"rx_gpio\":1,\"format\":\"8N1\",\"mirror\":\"usb_cdc\"}}");
    } else if (!bootComplete) {
        beginSerialResponse(request, "boot_halted");
    } else if (strcmp(command, "status.get") == 0) {
        beginSerialResponse(request);
        printSerialStatus();
    } else if (strcmp(command, "sensors.get") == 0) {
        beginSerialResponse(request);
        usbSession->out.print(",\"data\":");
        printSerialSensors();
    } else if (strcmp(command, "sensors.stream") == 0) {
        const auto* enabled = request.find("enabled");
        if (!enabled || enabled->kind != JSON_BOOL) {
            beginSerialResponse(request, "invalid_enabled");
        } else {
            if (enabled->number && !usbSession->sensorStream) {
                usbSession->lastTouch = touchStable;
                usbSession->lastSensorReport = millis() - SERIAL_SENSOR_INTERVAL_MS;
            }
            usbSession->sensorStream = enabled->number != 0;
            beginSerialResponse(request);
        }
    } else if (strcmp(command, "ldr.get") == 0 || strcmp(command, "ldr.defaults") == 0) {
        if (strcmp(command, "ldr.defaults") == 0) {
            defaultLdrSettings();
            enableExteriorAuto();
            seqZones &= ~((1U << LED_DOOR) | (1U << LED_BACK));
            processAmbientLight();
        }
        beginSerialResponse(request);
        usbSession->out.print(",\"data\":");
        printSerialLdr();
    } else if (strcmp(command, "cards.list") == 0) {
        beginSerialResponse(request);
        printSerialCards();
    } else if (strcmp(command, "access.log") == 0) {
        beginSerialResponse(request);
        printSerialAccessLog();
    } else if (strcmp(command, "oled.message") == 0) {
        beginSerialResponse(request, startSerialDiagnostic(request, true, true));
    } else if (strcmp(command, "led.test") == 0 || strcmp(command, "oled.test") == 0) {
        beginSerialResponse(request, startSerialDiagnostic(request, strcmp(command, "oled.test") == 0));
    } else if (strcmp(command, "diagnostic.stop") == 0) {
        serialLedTest.duration = 0;
        serialOledTest.duration = 0;
        beginSerialResponse(request);
    } else if (strcmp(command, "lights.set") == 0) {
        beginSerialResponse(request, setSerialLights(request));
    } else if (strcmp(command, "lights.rgb") == 0) {
        beginSerialResponse(request, setSerialRgb(request));
    } else if (strcmp(command, "door.set") == 0) {
        beginSerialResponse(request, setSerialDoor(request));
    } else if (strcmp(command, "fan.set") == 0) {
        const char* error = setSerialFan(request);
        beginSerialResponse(request, error);
        if (!error) {
            usbSession->out.print(",\"data\":{");
            printSerialFan();
            usbSession->out.print('}');
        }
    } else if (strcmp(command, "sound.set") == 0) {
        beginSerialResponse(request, setSerialSound(request));
    } else if (strcmp(command, "sound.play") == 0) {
        beginSerialResponse(request, playSerialTone(request));
    } else if (strcmp(command, "access.set") == 0) {
        beginSerialResponse(request, setSerialAccess(request));
    } else if (strcmp(command, "cards.add") == 0 || strcmp(command, "cards.update") == 0 ||
               strcmp(command, "cards.delete") == 0) {
        beginSerialResponse(request, changeSerialCard(request, command));
    } else {
        beginSerialResponse(request, "unknown_cmd");
    }
    usbSession->out.println('}');
}

inline void processSerialCommands(bool bootComplete) {
    auto& line = usbSession->line;
    auto& used = usbSession->used;
    auto& discarded = usbSession->discarded;

    // Limitar el trabajo por vuelta sin esperar a que llegue el fin de linea.
    for (uint8_t bytes = 0; bytes < 64 && usbSession->port.available() > 0; ++bytes) {
        const int c = usbSession->port.read();
        if (c < 0) break;
        if (c == '\n') {
            if (discarded) {
                usbSession->out.println("{\"event\":\"response\",\"ok\":false,\"error\":\"invalid_line\"}");
            } else if (used) {
                line[used] = '\0';
                if (strspn(line, " \t\r") != used) {
                    if (!assemblyTest && usbSession == &serialSession) {
                        uartOutput.print("{\"event\":\"command\",\"source\":\"usb_cdc\",\"line\":");
                        printJsonString(uartOutput, line);
                        uartOutput.println('}');
                    }
                    runSerialCommand(line, bootComplete);
                }
            }
            used = 0;
            discarded = false;
            return;
        }
        if (!discarded) {
            if (c == '\0' || used == sizeof(line) - 1) discarded = true;
            else line[used++] = c;
        }
    }
}

void serviceUsbSession(UsbSession& session, bool connected, bool bootComplete) {
    if (!connected) {
        session.announced = false;
        session.ldrReported = false;
        session.sensorStream = false;
        session.used = 0;
        session.discarded = false;
        return;
    }
    usbSession = &session;
    processSerialStatus(bootComplete);
    processSerialCommands(bootComplete);
    if (bootComplete) {
        reportSerialSensors();
        if (aht10BootStatus) reportSerialLdr();
    }
}

bool serviceUsb(bool bootComplete) {
    const bool serialConnected = Serial;
    serviceUsbSession(uartSession, true, bootComplete);
    serviceUsbSession(serialSession, serialConnected, bootComplete);
    uartOutput.drain();
#if defined(USE_TINYUSB)
    const bool webConnected = webUsb.connected();
    serviceUsbSession(webUsbSession, webConnected, bootComplete);
    webUsb.flush();
    return serialConnected || webConnected;
#else
    return serialConnected;
#endif
}

// =====================================
// SETUP
// =====================================
void setup() {

#if defined(USE_TINYUSB)
    if (!TinyUSBDevice.isInitialized()) TinyUSBDevice.begin(0);
#endif
    Serial1.setTX(0);
    Serial1.setRX(1);
    Serial1.setFIFOSize(256);
    Serial1.begin(115200);
    Serial.begin(115200);
#if defined(USE_TINYUSB)
    // TinyUSB may already have presented the CDC-only descriptor to the host.
    TinyUSBDevice.detach();
    webUsb.setStringDescriptor("UNIT Smart Home WebUSB");
    webUsb.begin();
    delay(20);
    TinyUSBDevice.attach();
#endif

    // Configuracion guardada
    loadSettings();

    // Buzzer
    pinMode(BUZZER_PIN, OUTPUT);
    digitalWrite(BUZZER_PIN, LOW);

    // NeoPixel
    pixels.begin();
    pixels.clear();
    pixels.show();

    // Lluvia
    pinMode(RAIN_PIN, INPUT);
    rainRaw = readRain();
    rainChangeTs = millis();

    // Boton tactil (timbre)
    pinMode(TOUCH_PIN, INPUT);

    // Sensor de flama
    pinMode(FLAME_PIN, INPUT);
    flameRaw = readFlame();
    flameChangeTs = millis();

    // Fotoresistor
    analogReadResolution(10);
    sampleAmbientLight();

    // I2C0
    Wire.setSDA(SDA_PIN);
    Wire.setSCL(SCL_PIN);
    Wire.begin();
    Wire.setClock(I2C_FREQ);

    // PCA9685
    pcaBootOk = pcaBegin();
    if (!assemblyTest) {
        closeDoor();
        fanHardStop();
    }

    // OLED
    Wire.beginTransmission(OLED_ADDR);
    const bool oledAcknowledged = Wire.endTransmission() == 0;
    oledBootOk = oledAcknowledged && display.begin(SSD1306_SWITCHCAPVCC, OLED_ADDR, true, false);

    // SPI0
    SPI.setRX(RFID_MISO);
    SPI.setTX(RFID_MOSI);
    SPI.setSCK(RFID_SCK);
    SPI.setCS(RFID_CS);
    SPI.begin();

    // RFID
    rfid.PCD_Init();

    rfid.PCD_SetAntennaGain(
        MFRC522::RxGain_max
    );
    rfidBootVersion = rfid.PCD_ReadRegister(MFRC522::VersionReg);

    // Encoder
    pinMode(ENC_CLK, INPUT_PULLUP);
    pinMode(ENC_DT, INPUT_PULLUP);
    pinMode(ENC_SW, INPUT_PULLUP);

    encoderState =
        (digitalRead(ENC_CLK) << 1) |
         digitalRead(ENC_DT);

    attachInterrupt(
        digitalPinToInterrupt(ENC_CLK),
        encoderISR,
        CHANGE
    );

    attachInterrupt(
        digitalPinToInterrupt(ENC_DT),
        encoderISR,
        CHANGE
    );

    if (assemblyTest) return;
    if (oledBootOk) drawMenu();
    displayDirty = false;

    playMelody(MELODY(MEL_START));
    lastActivityMs = millis();
}

// =====================================
// LOOP
// =====================================
void loop() {
    if (assemblyTest) {
        processBuzzer();
        processAht10();
        if (Serial) {
            usbSession = &serialSession;
            processSerialCommands(true);
        } else {
            serviceUsbSession(serialSession, false, true);
            serialLedTest.duration = 0;
            serialOledTest.duration = 0;
        }
        processLeds();
        if (oledBootOk) processDisplay();
        return;
    }

    processBuzzer();
    processFlame();
    processSecurity();
    processRain();
    processTouch();
    processAmbientLight();
    processAht10();
    const bool usbConnected = serviceUsb(true);
    processFan();
    processDoor();
    processEncoder();
    processRFID();
    processScreen();
    if (screen == SCR_MENU && !alarmActive && secState == SEC_OFF &&
        !doorOpen && fanCurrent == fanTarget && !seqActive &&
        buttonRaw == HIGH && buttonStable == HIGH &&
        millis() - lastActivityMs >= CLIMATE_IDLE_MS) {
        goScreen(SCR_CLIMATE_IDLE);
    }
    if (alarmActive || secState == SEC_ALARM) {
        serialLedTest.duration = 0;
        serialOledTest.duration = 0;
    } else if (!usbConnected) {
        if (!serialLedTest.fromUart) serialLedTest.duration = 0;
        if (!serialOledTest.fromUart) serialOledTest.duration = 0;
    }
    processLeds();
    if (oledBootOk) processDisplay();
}
