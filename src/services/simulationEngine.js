/**
 * Hydraulic & Arduino Firmware Twin Simulation Engine
 *
 * Used ONLY when the user selects Simulation Mode for testing and university
 * demonstrations without physical Arduino Uno / ESP8266 hardware attached.
 * All readings generated here are explicitly tagged `dataSource: 'SIMULATED'`.
 */

import { ALERT_SEVERITY } from '../logic/safetyEngine.js';

const TICK_MS = 1000;
const NOMINAL_FLOW_LPM = 5.4;

export class SimulationEngine {
  constructor(initialThresholds) {
    this.thresholds = { ...initialThresholds };
    this.listeners = new Set();
    this.alertListeners = new Set();
    this.sessionListeners = new Set();
    this.timerId = null;

    this.resetState();
  }

  resetState() {
    this.state = {
      dataSource: 'SIMULATED',
      timestamp: new Date().toISOString(),
      tank1: {
        levelPercent: 68,
        waterLitres: 680,
        capacityLitres: 1000,
      },
      tank2: {
        levelPercent: 42,
        waterLitres: 420,
        capacityLitres: 1000,
      },
      flow: {
        rateLpm: 0,
        totalLitres: 0,
      },
      motor: {
        status: 'OFF',
        mode: 'MANUAL',
        sessionDurationSec: 0,
        lastShutdownReason: 'Ready — Standby',
      },
      system: {
        wifiConnected: true,
        flowSensorConnected: true,
        tank1SensorConnected: true,
        tank2SensorConnected: true,
        rssiDbm: -54,
        arduinoUptimeSec: 1842,
      },
    };

    // Fault injection flags for demonstration/testing
    this.faults = {
      dryRunNoFlow: false,
    };

    // Active session metadata
    this.activeSession = null;
    this.noFlowCounterSec = 0;
    this.warnedTank1Low = false;
    this.warnedTank2AlmostFull = false;
    this.warnedNoFlow = false;
  }

  updateThresholds(newThresholds) {
    this.thresholds = { ...this.thresholds, ...newThresholds };
  }

  onTelemetry(cb) {
    this.listeners.add(cb);
    cb(this.getSnapshot());
    return () => this.listeners.delete(cb);
  }

  onAlert(cb) {
    this.alertListeners.add(cb);
    return () => this.alertListeners.delete(cb);
  }

  onSessionComplete(cb) {
    this.sessionListeners.add(cb);
    return () => this.sessionListeners.delete(cb);
  }

  emitTelemetry() {
    const snap = this.getSnapshot();
    this.listeners.forEach((cb) => cb(snap));
  }

  emitAlert(title, message, severity, code) {
    const alert = {
      id: `sim-alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      title,
      message,
      severity,
      code,
      source: 'SIMULATED ARDUINO',
      acknowledged: false,
    };
    this.alertListeners.forEach((cb) => cb(alert));
  }

  getSnapshot() {
    return {
      ...structuredClone(this.state),
      noFlowElapsedSec: this.noFlowCounterSec,
      faults: { ...this.faults },
    };
  }

  startLoop() {
    if (this.timerId) return;
    this.timerId = setInterval(() => this.tick(), TICK_MS);
  }

  stopLoop() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  /**
   * Simulates sending a motor command to Arduino Uno over ESP8266.
   * Note: Even when WiFi is simulated as dropped, local Arduino safety continues!
   */
  sendMotorCommand({ command, mode = 'MANUAL' }) {
    if (!this.state.system.wifiConnected) {
      return {
        ok: false,
        error: 'ESP8266 WiFi link offline — command could not reach Arduino Uno.',
      };
    }

    if (command === 'START') {
      if (
        !this.state.system.tank1SensorConnected ||
        !this.state.system.tank2SensorConnected ||
        !this.state.system.flowSensorConnected
      ) {
        this.emitAlert(
          'Start Rejected – Sensor Offline',
          'Arduino rejected motor start because one or more required sensors are disconnected.',
          ALERT_SEVERITY.CRITICAL,
          'SENSOR_ERROR'
        );
        return { ok: false, error: 'Required sensor disconnected.' };
      }

      if (this.state.tank1.levelPercent <= this.thresholds.tank1MinSafePercent) {
        this.emitAlert(
          'Start Rejected – Tank 1 Low',
          `Arduino safety interlock blocked start: Tank 1 is at ${this.state.tank1.levelPercent.toFixed(1)}% (min ${this.thresholds.tank1MinSafePercent}%).`,
          ALERT_SEVERITY.CRITICAL,
          'TANK1_LOW_BLOCK'
        );
        return { ok: false, error: 'Tank 1 has insufficient water.' };
      }

      if (this.state.tank2.levelPercent >= this.thresholds.tank2FullPercent) {
        this.emitAlert(
          'Start Rejected – Tank 2 Full',
          `Arduino safety interlock blocked start: Tank 2 is at ${this.state.tank2.levelPercent.toFixed(1)}% (max ${this.thresholds.tank2FullPercent}%).`,
          ALERT_SEVERITY.CRITICAL,
          'TANK2_FULL_BLOCK'
        );
        return { ok: false, error: 'Tank 2 is already full.' };
      }

      if (this.state.motor.status === 'ON') {
        return { ok: true, message: 'Motor already running.' };
      }

      this.state.motor.status = 'ON';
      this.state.motor.mode = mode;
      this.state.motor.sessionDurationSec = 0;
      this.state.flow.totalLitres = 0;
      this.noFlowCounterSec = 0;
      this.warnedNoFlow = false;
      this.activeSession = {
        startedAt: new Date().toISOString(),
        startTank1Percent: Number(this.state.tank1.levelPercent.toFixed(1)),
        startTank2Percent: Number(this.state.tank2.levelPercent.toFixed(1)),
        flowSamples: [],
      };

      this.emitAlert(
        'Motor Started',
        `Transfer relay energized in ${mode} mode. Pumping from Tank 1 to Tank 2.`,
        ALERT_SEVERITY.INFO,
        'MOTOR_STARTED'
      );
      this.emitTelemetry();
      return { ok: true };
    }

    if (command === 'STOP') {
      if (this.state.motor.status === 'OFF') {
        return { ok: true, message: 'Motor already stopped.' };
      }
      this.stopMotor('Manual Operator Stop', ALERT_SEVERITY.INFO, false);
      return { ok: true };
    }

    return { ok: false, error: 'Unknown motor command.' };
  }

  stopMotor(reason, severity = ALERT_SEVERITY.WARNING, isAutoShutdown = false) {
    const durationSec = this.state.motor.sessionDurationSec;
    const transferredLitres = Number(this.state.flow.totalLitres.toFixed(2));
    const samples = this.activeSession?.flowSamples || [];
    const avgFlow =
      samples.length > 0
        ? Number((samples.reduce((a, b) => a + b, 0) / samples.length).toFixed(2))
        : 0;

    if (this.activeSession) {
      const completedSession = {
        id: `sess-${Date.now()}`,
        timestamp: this.activeSession.startedAt,
        startTank1Percent: this.activeSession.startTank1Percent,
        startTank2Percent: this.activeSession.startTank2Percent,
        endTank1Percent: Number(this.state.tank1.levelPercent.toFixed(1)),
        endTank2Percent: Number(this.state.tank2.levelPercent.toFixed(1)),
        transferredLitres,
        avgFlowRateLpm: avgFlow,
        durationSec,
        shutdownReason: reason,
        isSimulated: true,
      };
      this.sessionListeners.forEach((cb) => cb(completedSession));
    }

    this.state.motor.status = 'OFF';
    this.state.motor.lastShutdownReason = reason;
    this.state.flow.rateLpm = 0;
    this.noFlowCounterSec = 0;
    this.warnedNoFlow = false;
    this.activeSession = null;

    if (isAutoShutdown) {
      this.emitAlert('Automatic Safety Shutdown', reason, severity, 'AUTO_SHUTDOWN');
    } else {
      this.emitAlert('Motor Stopped', reason, severity, 'MOTOR_STOPPED');
    }

    this.emitTelemetry();
  }

  /**
   * 1-second physics & simulated Arduino safety loop
   */
  tick() {
    this.state.timestamp = new Date().toISOString();
    this.state.system.arduinoUptimeSec += 1;

    // 1. Check early threshold warnings regardless of motor state
    if (
      this.state.tank1.levelPercent <= this.thresholds.tank1LowWarnPercent &&
      !this.warnedTank1Low
    ) {
      this.warnedTank1Low = true;
      const isEmpty = this.state.tank1.levelPercent <= this.thresholds.tank1MinSafePercent;
      this.emitAlert(
        isEmpty ? 'Tank 1 Empty / Critical Low' : 'Tank 1 Low Water Warning',
        `Tank 1 source level dropped to ${this.state.tank1.levelPercent.toFixed(1)}% (${this.state.tank1.waterLitres.toFixed(0)} L).`,
        isEmpty ? ALERT_SEVERITY.CRITICAL : ALERT_SEVERITY.WARNING,
        isEmpty ? 'TANK1_EMPTY' : 'TANK1_LOW'
      );
    } else if (this.state.tank1.levelPercent > this.thresholds.tank1LowWarnPercent + 2) {
      this.warnedTank1Low = false;
    }

    if (
      this.state.tank2.levelPercent >= this.thresholds.tank2WarnPercent &&
      !this.warnedTank2AlmostFull
    ) {
      this.warnedTank2AlmostFull = true;
      this.emitAlert(
        'Tank 2 Almost Full Warning',
        `Destination Tank 2 reached ${this.state.tank2.levelPercent.toFixed(1)}% (warning threshold ${this.thresholds.tank2WarnPercent}%).`,
        ALERT_SEVERITY.WARNING,
        'TANK2_ALMOST_FULL'
      );
    } else if (this.state.tank2.levelPercent < this.thresholds.tank2WarnPercent - 2) {
      this.warnedTank2AlmostFull = false;
    }

    // 2. If motor is ON, simulate flow & Arduino autonomous safety checks
    if (this.state.motor.status === 'ON') {
      this.state.motor.sessionDurationSec += 1;

      // Check sensor integrity
      if (
        !this.state.system.tank1SensorConnected ||
        !this.state.system.tank2SensorConnected ||
        !this.state.system.flowSensorConnected
      ) {
        this.stopMotor(
          'Motor Automatically Stopped – Critical sensor signal lost.',
          ALERT_SEVERITY.CRITICAL,
          true
        );
        return;
      }

      // Calculate flow rate (L/min)
      if (this.faults.dryRunNoFlow) {
        this.state.flow.rateLpm = 0;
        this.noFlowCounterSec += 1;
      } else {
        // Accelerated hydraulic transfer factor (12x) for smooth university demo visibility,
        // while keeping displayed L/min realistic (approx 5.0 - 5.6 L/min).
        const jitter = (Math.random() - 0.5) * 0.36;
        const rateLpm = Number((NOMINAL_FLOW_LPM + jitter).toFixed(2));
        this.state.flow.rateLpm = rateLpm;
        this.noFlowCounterSec = 0;
        this.warnedNoFlow = false;

        // Volume moved per second in L (scaled 20x in simulation so tank gauges visibly respond during live demo)
        const demoStepLitres = (rateLpm / 60) * 20;
        const transferable = Math.min(
          demoStepLitres,
          this.state.tank1.waterLitres,
          this.state.tank2.capacityLitres - this.state.tank2.waterLitres
        );

        this.state.tank1.waterLitres = Math.max(0, this.state.tank1.waterLitres - transferable);
        this.state.tank2.waterLitres = Math.min(
          this.state.tank2.capacityLitres,
          this.state.tank2.waterLitres + transferable
        );

        this.state.tank1.levelPercent = Number(
          ((this.state.tank1.waterLitres / this.state.tank1.capacityLitres) * 100).toFixed(1)
        );
        this.state.tank2.levelPercent = Number(
          ((this.state.tank2.waterLitres / this.state.tank2.capacityLitres) * 100).toFixed(1)
        );

        this.state.flow.totalLitres = Number(
          (this.state.flow.totalLitres + transferable).toFixed(2)
        );
        if (this.activeSession) {
          this.activeSession.flowSamples.push(rateLpm);
        }
      }

      // Condition 1: Tank 1 Empty / Low Water
      if (this.state.tank1.levelPercent <= this.thresholds.tank1MinSafePercent) {
        this.stopMotor(
          'Motor Automatically Stopped – Tank 1 has insufficient water.',
          ALERT_SEVERITY.CRITICAL,
          true
        );
        return;
      }

      // Condition 3: Tank 2 Full
      if (this.state.tank2.levelPercent >= this.thresholds.tank2FullPercent) {
        this.stopMotor(
          'Motor Automatically Stopped – Tank 2 is full.',
          ALERT_SEVERITY.CRITICAL,
          true
        );
        return;
      }

      // Condition 4: Motor ON but No Water Flow
      if (
        this.noFlowCounterSec >= this.thresholds.noFlowGraceSeconds &&
        !this.warnedNoFlow
      ) {
        this.warnedNoFlow = true;
        this.emitAlert(
          'No Water Flow Detected',
          `Motor is energized but flow sensor reads 0.0 L/min for ${this.noFlowCounterSec}s. Check prime, intake valve, or pipe blockage.`,
          ALERT_SEVERITY.WARNING,
          'NO_FLOW_WARNING'
        );
      }

      if (
        this.thresholds.noFlowAutoShutdown &&
        this.noFlowCounterSec >= this.thresholds.noFlowShutdownSeconds
      ) {
        this.stopMotor(
          `Motor Automatically Stopped – No water flow detected for ${this.thresholds.noFlowShutdownSeconds}s (dry-run protection).`,
          ALERT_SEVERITY.CRITICAL,
          true
        );
        return;
      }
    } else {
      this.state.flow.rateLpm = 0;
    }

    this.emitTelemetry();
  }

  // --- Simulation Demo & Fault Injection Controls ---

  setTankLevel(tankKey, percent) {
    const clamped = Math.max(0, Math.min(100, Number(percent)));
    const target = this.state[tankKey];
    if (!target) return;
    target.levelPercent = Number(clamped.toFixed(1));
    target.waterLitres = Number(((clamped / 100) * target.capacityLitres).toFixed(1));
    this.emitTelemetry();
  }

  toggleNoFlowFault(enabled) {
    this.faults.dryRunNoFlow = enabled;
    if (!enabled) {
      this.noFlowCounterSec = 0;
      this.warnedNoFlow = false;
    }
    this.emitTelemetry();
  }

  toggleSensorConnection(sensorKey) {
    const map = {
      flow: 'flowSensorConnected',
      tank1: 'tank1SensorConnected',
      tank2: 'tank2SensorConnected',
    };
    const field = map[sensorKey];
    if (!field) return;
    const nextVal = !this.state.system[field];
    this.state.system[field] = nextVal;

    this.emitAlert(
      nextVal ? 'Sensor Restored' : 'Sensor Signal Lost',
      `${sensorKey.toUpperCase()} sensor ${nextVal ? 'reconnected and calibrated' : 'disconnected or reading invalid values'}.`,
      nextVal ? ALERT_SEVERITY.SUCCESS : ALERT_SEVERITY.CRITICAL,
      nextVal ? 'SENSOR_RESTORED' : 'SENSOR_ERROR'
    );
    this.emitTelemetry();
  }

  toggleWifiConnection() {
    const nextVal = !this.state.system.wifiConnected;
    this.state.system.wifiConnected = nextVal;
    this.emitAlert(
      nextVal ? 'ESP8266 WiFi Reconnected' : 'ESP8266 WiFi Disconnected',
      nextVal
        ? 'Wireless telemetry link restored between Arduino Uno and dashboard.'
        : 'WiFi connection lost. Arduino Uno continues local autonomous safety protection.',
      nextVal ? ALERT_SEVERITY.SUCCESS : ALERT_SEVERITY.CRITICAL,
      nextVal ? 'WIFI_RESTORED' : 'WIFI_DISCONNECTED'
    );
    this.emitTelemetry();
  }
}
