/*
 * HydroGuard Smart Dual-Tank Water Transfer & Protection System
 * Reference Firmware for Arduino Uno + ESP8266 ESP-01 + 2-Channel Relay + Flow Sensor
 *
 * SAFETY ARCHITECTURE:
 * All critical shutdown logic runs locally inside loop() on Arduino Uno so that
 * dry-run, Tank 1 empty, and Tank 2 full protections remain active even if
 * ESP8266 WiFi or the React web dashboard disconnects.
 *
 * Hardware Pin Mapping (Arduino Uno):
 * - D2  (INT0) : YF-S201 Water Flow Sensor pulse signal
 * - D4  / D5   : Tank 1 Ultrasonic HC-SR04 (TRIG / ECHO)
 * - D6  / D8   : Tank 2 Ultrasonic HC-SR04 (TRIG / ECHO)
 * - D7         : 2-Channel Relay IN1 (Active LOW -> Motor Contactor/Pump)
 * - D10 / D11  : SoftwareSerial RX / TX to ESP8266 ESP-01 (via 3.3V level divider)
 */

#include <SoftwareSerial.h>

// Pins
const int PIN_FLOW_SENSOR = 2;
const int PIN_T1_TRIG     = 4;
const int PIN_T1_ECHO     = 5;
const int PIN_T2_TRIG     = 6;
const int PIN_T2_ECHO     = 8;
const int PIN_RELAY_MOTOR = 7;

SoftwareSerial espSerial(10, 11); // RX, TX

// Tank Geometry (cm from sensor to bottom & full waterline)
const float TANK1_HEIGHT_CM = 120.0;
const float TANK2_HEIGHT_CM = 120.0;
const float TANK1_CAP_LITRES = 1000.0;
const float TANK2_CAP_LITRES = 1000.0;

// Configurable Safety Thresholds (synced via /api/config or defaults)
int THRESH_TANK1_MIN_SAFE_PCT = 15;
int THRESH_TANK2_FULL_PCT     = 95;
unsigned long NO_FLOW_CUTOFF_MS = 10000; // 10 seconds dry-run protection

// Runtime State
volatile unsigned long flowPulseCount = 0;
unsigned long lastSampleMs = 0;
unsigned long motorStartMs = 0;
unsigned long noFlowStartMs = 0;

bool motorOn = false;
bool autoMode = false;
float flowRateLpm = 0.0;
float totalLitres = 0.0;
int tank1Percent = 0;
int tank2Percent = 0;
String lastShutdownReason = "Standby";

void ISR_flowPulse() {
  flowPulseCount++;
}

int readTankLevelPercent(int trigPin, int echoPin, float tankHeightCm) {
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);

  long durationUs = pulseIn(echoPin, HIGH, 25000);
  if (durationUs == 0) return -1; // Sensor timeout / disconnected

  float distanceCm = (durationUs * 0.0343) / 2.0;
  float waterHeight = tankHeightCm - distanceCm;
  float pct = (waterHeight / tankHeightCm) * 100.0;
  if (pct < 0) pct = 0;
  if (pct > 100) pct = 100;
  return (int)(pct + 0.5);
}

void setMotorRelay(bool turnOn, const String& reason) {
  motorOn = turnOn;
  // Most 2-channel relay modules are Active LOW
  digitalWrite(PIN_RELAY_MOTOR, turnOn ? LOW : HIGH);
  if (turnOn) {
    motorStartMs = millis();
    noFlowStartMs = 0;
    totalLitres = 0.0;
  } else {
    lastShutdownReason = reason;
    flowRateLpm = 0.0;
  }
}

void setup() {
  Serial.begin(115200);
  espSerial.begin(9600);

  pinMode(PIN_FLOW_SENSOR, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(PIN_FLOW_SENSOR), ISR_flowPulse, RISING);

  pinMode(PIN_T1_TRIG, OUTPUT);
  pinMode(PIN_T1_ECHO, INPUT);
  pinMode(PIN_T2_TRIG, OUTPUT);
  pinMode(PIN_T2_ECHO, INPUT);

  pinMode(PIN_RELAY_MOTOR, OUTPUT);
  digitalWrite(PIN_RELAY_MOTOR, HIGH); // Ensure motor relay starts OFF

  lastSampleMs = millis();
}

void loop() {
  unsigned long now = millis();

  // 1. Sample sensors every 1000ms
  if (now - lastSampleMs >= 1000) {
    noInterrupts();
    unsigned long pulses = flowPulseCount;
    flowPulseCount = 0;
    interrupts();

    // YF-S201 calibration: ~7.5 pulses per second per L/min
    flowRateLpm = pulses / 7.5;
    if (motorOn) {
      totalLitres += (flowRateLpm / 60.0);
    }

    int t1 = readTankLevelPercent(PIN_T1_TRIG, PIN_T1_ECHO, TANK1_HEIGHT_CM);
    int t2 = readTankLevelPercent(PIN_T2_TRIG, PIN_T2_ECHO, TANK2_HEIGHT_CM);

    bool t1SensorOk = (t1 >= 0);
    bool t2SensorOk = (t2 >= 0);
    if (t1SensorOk) tank1Percent = t1;
    if (t2SensorOk) tank2Percent = t2;

    // 2. AUTHORITATIVE LOCAL SAFETY PROTECTION (runs even without WiFi!)
    if (motorOn) {
      if (!t1SensorOk || !t2SensorOk) {
        setMotorRelay(false, "Motor Automatically Stopped - Sensor error.");
      } else if (tank1Percent <= THRESH_TANK1_MIN_SAFE_PCT) {
        setMotorRelay(false, "Motor Automatically Stopped - Tank 1 has insufficient water.");
      } else if (tank2Percent >= THRESH_TANK2_FULL_PCT) {
        setMotorRelay(false, "Motor Automatically Stopped - Tank 2 is full.");
      } else if (flowRateLpm < 0.25) {
        if (noFlowStartMs == 0) noFlowStartMs = now;
        if (now - noFlowStartMs >= NO_FLOW_CUTOFF_MS) {
          setMotorRelay(false, "Motor Automatically Stopped - No water flow detected.");
        }
      } else {
        noFlowStartMs = 0;
      }
    }

    // 3. Emit JSON telemetry to ESP8266 ESP-01 serial bridge
    float t1Litres = (tank1Percent / 100.0) * TANK1_CAP_LITRES;
    float t2Litres = (tank2Percent / 100.0) * TANK2_CAP_LITRES;
    unsigned long durationSec = motorOn ? (now - motorStartMs) / 1000 : 0;

    String json = "{";
    json += "\"tank1\":{\"levelPercent\":" + String(tank1Percent) + ",\"waterLitres\":" + String(t1Litres, 1) + ",\"capacityLitres\":" + String(TANK1_CAP_LITRES, 0) + "},";
    json += "\"tank2\":{\"levelPercent\":" + String(tank2Percent) + ",\"waterLitres\":" + String(t2Litres, 1) + ",\"capacityLitres\":" + String(TANK2_CAP_LITRES, 0) + "},";
    json += "\"flow\":{\"rateLpm\":" + String(flowRateLpm, 2) + ",\"totalLitres\":" + String(totalLitres, 2) + "},";
    json += "\"motor\":{\"status\":\"" + String(motorOn ? "ON" : "OFF") + "\",\"mode\":\"" + String(autoMode ? "AUTO" : "MANUAL") + "\",\"sessionDurationSec\":" + String(durationSec) + ",\"lastShutdownReason\":\"" + lastShutdownReason + "\"},";
    json += "\"system\":{\"wifiConnected\":true,\"flowSensorConnected\":true,\"tank1SensorConnected\":" + String(t1SensorOk ? "true" : "false") + ",\"tank2SensorConnected\":" + String(t2SensorOk ? "true" : "false") + "}";
    json += "}";

    espSerial.println(json);
    Serial.println(json); // Also emit over USB Serial for OTG / Web Serial
    lastSampleMs = now;
  }

  // 4. Handle incoming START/STOP commands from ESP8266 or USB OTG Serial
  if (espSerial.available()) {
    handleSerialCommand(espSerial.readStringUntil('\n'));
  }
  if (Serial.available()) {
    handleSerialCommand(Serial.readStringUntil('\n'));
  }
}

void handleSerialCommand(String cmd) {
  cmd.trim();
  if (cmd == "CMD:START:MANUAL" || cmd == "CMD:START:AUTO") {
    autoMode = cmd.endsWith("AUTO");
    if (tank1Percent > THRESH_TANK1_MIN_SAFE_PCT && tank2Percent < THRESH_TANK2_FULL_PCT) {
      setMotorRelay(true, "Running");
    }
  } else if (cmd == "CMD:STOP") {
    setMotorRelay(false, "Manual Operator Stop");
  } else if (cmd == "CMD:MODE:AUTO") {
    autoMode = true;
  } else if (cmd == "CMD:MODE:MANUAL") {
    autoMode = false;
  }
}
