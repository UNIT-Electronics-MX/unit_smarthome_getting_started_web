#include <Wire.h>
#include <SPI.h>
#include <EEPROM.h>
#include <MFRC522.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <Adafruit_NeoPixel.h>

// Detectar protocolos IR conocidos sin interpretar ruido como un comando.
#define EXCLUDE_UNIVERSAL_PROTOCOLS
#include <IRremote.hpp>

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
// RECEPTOR IR HX1838 - Shield D9
// =====================================
#define IR_PIN 3

// =====================================
// NEOPIXEL WS2812 x3 - Shield A4 (cadena)
// =====================================
#define NEO_PIN    22
#define NEO_COUNT  3

// Posicion de cada LED en la cadena
#define LED_DOOR    0   // LED 0: puerta (indicador de acceso)
#define LED_INSIDE  1   // LED 1: interior
#define LED_BACK    2   // LED 2: parte de atras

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
    uint8_t  ledDoor;     // DoorLedMode (LED 0)
    uint8_t  ledBright;    // indice en LED_BRIGHT_LEVELS
    uint8_t  ledInside;    // LightMode   (LED 1)
    uint8_t  ledBack;      // LightMode   (LED 2)
    uint8_t  fanSpeed;     // % de velocidad del ventilador
    uint8_t  pirLightOff;  // campo reservado para conservar el formato EEPROM
    uint8_t  rainOff;      // 0 = cerrar la puerta al llover (por defecto)
};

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
    SCR_CARDS,         // lista de tarjetas (CRUD)
    SCR_CARD_ACTIONS,  // acciones sobre una tarjeta
    SCR_CARD_INFO,     // detalle de una tarjeta
    SCR_EDIT_NAME,     // renombrar tarjeta
    SCR_ENROLL,        // esperando tarjeta (nueva o reemplazo)
    SCR_CONFIRM,       // confirmar borrado
    SCR_RESULT,        // mensaje de resultado
    SCR_LAST,          // ultimo acceso
    SCR_EDIT_TIME,     // tiempo de apertura
    SCR_FLAME,         // lectura en vivo del sensor de flama
    SCR_IR,            // diagnostico del control NEC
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
    M_IR_VIEW,
    M_FLAME_ALARM,
    M_RAIN,
    M_FAN,
    M_FAN_SPEED,
    M_LED_DOOR,
    M_LED_INSIDE,
    M_LED_BACK,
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

// LED 0 (puerta): indicador de acceso
enum DoorLedMode {
    DOORLED_AUTO,    // azul cerrada, verde abierta + avisos de acceso
    DOORLED_ON,      // luz blanca fija + avisos de acceso
    DOORLED_OFF,     // apagado (la alarma de fuego si lo enciende)
    DOORLED_COUNT
};

// LED 1 (interior) y LED 2 (atras): iluminacion
enum LightMode {
    LIGHT_OFF,
    LIGHT_WHITE,
    LIGHT_WARM,
    LIGHT_RAINBOW,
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

void loadSettings() {

    EEPROM.begin(512);
    EEPROM.get(0, settings);

    if (settingsValid()) {

        // Campos agregados al final: en memorias anteriores pueden venir con basura
        bool fix = false;

        if (settings.flameOff > 1)                { settings.flameOff = 0;  fix = true; }
        if (settings.ledDoor >= DOORLED_COUNT)     { settings.ledDoor = 0;  fix = true; }
        if (settings.ledBright > 3)               { settings.ledBright = 1; fix = true; }
        if (settings.ledInside >= LIGHT_COUNT)    { settings.ledInside = 0; fix = true; }
        if (settings.ledBack >= LIGHT_COUNT)      { settings.ledBack = 0;   fix = true; }
        if (settings.pirLightOff > 1)             { settings.pirLightOff = 0; fix = true; }
        if (settings.rainOff > 1)                 { settings.rainOff = 0;   fix = true; }
        if (settings.fanSpeed < FAN_SPEED_MIN ||
            settings.fanSpeed > FAN_SPEED_MAX) {
            settings.fanSpeed = FAN_SPEED_DEFAULT;
            fix = true;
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

        settings.ledDoor  = DOORLED_AUTO;
        settings.ledBright = 1;
        settings.fanSpeed  = FAN_SPEED_DEFAULT;

        saveSettings();
        Serial.println("Configuracion migrada a V2");
        return;
    }

    memset(&settings, 0, sizeof(settings));

    settings.magic       = SETTINGS_MAGIC;
    settings.soundOn     = 1;
    settings.openSeconds = 3;
    settings.cardCount   = 0;
    settings.ledDoor    = DOORLED_AUTO;
    settings.ledBright   = 1;
    settings.ledInside   = LIGHT_OFF;
    settings.ledBack     = LIGHT_OFF;
    settings.fanSpeed    = FAN_SPEED_DEFAULT;

    saveSettings();

    Serial.println("Configuracion inicial creada");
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
void pcaWrite(uint8_t reg, uint8_t value) {
    Wire.beginTransmission(PCA_ADDR);
    Wire.write(reg);
    Wire.write(value);
    Wire.endTransmission();
}

// =====================================
// PCA9685: INICIALIZACION
// =====================================
void pcaBegin() {
    pcaWrite(MODE1, 0x10);
    pcaWrite(PRESCALE, 121);
    pcaWrite(MODE2, 0x04);
    pcaWrite(MODE1, 0x20);

    delay(5);

    pcaWrite(MODE1, 0xA0);
}

// =====================================
// CONTROL DEL SERVO
// =====================================
void setServo(uint8_t channel, int angle) {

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

    Wire.endTransmission();
}

// =====================================
// ABRIR / CERRAR PUERTA
// =====================================
void openDoor(bool automatic) {

    setServo(SERVO_CH, DOOR_OPEN);

    doorOpen = true;
    autoClose = automatic;

    openTimestamp = millis();

    displayDirty = true;

    Serial.println("Puerta abierta");
}

void closeDoor() {

    setServo(SERVO_CH, DOOR_CLOSED);

    doorOpen = false;
    autoClose = false;

    displayDirty = true;

    Serial.println("Puerta cerrada");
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
    return (long)fanCurrent * 100 / 4095;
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
        Serial.print("Ventilador: ");
        Serial.print(fanPercent());
        Serial.println(" % (rampa terminada)");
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
    openDoor(false);
    setFan(true);

    alarmPrevScreen = (screen == SCR_RESULT) ? returnScreen : screen;

    // La sirena suena aunque el sonido este apagado
    playMelody(MELODY(MEL_SIREN), true, true);

    goScreen(SCR_ALARM);

    Serial.println("!!! ALARMA: FUEGO DETECTADO !!!");
}

void stopAlarm() {

    alarmActive = false;
    alarmSilenced = false;

    setFan(fanManual);   // si estaba encendido desde el menu, sigue encendido
    stopMelody();

    // La puerta queda abierta: se cierra desde el menu
    Serial.println("Alarma terminada: sin fuego");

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
        Serial.println("Flama: detectada");
        if (screen == SCR_FLAME) displayDirty = true;
    }

    if (flameDetected && !flameRaw && stable >= FLAME_CLEAR_MS) {
        flameDetected = false;
        Serial.println("Flama: normal");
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

const char* DOORLED_NAMES[DOORLED_COUNT] = { "AUTO", "ON", "OFF" };
const char* LIGHT_NAMES[LIGHT_COUNT] = { "OFF", "BLANCO", "CALIDO", "ARCOIRIS" };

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
uint32_t lightColor(uint8_t mode, uint16_t hueOffset) {

    switch (mode) {
        case LIGHT_WHITE:   return C_WHITE;
        case LIGHT_WARM:    return C_WARM;
        case LIGHT_RAINBOW:
            return pixels.gamma32(pixels.ColorHSV(rainbowHue + hueOffset));
        default:            return C_OFF;
    }
}

// LED 0: indicador de la puerta
uint32_t doorLedColor() {

    // Vigilancia: siempre visible, aunque el LED este en OFF
    if (secState == SEC_ARMING) {
        return (millis() / 500) % 2 ? C_RED : C_OFF;       // parpadeo lento
    }

    if (secState == SEC_ENTRY) {
        return (millis() / 150) % 2 ? C_ORANGE : C_OFF;    // parpadeo rapido
    }

    if (settings.ledDoor == DOORLED_OFF) {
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

    if (settings.ledDoor == DOORLED_ON) {
        return C_WHITE;
    }

    // Armada: rojo respirando
    if (secState == SEC_ARMED && !doorOpen) {
        return scaleColor(C_RED, breathe(3000));
    }

    // AUTO: verde abierta, azul respirando cerrada
    return doorOpen ? C_GREEN : scaleColor(C_BLUE, breathe(3000));
}

void processLeds() {

    if (millis() - ledFrameTs < LED_FRAME_MS) {
        return;
    }

    // NeoPixel suspende interrupciones al enviar datos. Esperar el hueco IR.
    if (!IrReceiver.isIdle()) {
        return;
    }

    ledFrameTs = millis();

    // Alarma de fuego: los 3 LED a maximo brillo, rojo/naranja alternado
    if (alarmActive) {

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

        pixels.setBrightness(255);

        bool phase = (millis() / 200) % 2;

        for (int i = 0; i < NEO_COUNT; i++) {
            pixels.setPixelColor(i, ((i + phase) % 2) ? C_RED : C_BLUE);
        }

        pixels.show();
        return;
    }

    // Prueba: un solo LED encendido a la vez, colores fuertes
    if (screen == SCR_LED_TEST) {

        pixels.setBrightness(128);
        pixels.clear();

        const uint32_t colors[3] = { C_RED, C_GREEN, C_BLUE };
        uint8_t color = (millis() / 400) % 3;

        pixels.setPixelColor(ledTestIndex, colors[color]);
        pixels.show();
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
    pixels.setPixelColor(LED_INSIDE, lightColor(inside, 0));
    pixels.setPixelColor(LED_BACK,   lightColor(settings.ledBack, 21845));

    // Secuencia: cada paso enciende (o apaga) un LED mas
    if (seqActive) {

        unsigned long step = (millis() - seqStart) / SEQ_STEP_MS;

        if (step >= NEO_COUNT) {
            seqActive = false;
        } else {
            for (int i = 0; i < NEO_COUNT; i++) {
                if (seqTurnOn) {
                    // Encender en orden 0, 1, 2: los que faltan siguen apagados
                    if ((unsigned long)i > step) {
                        pixels.setPixelColor(i, C_OFF);
                    }
                } else {
                    // Apagar en orden 2, 1, 0: los que faltan siguen en blanco
                    if (step < (unsigned long)(NEO_COUNT - 1 - i)) {
                        pixels.setPixelColor(i, C_WHITE);
                    }
                }
            }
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
    Serial.println("Vigilancia: armando, sal de la casa");
}

void securityDisarm() {
    SecState prev = secState;
    secState = SEC_OFF;

    // Apagar la sirena de intruso (la de fuego, si hay, se queda)
    if (prev == SEC_ALARM && !alarmActive) {
        stopMelody();
    }

    Serial.println("Vigilancia: desarmada");
}

void startIntrusion() {

    secState = SEC_ALARM;
    Serial.println("!!! ALARMA: INTRUSO !!!");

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
                Serial.println("Vigilancia: ARMADA");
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
long lastIrCmd = -1;            // ultimo comando IR valido (-1 = ninguno)
uint16_t lastIrAddress = 0;
bool lastIrRepeat = false;
unsigned long irFrameCount = 0;
bool irFrameUnrecognized = false;
unsigned int irRawSamples = 0;
bool irRawOverflow = false;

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
        Serial.println("Lluvia: puerta cerrada");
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
        Serial.println("Lluvia: detectada");
        onRainStart();
        if (screen == SCR_FLAME) displayDirty = true;
    }

    if (rainDetected && !rainRaw && stable >= RAIN_CLEAR_MS) {
        rainDetected = false;
        Serial.println("Lluvia: paro");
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

    hasRung = true;
    lastRingTs = millis();
    ringCount++;

    Serial.println("Timbre: ding-dong");

    Screen back = (screen == SCR_RESULT) ? returnScreen : screen;

    showResult(true, "TIMBRE", "DING DONG", "Alguien en la puerta",
               back, 3000);
    resultShowUid = false;

    // El timbre suena aunque el sonido de la interfaz este apagado
    playMelody(MELODY(MEL_DOORBELL), true);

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
bool anyLightOn() {
    return settings.ledDoor == DOORLED_ON ||
           settings.ledInside != LIGHT_OFF ||
           settings.ledBack != LIGHT_OFF;
}

// Si alguna esta encendida, apaga las 3; si no, enciende las 3 en blanco.
// La puerta vuelve a AUTO al apagar para seguir indicando el acceso.
void toggleAllLights() {

    bool turnOn = !anyLightOn();

    if (turnOn) {
        settings.ledDoor   = DOORLED_ON;
        settings.ledInside = LIGHT_WHITE;
        settings.ledBack   = LIGHT_WHITE;
    } else {
        settings.ledDoor   = DOORLED_AUTO;
        settings.ledInside = LIGHT_OFF;
        settings.ledBack   = LIGHT_OFF;
    }

    welcomeUntil = 0;
    saveSettings();

    Serial.println(turnOn ? "Luces: las 3 encendidas" : "Luces: las 3 apagadas");

    Screen back = (screen == SCR_RESULT) ? returnScreen : screen;

    showResult(true, "LUCES", turnOn ? "ENCENDIDAS" : "APAGADAS",
               "Mantener: cambiar", back, 1200);

    resultShowUid = false;

    // Arrancar la secuencia (sin el destello de "guardado" en la puerta)
    flashUntil = 0;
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
int addCard(const uint8_t* uid, uint8_t len) {

    if (settings.cardCount >= MAX_CARDS) {
        return -1;
    }

    int i = settings.cardCount++;
    Card& c = settings.cards[i];

    memset(&c, 0, sizeof(c));
    c.len = len;
    memcpy(c.uid, uid, len);
    c.enabled = 1;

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
        case M_FLAME_VIEW:
            snprintf(buf, size, "Ver sensores");
            break;
        case M_IR_VIEW:
            snprintf(buf, size, "Control NEC");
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

void drawFlame() {

    drawHeader("Sensores");

    // Flama (D7)
    display.setCursor(0, 12);
    display.print("Flama  D7:");
    printState(64, 12, flameRaw ? "FUEGO" : "normal", flameRaw);

    // PIR (D6)
    display.setCursor(0, 20);
    display.print("PIR    D6:");

    printState(64, 20, "OFF", false);

    // Lluvia (D8)
    display.setCursor(0, 28);
    display.print("Lluvia D8:");
    printState(64, 28, rainRaw ? "MOJADO" : "seco", rainRaw);

    // Boton tactil (A5)
    display.setCursor(0, 36);
    display.print("Toque  A5:");
    printState(64, 36, touchStable ? "TOCANDO" : "libre", touchStable);

    // Ultimo boton IR (D9) y timbres
    char line[22];
    char ir[7];

    if (lastIrCmd >= 0) {
        snprintf(ir, sizeof(ir), "0x%02lX", static_cast<unsigned long>(lastIrCmd));
    } else {
        snprintf(ir, sizeof(ir), "--");
    }

    snprintf(line, sizeof(line), "IR:%s Tim:%lu", ir, ringCount);

    display.setCursor(0, 44);
    display.print(line);

    drawFooter("Pulsa para volver");

    display.display();
}

void drawIr() {

    drawHeader("Control NEC");

    if (irFrameUnrecognized) {
        char line[22];
        snprintf(line, sizeof(line), "Crudo: %u muestras", irRawSamples);
        display.setCursor(0, 16);
        display.print(irRawOverflow ? "Captura desbordada" : line);
        display.setCursor(0, 28);
        display.print("Monitor serie");
    } else if (lastIrCmd < 0) {
        display.setCursor(0, 16);
        display.print("Esperando senal IR");
        display.setCursor(0, 28);
        display.print("Apunta a D9 y pulsa");
    } else {
        char line[22];

        snprintf(line, sizeof(line), "Direccion: 0x%04X",
                 static_cast<unsigned>(lastIrAddress));
        display.setCursor(0, 16);
        display.print(line);

        snprintf(line, sizeof(line), "Comando: 0x%02lX",
                 static_cast<unsigned long>(lastIrCmd));
        display.setCursor(0, 28);
        display.print(line);

        display.setCursor(0, 40);
        snprintf(line, sizeof(line), "%s #%lu",
                 lastIrRepeat ? "Rep." : "Pulso", irFrameCount);
        display.print(line);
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

    const char* names[NEO_COUNT] = { "Puerta", "Interior", "Atras" };

    display.setTextSize(2);
    display.setCursor(4, 16);
    display.print("LED ");
    display.print(ledTestIndex);
    display.setTextSize(1);

    display.setCursor(4, 36);
    display.print(names[ledTestIndex]);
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

    Serial.print("Tarjeta renombrada: ");
    Serial.println(c.name);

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
            // AUTO -> ON -> OFF
            settings.ledDoor = (settings.ledDoor + 1) % DOORLED_COUNT;
            saveSettings();
            playMelody(MELODY(MEL_SELECT));
            break;

        case M_LED_INSIDE:
            // OFF -> BLANCO -> CALIDO -> ARCOIRIS
            settings.ledInside = (settings.ledInside + 1) % LIGHT_COUNT;
            welcomeUntil = 0;   // el usuario manda sobre la bienvenida
            saveSettings();
            playMelody(MELODY(MEL_SELECT));
            break;

        case M_LED_BACK:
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

        case M_FLAME_VIEW:
            playMelody(MELODY(MEL_SELECT));
            goScreen(SCR_FLAME);
            return;

        case M_IR_VIEW:
            goScreen(SCR_IR);
            return;

        case M_FLAME_ALARM:
            settings.flameOff = !settings.flameOff;
            saveSettings();
            Serial.println(settings.flameOff ? "Alarma de fuego desactivada"
                                             : "Alarma de fuego activada");
            playMelody(MELODY(MEL_SELECT));
            break;

        case M_FAN:
            fanManual = !fanManual;
            setFan(fanManual || alarmActive);
            Serial.println(fanManual ? "Ventilador: arranque suave"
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

        case M_LED_TEST:
            ledTestIndex = 0;
            Serial.println("Prueba LEDs: LED 0");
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
            Serial.print(c.name);
            Serial.println(c.enabled ? " activada" : " desactivada");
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
        Serial.println("Tarjetas borradas");
        cardsList = {0, 0};
    } else {
        Serial.print("Tarjeta eliminada: ");
        Serial.println(settings.cards[selectedCard].name);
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

        case SCR_LAST:
        case SCR_FLAME:
        case SCR_LED_TEST:
            goScreen(SCR_MENU);
            break;

        case SCR_IR:
            goScreen(secState == SEC_ENTRY ? SCR_SECURITY : SCR_MENU);
            break;

        case SCR_ALARM:
            if (!alarmSilenced) {
                alarmSilenced = true;
                stopMelody();
                Serial.println("Sirena silenciada");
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
                Serial.println("Vigilancia: cancelada");
                goScreen(SCR_MENU);
            } else if (secState == SEC_OFF || secState == SEC_ARMED) {
                goScreen(SCR_MENU);
            }
            // En movimiento / intruso solo la tarjeta desactiva
            break;

        case SCR_FAN_SPEED:
            settings.fanSpeed = fanSpeedEdit;
            saveSettings();
            Serial.print("Velocidad ventilador guardada: ");
            Serial.print(settings.fanSpeed);
            Serial.println(" %");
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
            Serial.print("Prueba LEDs: LED ");
            Serial.println(ledTestIndex);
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

    // Pulsacion larga: las 3 luces
    if (buttonStable == LOW && !longPressFired &&
        millis() - pressStart >= LONG_PRESS_MS) {

        longPressFired = true;
        toggleAllLights();
    }
}

// =====================================
// CONTROL REMOTO IR
// =====================================

// Recupera NEC clasico con los 32 bits y una cabecera ausente o fragmentada.
bool recoverNec(uint16_t& address, uint16_t& command) {
    const auto& data = IrReceiver.decodedIRData;
    if (data.protocol != UNKNOWN ||
        (data.flags & IRDATA_FLAGS_WAS_OVERFLOW)) {
        return false;
    }

    const auto& ticks = IrReceiver.irparams.rawbuf;
    uint8_t firstBit = 1;
    if (data.rawlen == 70) {
        const unsigned int headerMark = (ticks[1] + ticks[3]) * MICROS_PER_TICK;
        const unsigned int interruption = ticks[2] * MICROS_PER_TICK;
        const unsigned int headerSpace = ticks[4] * MICROS_PER_TICK;
        if (headerMark < 7500 || headerMark > 10500 ||
            interruption > 650 || headerSpace < 3500 || headerSpace > 5500) {
            return false;
        }
        firstBit = 5;
    } else if (data.rawlen != 66) {
        return false;
    }

    uint32_t bits = 0;
    for (uint8_t bit = 0; bit < 32; ++bit) {
        const uint8_t index = firstBit + bit * 2;
        const unsigned int mark = ticks[index] * MICROS_PER_TICK;
        const unsigned int period = mark + ticks[index + 1] * MICROS_PER_TICK;
        if (mark < 100 || mark > 800) {
            return false;
        }
        if (period >= 1850 && period <= 2600) {
            bits |= uint32_t(1) << bit;
        } else if (period < 850 || period > 1450) {
            return false;
        }
    }

    const unsigned int stop = ticks[firstBit + 64] * MICROS_PER_TICK;
    const uint8_t addr = bits;
    const uint8_t cmd = bits >> 16;
    if (stop < 100 || stop > 800 ||
        (addr ^ uint8_t(bits >> 8)) != 0xFF ||
        (cmd ^ uint8_t(bits >> 24)) != 0xFF) {
        return false;
    }

    address = addr;
    command = cmd;
    return true;
}

void processIR() {

    if (!IrReceiver.decode()) {
        return;
    }

    const auto protocol = IrReceiver.decodedIRData.protocol;
    const auto rawLength = IrReceiver.decodedIRData.rawlen;
    const auto flags = IrReceiver.decodedIRData.flags;
    const bool overflow = flags & IRDATA_FLAGS_WAS_OVERFLOW;
    uint16_t address = IrReceiver.decodedIRData.address;
    uint16_t cmd = IrReceiver.decodedIRData.command;
    const bool recovered = recoverNec(address, cmd);
    const bool recognized = !overflow && (protocol != UNKNOWN || recovered);
    const bool isRepeat = !recovered && (flags & IRDATA_FLAGS_IS_REPEAT);

    const bool logRaw = screen == SCR_IR && Serial;
    const bool hasRaw = logRaw && !overflow && rawLength > 1 &&
                        rawLength <= RAW_BUFFER_LENGTH;
    static IRRawbufType rawTicks[RAW_BUFFER_LENGTH];

    if (hasRaw) {
        for (IRRawlenType i = 1; i < rawLength; ++i) {
            rawTicks[i] = IrReceiver.irparams.rawbuf[i];
        }
    }

    IrReceiver.resume();    // recibir la siguiente trama mientras sale el registro

    if (logRaw) {
        if (overflow) {
            Serial.println("IR crudo: captura desbordada");
        } else if (hasRaw) {
            Serial.print(rawLength == 2 ? "IR pulso aislado (us):" : "IR crudo (us):");
            for (IRRawlenType i = 1; i < rawLength; ++i) {
                Serial.print((i & 1) ? " +" : " -");
                Serial.print(static_cast<unsigned long>(rawTicks[i]) * MICROS_PER_TICK);
            }
            Serial.println();
        }
    }

    if (!recognized) {
        // Un pulso aislado no debe ocultar el ultimo comando en la OLED.
        if (!overflow && rawLength == 2 && lastIrCmd >= 0) {
            return;
        }
        irRawSamples = rawLength > 0 ? rawLength - 1 : 0;
        irRawOverflow = overflow;
        irFrameUnrecognized = true;
        if (screen == SCR_IR) {
            displayDirty = true;
        }
        return;
    }

    Serial.print("IR ");
    if (recovered) {
        Serial.print("NEC recuperado");
    } else {
        Serial.print(getProtocolString(protocol));
    }
    Serial.print(" dir=0x");
    Serial.print(address, HEX);
    Serial.print(" cmd=0x");
    Serial.print(cmd, HEX);
    Serial.println(isRepeat ? " repeticion" : "");

    lastIrCmd = cmd;
    lastIrAddress = address;
    lastIrRepeat = isRepeat;
    ++irFrameCount;
    irFrameUnrecognized = false;

    if (screen == SCR_FLAME || screen == SCR_IR) {
        displayDirty = true;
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

    uint8_t len = min((uint8_t)rfid.uid.size, (uint8_t)MAX_UID_LEN);
    uint8_t uid[MAX_UID_LEN];
    memcpy(uid, rfid.uid.uidByte, len);

    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();

    uidToText(uid, len, lastUID, sizeof(lastUID));

    Serial.print("UID: ");
    Serial.print(lastUID);

    int idx = findCard(uid, len);

    // ---- Registro: agregar o reemplazar ----
    if (screen == SCR_ENROLL) {

        Screen back = enrollTarget < 0 ? SCR_CARDS : SCR_CARD_ACTIONS;

        if (idx >= 0 && idx != enrollTarget) {
            Serial.println(" -> ya registrada");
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

            Serial.println(" -> agregada");
            cardsList.index = i;

            char detail[22];
            snprintf(detail, sizeof(detail), "Guardada como %s",
                     settings.cards[i].name);
            showResult(true, "TARJETA", "AGREGADA", detail, back);

        } else {

            replaceCard(enrollTarget, uid, len);

            Serial.println(" -> reemplazada");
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

        Serial.print(" -> ACCESO PERMITIDO (");
        Serial.print(settings.cards[idx].name);
        Serial.println(")");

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

        Serial.print(" -> ACCESO DENEGADO: ");
        Serial.println(detail);

        lastResult = ACC_DENIED;

        showResult(false, "ACCESO", "DENEGADO", detail, back);
    }
}

// =====================================
// CIERRE AUTOMATICO
// =====================================
void processDoor() {

    if (doorOpen && autoClose) {

        unsigned long openTime =
            (unsigned long)settings.openSeconds * 1000;

        if (millis() - openTimestamp >= openTime) {
            closeDoor();
            playMelody(MELODY(MEL_CLOSE));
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
            Serial.println("Registro: tiempo agotado");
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
        case SCR_IR:           drawIr();          break;
        case SCR_ALARM:        drawAlarm();       break;
        case SCR_LED_TEST:     drawLedTest();     break;
        case SCR_FAN_SPEED:    drawFanSpeed();    break;
        case SCR_SECURITY:     drawSecurity();    break;
    }
}

// =====================================
// SETUP
// =====================================
void setup() {

    Serial.begin(115200);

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

    // Receptor IR (sin LED de realimentacion)
    IrReceiver.begin(IR_PIN, DISABLE_LED_FEEDBACK);

    // Sensor de flama
    pinMode(FLAME_PIN, INPUT);
    flameRaw = readFlame();
    flameChangeTs = millis();

    // I2C0
    Wire.setSDA(SDA_PIN);
    Wire.setSCL(SCL_PIN);
    Wire.begin();
    Wire.setClock(I2C_FREQ);

    // PCA9685
    pcaBegin();
    closeDoor();
    fanHardStop();

    // OLED
    if (!display.begin(
            SSD1306_SWITCHCAPVCC,
            OLED_ADDR, true, false)) {

        Serial.println("OLED error");

        while (true) {
            delay(100);
        }
    }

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

    drawMenu();
    displayDirty = false;

    playMelody(MELODY(MEL_START));

    Serial.print("UNIT Smart Home Ready - tarjetas: ");
    Serial.println(settings.cardCount);
}

// =====================================
// LOOP
// =====================================
void loop() {

    processIR();
    processBuzzer();
    processFlame();
    processSecurity();
    processRain();
    processTouch();
    processFan();
    processDoor();
    processEncoder();
    processRFID();
    processScreen();
    processLeds();
    processDisplay();
}
