# HydroGuard — Smart Dual-Tank Water Transfer, Monitoring & Protection System

A responsive industrial IoT dashboard and native Android app (built with React, Vite, Recharts, and Capacitor) for real-time dual-tank water level monitoring, live water flow tracking, animated transfer visualization, motor control, and automatic hardware safety protection over local Wi-Fi (ESP32 / Arduino Uno + ESP8266).

## Features

- **Dual-Tank Monitoring**: Live percentage, volume (L), capacity, animated water levels, and low-water / almost-full / full warnings for Tank 1 (Source) and Tank 2 (Destination).
- **Animated Hydraulic Transfer Schematic**: Responsive horizontal desktop SVG and vertical mobile pipeline (`Tank 1 -> Flow Sensor -> Motor/Pump -> Tank 2`) reactive to real telemetry (`motor.status === "ON"` and `flow.rateLpm > 0`).
- **Live Flow & Motor Control**: Real-time flow rate (`L/min`), transferred litres (`L`), session duration, operator confirmation dialog, `MANUAL`/`AUTO` mode selection, and configurable safety thresholds.
- **Automatic Safety Protection**: Tank 1 empty/low-water cutoff, Tank 2 almost-full warning & full cutoff, dry-run / no-flow protection, and sensor/Wi-Fi fault interlocks.
- **Simulation & Fault Injection Mode**: Built-in hydraulic simulator (`Test Faults`) to demonstrate all safety conditions without physical hardware.
- **ESP32 / Arduino Local Wi-Fi Integration**: Supports HTTP REST polling (`GET /api/telemetry`, `POST /api/motor`, `POST /api/config`) and WebSockets (`ws://...`) with cleartext LAN access enabled in Capacitor Android (`CapacitorHttp`, `usesCleartextTraffic`).
- **Monitoring History & Alerts**: Real-time level & flow charts, session history log, and filterable severity alerts.

## Project Structure

- `src/components/` — `Dashboard`, `TankMonitoring`, `WaterFlowAnimation`, `FlowMonitoring`, `MotorControl`, `SafetyStatus`, `Alerts`, `History`, `HardwareIntegrationModal`
- `src/services/` — `hardwareCommunication.js`, `simulationEngine.js`
- `src/logic/` — `safetyEngine.js`
- `arduino/` — `water_transfer_controller.ino` reference firmware
- `android/` — Capacitor Android native project (`com.example.app`)
- `tests/` — Unit tests for safety interlocks and simulation (`node --test`)

## Local Development & Testing

```bash
npm install
npm run dev
npm run lint
node --test tests/safetyAndSimulation.test.mjs
```

## Building the Android Debug APK (via USB, Offline / Local Wi-Fi)

```bash
npm run build
npx cap sync android
cd android
.\gradlew.bat assembleDebug
```

The debug APK will be generated at:
`android/app/build/outputs/apk/debug/app-debug.apk`

Install directly to an Android phone connected via USB (with USB Debugging enabled):

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```
