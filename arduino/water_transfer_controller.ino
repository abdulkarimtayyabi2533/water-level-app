/*
 * HydroGuard Smart Dual-Tank Water Transfer & Protection System
 * Arduino Uno Firmware + 0.96" I2C OLED (3 Pages) + 3 Push Buttons + USB Serial
 *
 * Hardware Pin Mapping (Arduino Uno):
 * - D3 / D2   : Tank 1 (Source) Ultrasonic HC-SR04 (TRIG = D3, ECHO = D2)
 * - D5 / D4   : Tank 2 (Destination) Ultrasonic HC-SR04 (TRIG = D5, ECHO = D4)
 * - D7        : YF-S201 Water Flow Sensor pulse signal (450 pulses/litre)
 * - D6        : 2-Channel 5V Relay IN1 (Active LOW -> 12V DC Pump via COM/NO)
 * - D8        : Push Button - Motor ON/OFF (short press) / AUTO Mode (2s hold)
 * - D9        : Push Button - Reset (flow rate, total litres, flow fault)
 * - D10       : Push Button - OLED Display Page (Page 1 / Page 2 / Page 3)
 * - A4 / A5   : 0.96" I2C OLED Display (SDA = A4, SCL = A5)
 */

#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);

// Pin Assignments
const int PIN_T1_TRIG     = 3;
const int PIN_T1_ECHO     = 2;
const int PIN_T2_TRIG     = 5;
const int PIN_T2_ECHO     = 4;
const int PIN_RELAY_MOTOR = 6;
const int PIN_FLOW_SENSOR = 7;
const int PIN_BTN_MOTOR   = 8;
const int PIN_BTN_RESET   = 9;
const int PIN_BTN_PAGE    = 10;

// Tank Geometry (30 cm testing depth)
const float TANK1_HEIGHT_CM  = 30.0;
const float TANK2_HEIGHT_CM  = 30.0;
const float TANK1_CAP_LITRES = 1000.0;
const float TANK2_CAP_LITRES = 1000.0;

// Flow Sensor Calibration
const float PULSES_PER_LITRE = 450.0;

// Safety Thresholds
int THRESH_TANK1_MIN_SAFE_PCT    = 5;
int THRESH_TANK2_START_PCT       = 5;
int THRESH_TANK2_FULL_PCT        = 95;
unsigned long NO_FLOW_CUTOFF_MS  = 8000; // 8 seconds dry-run protection

// Runtime State
unsigned long flowPulseCount = 0;
int lastFlowPinState = HIGH;
unsigned long lastSampleMs = 0;
unsigned long motorStartMs = 0;
unsigned long noFlowStartMs = 0;

bool motorOn = false;
bool autoMode = true;
bool flowFault = false;
float flowRateLpm = 0.0;
float totalLitres = 0.0;
int tank1Percent = 0;
int tank2Percent = 0;
bool t1SensorOk = false;
bool t2SensorOk = false;
String systemCondition = "STANDBY";
int oledPage = 0; // 0 = Page 1, 1 = Page 2, 2 = Page 3

// Button Debounce & Hold State
bool btnMotorPrev = HIGH;
unsigned long btnMotorPressMs = 0;
bool btnMotorHoldHandled = false;
bool btnResetPrev = HIGH;
bool btnPagePrev = HIGH;

int readTankLevelPercent(int trigPin, int echoPin, float tankHeightCm) {
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);

  long durationUs = pulseIn(echoPin, HIGH, 25000);
  if (durationUs == 0) return -1;

  float distanceCm = (durationUs * 0.0343) / 2.0;
  float waterHeight = tankHeightCm - distanceCm;
  float pct = (waterHeight / tankHeightCm) * 100.0;
  if (pct < 0) pct = 0;
  if (pct > 100) pct = 100;
  return (int)(pct + 0.5);
}

void setMotorRelay(bool turnOn, const String& reason) {
  motorOn = turnOn;
  digitalWrite(PIN_RELAY_MOTOR, turnOn ? LOW : HIGH); // Active LOW relay
  if (turnOn) {
    motorStartMs = millis();
    noFlowStartMs = 0;
    systemCondition = "TRANSFERRING";
  } else {
    systemCondition = reason;
    flowRateLpm = 0.0;
  }
}

void resetFlowAndFault() {
  flowPulseCount = 0;
  flowRateLpm = 0.0;
  totalLitres = 0.0;
  flowFault = false;
  noFlowStartMs = 0;
  if (!motorOn) systemCondition = "STANDBY";
}

bool canStartMotor() {
  if (flowFault) {
    systemCondition = "NO FLOW FAULT";
    return false;
  }
  if (!t1SensorOk || !t2SensorOk) {
    systemCondition = "SENSOR ERROR";
    return false;
  }
  if (tank1Percent <= THRESH_TANK1_MIN_SAFE_PCT) {
    systemCondition = "SOURCE LOW";
    return false;
  }
  if (tank2Percent >= THRESH_TANK2_FULL_PCT) {
    systemCondition = "DESTINATION FULL";
    return false;
  }
  return true;
}

void handleButtons(unsigned long now) {
  // D8: Short press = toggle motor (MANUAL), 2s hold = switch to AUTO
  bool mState = digitalRead(PIN_BTN_MOTOR);
  if (btnMotorPrev == HIGH && mState == LOW) {
    btnMotorPressMs = now;
    btnMotorHoldHandled = false;
  } else if (mState == LOW && !btnMotorHoldHandled && (now - btnMotorPressMs >= 2000)) {
    autoMode = true;
    btnMotorHoldHandled = true;
  } else if (btnMotorPrev == LOW && mState == HIGH) {
    if (!btnMotorHoldHandled && (now - btnMotorPressMs >= 40)) {
      autoMode = false;
      if (motorOn) {
        setMotorRelay(false, "STANDBY");
      } else if (canStartMotor()) {
        setMotorRelay(true, "TRANSFERRING");
      }
    }
  }
  btnMotorPrev = mState;

  // D9: Reset flow rate, total litres, and flow fault
  bool rState = digitalRead(PIN_BTN_RESET);
  if (btnResetPrev == HIGH && rState == LOW) {
    delay(30);
    if (digitalRead(PIN_BTN_RESET) == LOW) {
      resetFlowAndFault();
    }
  }
  btnResetPrev = rState;

  // D10: Cycle OLED pages (0 -> 1 -> 2 -> 0)
  bool pState = digitalRead(PIN_BTN_PAGE);
  if (btnPagePrev == HIGH && pState == LOW) {
    delay(30);
    if (digitalRead(PIN_BTN_PAGE) == LOW) {
      oledPage = (oledPage + 1) % 3;
    }
  }
  btnPagePrev = pState;
}

void updateOled() {
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(0, 0);

  if (oledPage == 0) {
    display.println("PAGE 1: TANK LEVELS");
    display.println("-------------------");
    display.print("Source (T1): ");
    display.print(t1SensorOk ? String(tank1Percent) + "%" : "ERR");
    display.println();
    display.print("Dest   (T2): ");
    display.print(t2SensorOk ? String(tank2Percent) + "%" : "ERR");
    display.println();
    display.print("Motor: ");
    display.println(motorOn ? "ON" : "OFF");
  } else if (oledPage == 1) {
    display.println("PAGE 2: WATER FLOW");
    display.println("-------------------");
    display.print("Flow : ");
    display.print(flowRateLpm, 2);
    display.println(" L/min");
    display.print("Total: ");
    display.print(totalLitres, 2);
    display.println(" L");
    display.print("Motor: ");
    display.println(motorOn ? "ON" : "OFF");
  } else {
    display.println("PAGE 3: SYSTEM INFO");
    display.println("-------------------");
    display.print("Mode : ");
    display.println(autoMode ? "AUTO" : "MANUAL");
    display.print("Pump : ");
    display.println(motorOn ? "ON" : "OFF");
    display.print("Cond : ");
    display.println(systemCondition);
  }
  display.display();
}

void handleSerialCommand(String cmd) {
  cmd.trim();
  if (cmd == "CMD:START:MANUAL" || cmd == "CMD:START:AUTO") {
    autoMode = cmd.endsWith("AUTO");
    if (canStartMotor()) {
      setMotorRelay(true, "TRANSFERRING");
    }
  } else if (cmd == "CMD:STOP") {
    autoMode = false;
    setMotorRelay(false, "STANDBY");
  } else if (cmd == "CMD:RESET") {
    resetFlowAndFault();
  } else if (cmd == "CMD:MODE:AUTO") {
    autoMode = true;
  } else if (cmd == "CMD:MODE:MANUAL") {
    autoMode = false;
  }
}

void setup() {
  Serial.begin(115200);

  pinMode(PIN_T1_TRIG, OUTPUT);
  pinMode(PIN_T1_ECHO, INPUT);
  pinMode(PIN_T2_TRIG, OUTPUT);
  pinMode(PIN_T2_ECHO, INPUT);
  pinMode(PIN_FLOW_SENSOR, INPUT_PULLUP);
  pinMode(PIN_RELAY_MOTOR, OUTPUT);
  digitalWrite(PIN_RELAY_MOTOR, HIGH); // Start OFF

  pinMode(PIN_BTN_MOTOR, INPUT_PULLUP);
  pinMode(PIN_BTN_RESET, INPUT_PULLUP);
  pinMode(PIN_BTN_PAGE, INPUT_PULLUP);

  if (display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    display.clearDisplay();
    display.display();
  }

  lastSampleMs = millis();
}

void loop() {
  unsigned long now = millis();

  // Poll YF-S201 on D7 (rising edge)
  int flowPinState = digitalRead(PIN_FLOW_SENSOR);
  if (lastFlowPinState == LOW && flowPinState == HIGH) {
    flowPulseCount++;
  }
  lastFlowPinState = flowPinState;

  handleButtons(now);

  if (Serial.available()) {
    handleSerialCommand(Serial.readStringUntil('\n'));
  }

  // Sample sensors & run safety logic every 1000ms
  if (now - lastSampleMs >= 1000) {
    unsigned long pulses = flowPulseCount;
    flowPulseCount = 0;

    // 450 pulses per litre
    float litresThisSec = pulses / PULSES_PER_LITRE;
    flowRateLpm = litresThisSec * 60.0;
    if (motorOn) {
      totalLitres += litresThisSec;
    }

    int t1 = readTankLevelPercent(PIN_T1_TRIG, PIN_T1_ECHO, TANK1_HEIGHT_CM);
    int t2 = readTankLevelPercent(PIN_T2_TRIG, PIN_T2_ECHO, TANK2_HEIGHT_CM);
    t1SensorOk = (t1 >= 0);
    t2SensorOk = (t2 >= 0);
    if (t1SensorOk) tank1Percent = t1;
    if (t2SensorOk) tank2Percent = t2;

    // Local Safety Protections (active in both AUTO and MANUAL)
    if (motorOn) {
      if (!t1SensorOk || !t2SensorOk) {
        setMotorRelay(false, "SENSOR ERROR");
      } else if (tank1Percent <= THRESH_TANK1_MIN_SAFE_PCT) {
        setMotorRelay(false, "SOURCE LOW");
      } else if (tank2Percent >= THRESH_TANK2_FULL_PCT) {
        setMotorRelay(false, "DESTINATION FULL");
        totalLitres = 0.0; // Reset total litres when Destination reaches 95%
      } else if (pulses == 0) {
        if (noFlowStartMs == 0) noFlowStartMs = now;
        if (now - noFlowStartMs >= NO_FLOW_CUTOFF_MS) {
          flowFault = true;
          setMotorRelay(false, "NO FLOW FAULT");
        }
      } else {
        noFlowStartMs = 0;
        systemCondition = "TRANSFERRING";
      }
    } else if (autoMode && !flowFault) {
      if (t1SensorOk && t2SensorOk &&
          tank2Percent < THRESH_TANK2_START_PCT &&
          tank1Percent > THRESH_TANK1_MIN_SAFE_PCT) {
        setMotorRelay(true, "TRANSFERRING");
      } else if (!t1SensorOk || !t2SensorOk) {
        systemCondition = "SENSOR ERROR";
      } else if (tank1Percent <= THRESH_TANK1_MIN_SAFE_PCT) {
        systemCondition = "SOURCE LOW";
      } else if (tank2Percent >= THRESH_TANK2_FULL_PCT) {
        systemCondition = "DESTINATION FULL";
      } else {
        systemCondition = "STANDBY";
      }
    }

    updateOled();

    // Emit JSON telemetry over USB Serial
    float t1Litres = (tank1Percent / 100.0) * TANK1_CAP_LITRES;
    float t2Litres = (tank2Percent / 100.0) * TANK2_CAP_LITRES;
    unsigned long durationSec = motorOn ? (now - motorStartMs) / 1000 : 0;

    String json = "{";
    json += "\"tank1\":{\"levelPercent\":" + String(tank1Percent) + ",\"waterLitres\":" + String(t1Litres, 1) + ",\"capacityLitres\":" + String(TANK1_CAP_LITRES, 0) + "},";
    json += "\"tank2\":{\"levelPercent\":" + String(tank2Percent) + ",\"waterLitres\":" + String(t2Litres, 1) + ",\"capacityLitres\":" + String(TANK2_CAP_LITRES, 0) + "},";
    json += "\"flow\":{\"rateLpm\":" + String(flowRateLpm, 2) + ",\"totalLitres\":" + String(totalLitres, 2) + "},";
    json += "\"motor\":{\"status\":\"" + String(motorOn ? "ON" : "OFF") + "\",\"mode\":\"" + String(autoMode ? "AUTO" : "MANUAL") + "\",\"sessionDurationSec\":" + String(durationSec) + ",\"lastShutdownReason\":\"" + systemCondition + "\"},";
    json += "\"system\":{\"wifiConnected\":false,\"flowSensorConnected\":true,\"tank1SensorConnected\":" + String(t1SensorOk ? "true" : "false") + ",\"tank2SensorConnected\":" + String(t2SensorOk ? "true" : "false") + "}";
    json += "}";

    Serial.println(json);
    lastSampleMs = now;
  }
}
