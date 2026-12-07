/**
 * Modular Hardware Communication Service Layer
 *
 * Decouples React UI components from the underlying IoT transport.
 * Supports:
 * 1. SIMULATION: Local physics + simulated Arduino safety twin for testing.
 * 2. HARDWARE_REST: HTTP JSON polling against an ESP8266 / Node.js / MQTT bridge API.
 * 3. HARDWARE_WS: Real-time WebSocket stream from an IoT gateway.
 *
 * IMPORTANT: Never fakes a hardware connection. Hardware modes remain in
 * `CONNECTING` or `DISCONNECTED` until real packets are received and validated.
 */

import { SimulationEngine } from './simulationEngine.js';
import { ALERT_SEVERITY, DEFAULT_THRESHOLDS } from '../logic/safetyEngine.js';

export const COMM_MODE = {
  SIMULATION: 'SIMULATION',
  HARDWARE_REST: 'HARDWARE_REST',
  HARDWARE_WS: 'HARDWARE_WS',
  HARDWARE_USB: 'HARDWARE_USB',
};

export const CONNECTION_STATE = {
  SIMULATED: 'SIMULATED',
  CONNECTING: 'CONNECTING',
  CONNECTED: 'CONNECTED',
  DISCONNECTED: 'DISCONNECTED',
  ERROR: 'ERROR',
};

const EMPTY_HARDWARE_TELEMETRY = {
  dataSource: 'HARDWARE',
  timestamp: null,
  tank1: { levelPercent: 0, waterLitres: 0, capacityLitres: 1000 },
  tank2: { levelPercent: 0, waterLitres: 0, capacityLitres: 1000 },
  flow: { rateLpm: 0, totalLitres: 0 },
  motor: {
    status: 'OFF',
    mode: 'MANUAL',
    sessionDurationSec: 0,
    lastShutdownReason: 'Waiting for hardware telemetry',
  },
  system: {
    wifiConnected: false,
    flowSensorConnected: false,
    tank1SensorConnected: false,
    tank2SensorConnected: false,
    rssiDbm: null,
    arduinoUptimeSec: 0,
  },
  noFlowElapsedSec: 0,
};

/**
 * Validates and normalizes incoming hardware JSON payloads into the canonical shape.
 */
export function normalizeHardwarePayload(raw) {
  if (!raw || typeof raw !== 'object' || !raw.tank1 || !raw.tank2) {
    throw new Error('Invalid telemetry payload structure from hardware endpoint.');
  }
  return {
    dataSource: 'HARDWARE',
    timestamp: raw.timestamp || new Date().toISOString(),
    tank1: {
      levelPercent: Number(raw.tank1.levelPercent ?? 0),
      waterLitres: Number(raw.tank1.waterLitres ?? 0),
      capacityLitres: Number(raw.tank1.capacityLitres ?? 1000),
    },
    tank2: {
      levelPercent: Number(raw.tank2.levelPercent ?? 0),
      waterLitres: Number(raw.tank2.waterLitres ?? 0),
      capacityLitres: Number(raw.tank2.capacityLitres ?? 1000),
    },
    flow: {
      rateLpm: Number(raw.flow?.rateLpm ?? 0),
      totalLitres: Number(raw.flow?.totalLitres ?? 0),
    },
    motor: {
      status: raw.motor?.status === 'ON' ? 'ON' : 'OFF',
      mode: raw.motor?.mode === 'AUTO' ? 'AUTO' : 'MANUAL',
      sessionDurationSec: Number(raw.motor?.sessionDurationSec ?? 0),
      lastShutdownReason: raw.motor?.lastShutdownReason || 'Operational',
    },
    system: {
      wifiConnected: Boolean(raw.system?.wifiConnected),
      flowSensorConnected: Boolean(raw.system?.flowSensorConnected),
      tank1SensorConnected: Boolean(raw.system?.tank1SensorConnected),
      tank2SensorConnected: Boolean(raw.system?.tank2SensorConnected),
      rssiDbm: raw.system?.rssiDbm ?? null,
      arduinoUptimeSec: Number(raw.system?.arduinoUptimeSec ?? 0),
    },
    noFlowElapsedSec: Number(raw.noFlowElapsedSec ?? 0),
  };
}

const STORAGE_KEY = 'hydroguard_comm_settings_v1';

function loadSavedSettings() {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSettings(mode, endpointConfig) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ mode, endpointConfig })
    );
  } catch {
    // Ignore storage quota / private mode errors
  }
}

function normalizeHttpBaseUrl(url) {
  const trimmed = String(url || '').trim().replace(/\/+$/, '');
  if (!trimmed) return 'http://192.168.1.50';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export class HardwareCommunicationService {
  constructor() {
    const saved = loadSavedSettings();
    this.mode = saved?.mode && Object.values(COMM_MODE).includes(saved.mode)
      ? saved.mode
      : COMM_MODE.SIMULATION;
    this.connectionState =
      this.mode === COMM_MODE.SIMULATION
        ? CONNECTION_STATE.SIMULATED
        : CONNECTION_STATE.CONNECTING;
    this.connectionError = null;
    this.endpointConfig = {
      restBaseUrl: normalizeHttpBaseUrl(saved?.endpointConfig?.restBaseUrl || 'http://192.168.1.50'),
      wsUrl: saved?.endpointConfig?.wsUrl || 'ws://192.168.1.50:81/ws',
      pollIntervalMs: Number(saved?.endpointConfig?.pollIntervalMs) || 1500,
    };

    this.simulation = new SimulationEngine(DEFAULT_THRESHOLDS);
    this.pollTimer = null;
    this.ws = null;

    this.telemetrySubscribers = new Set();
    this.statusSubscribers = new Set();
    this.alertSubscribers = new Set();
    this.sessionSubscribers = new Set();

    // Bridge simulator streams when in SIMULATION mode
    this.simulation.onTelemetry((snap) => {
      if (this.mode === COMM_MODE.SIMULATION) {
        this.telemetrySubscribers.forEach((cb) => cb(snap));
      }
    });
    this.simulation.onAlert((alert) => {
      if (this.mode === COMM_MODE.SIMULATION) {
        this.alertSubscribers.forEach((cb) => cb(alert));
      }
    });
    this.simulation.onSessionComplete((session) => {
      if (this.mode === COMM_MODE.SIMULATION) {
        this.sessionSubscribers.forEach((cb) => cb(session));
      }
    });
  }

  start() {
    if (this.mode === COMM_MODE.SIMULATION) {
      this.simulation.startLoop();
      this.setConnectionStatus(CONNECTION_STATE.SIMULATED, null);
      return;
    }
    this.setMode(this.mode, this.endpointConfig);
  }

  destroy() {
    this.simulation.stopLoop();
    this.stopHardwareTransports();
  }

  stopHardwareTransports() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.stopUsbSerial();
  }

  async stopUsbSerial() {
    this.usbReading = false;
    try {
      if (this.usbReader) {
        await this.usbReader.cancel();
        this.usbReader = null;
      }
      if (this.usbWriter) {
        await this.usbWriter.close();
        this.usbWriter = null;
      }
      if (this.usbPort) {
        await this.usbPort.close();
        this.usbPort = null;
      }
    } catch {
      // Ignore cleanup errors on disconnect
    }
  }

  setMode(newMode, customEndpointConfig) {
    if (customEndpointConfig) {
      this.endpointConfig = {
        ...this.endpointConfig,
        ...customEndpointConfig,
        restBaseUrl: normalizeHttpBaseUrl(
          customEndpointConfig.restBaseUrl ?? this.endpointConfig.restBaseUrl
        ),
      };
    }
    this.mode = newMode;
    saveSettings(this.mode, this.endpointConfig);
    this.stopHardwareTransports();

    if (newMode === COMM_MODE.SIMULATION) {
      this.simulation.startLoop();
      this.setConnectionStatus(CONNECTION_STATE.SIMULATED, null);
      this.telemetrySubscribers.forEach((cb) => cb(this.simulation.getSnapshot()));
      return;
    }

    // Switching to live hardware mode: pause simulator and start real transport
    this.simulation.stopLoop();
    this.telemetrySubscribers.forEach((cb) => cb({ ...EMPTY_HARDWARE_TELEMETRY }));

    if (newMode === COMM_MODE.HARDWARE_REST) {
      this.startRestPolling();
    } else if (newMode === COMM_MODE.HARDWARE_WS) {
      this.startWebSocket();
    } else if (newMode === COMM_MODE.HARDWARE_USB) {
      this.startUsbSerial();
    }
  }

  async startUsbSerial() {
    if (typeof navigator === 'undefined' || !('serial' in navigator)) {
      this.setConnectionStatus(
        CONNECTION_STATE.ERROR,
        'Web Serial API is not supported in this browser. Use Chrome on Android/Desktop.'
      );
      return;
    }

    this.setConnectionStatus(
      CONNECTION_STATE.CONNECTING,
      'Select Arduino Uno USB OTG port...'
    );

    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 115200 });
      this.usbPort = port;
      this.usbWriter = port.writable.getWriter();
      this.usbReading = true;

      this.setConnectionStatus(CONNECTION_STATE.CONNECTED, null);

      const decoder = new TextDecoderStream();
      port.readable.pipeTo(decoder.writable).catch(() => {});
      const reader = decoder.readable.getReader();
      this.usbReader = reader;

      let buffer = '';
      while (this.usbReading) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value) continue;
        buffer += value;
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('{')) continue;
          try {
            const parsed = JSON.parse(line);
            const normalized = normalizeHardwarePayload(parsed);
            this.telemetrySubscribers.forEach((cb) => cb(normalized));
          } catch {
            // Ignore partial/malformed serial lines
          }
        }
      }
    } catch (err) {
      if (this.mode === COMM_MODE.HARDWARE_USB) {
        this.setConnectionStatus(
          CONNECTION_STATE.ERROR,
          `USB OTG connection failed: ${err.message}`
        );
      }
    }
  }

  setConnectionStatus(state, error = null) {
    this.connectionState = state;
    this.connectionError = error;
    this.statusSubscribers.forEach((cb) =>
      cb({ mode: this.mode, connectionState: state, error, config: this.endpointConfig })
    );
  }

  startRestPolling() {
    this.setConnectionStatus(
      CONNECTION_STATE.CONNECTING,
      `Polling ${this.endpointConfig.restBaseUrl}/api/telemetry...`
    );

    const fetchTelemetry = async () => {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
        const res = await fetch(`${this.endpointConfig.restBaseUrl}/api/telemetry`, {
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (!res.ok) {
          throw new Error(`HTTP ${res.status} from hardware gateway`);
        }

        const json = await res.json();
        const normalized = normalizeHardwarePayload(json);
        this.setConnectionStatus(CONNECTION_STATE.CONNECTED, null);
        this.telemetrySubscribers.forEach((cb) => cb(normalized));
      } catch (err) {
        this.setConnectionStatus(
          CONNECTION_STATE.DISCONNECTED,
          `Hardware unreachable at ${this.endpointConfig.restBaseUrl}/api/telemetry (${err.message}). Verify ESP8266 IP/gateway or switch to Simulation Mode.`
        );
      }
    };

    fetchTelemetry();
    this.pollTimer = setInterval(fetchTelemetry, this.endpointConfig.pollIntervalMs);
  }

  startWebSocket() {
    this.setConnectionStatus(
      CONNECTION_STATE.CONNECTING,
      `Connecting WebSocket to ${this.endpointConfig.wsUrl}...`
    );

    try {
      this.ws = new WebSocket(this.endpointConfig.wsUrl);
      this.ws.onopen = () => {
        this.setConnectionStatus(CONNECTION_STATE.CONNECTED, null);
      };
      this.ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          const normalized = normalizeHardwarePayload(parsed);
          this.telemetrySubscribers.forEach((cb) => cb(normalized));
        } catch (err) {
          this.emitHardwareAlert(
            'Telemetry Parse Error',
            err.message,
            ALERT_SEVERITY.WARNING,
            'PAYLOAD_ERROR'
          );
        }
      };
      this.ws.onerror = () => {
        this.setConnectionStatus(
          CONNECTION_STATE.ERROR,
          `WebSocket error connecting to ${this.endpointConfig.wsUrl}.`
        );
      };
      this.ws.onclose = () => {
        if (this.mode === COMM_MODE.HARDWARE_WS) {
          this.setConnectionStatus(
            CONNECTION_STATE.DISCONNECTED,
            `WebSocket closed (${this.endpointConfig.wsUrl}). Hardware offline.`
          );
        }
      };
    } catch (err) {
      this.setConnectionStatus(CONNECTION_STATE.ERROR, err.message);
    }
  }

  async sendMotorCommand({ command, mode = 'MANUAL' }) {
    if (this.mode === COMM_MODE.SIMULATION) {
      return this.simulation.sendMotorCommand({ command, mode });
    }

    if (this.connectionState !== CONNECTION_STATE.CONNECTED) {
      return {
        ok: false,
        error: 'Cannot send command: physical hardware is not connected.',
      };
    }

    if (this.mode === COMM_MODE.HARDWARE_WS && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'MOTOR_CMD', command, mode }));
      return { ok: true };
    }

    if (this.mode === COMM_MODE.HARDWARE_USB && this.usbWriter) {
      try {
        const serialCmd =
          command === 'START'
            ? `CMD:START:${mode === 'AUTO' ? 'AUTO' : 'MANUAL'}\n`
            : 'CMD:STOP\n';
        await this.usbWriter.write(new TextEncoder().encode(serialCmd));
        return { ok: true };
      } catch (err) {
        return { ok: false, error: `USB Serial write failed: ${err.message}` };
      }
    }

    try {
      const res = await fetch(`${this.endpointConfig.restBaseUrl}/api/motor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command, mode }),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `HTTP ${res.status}`);
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: `Hardware command failed: ${err.message}` };
    }
  }

  async syncThresholds(thresholds) {
    this.simulation.updateThresholds(thresholds);
    if (this.mode === COMM_MODE.SIMULATION) {
      return { ok: true };
    }
    if (this.connectionState !== CONNECTION_STATE.CONNECTED) {
      return { ok: false, error: 'Thresholds saved locally; hardware offline.' };
    }
    try {
      await fetch(`${this.endpointConfig.restBaseUrl}/api/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(thresholds),
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  emitHardwareAlert(title, message, severity, code) {
    this.alertSubscribers.forEach((cb) =>
      cb({
        id: `hw-alert-${Date.now()}`,
        timestamp: new Date().toISOString(),
        title,
        message,
        severity,
        code,
        source: 'HARDWARE GATEWAY',
        acknowledged: false,
      })
    );
  }

  subscribeTelemetry(cb) {
    this.telemetrySubscribers.add(cb);
    return () => this.telemetrySubscribers.delete(cb);
  }

  subscribeStatus(cb) {
    this.statusSubscribers.add(cb);
    cb({
      mode: this.mode,
      connectionState: this.connectionState,
      error: this.connectionError,
      config: this.endpointConfig,
    });
    return () => this.statusSubscribers.delete(cb);
  }

  subscribeAlerts(cb) {
    this.alertSubscribers.add(cb);
    return () => this.alertSubscribers.delete(cb);
  }

  subscribeSessions(cb) {
    this.sessionSubscribers.add(cb);
    return () => this.sessionSubscribers.delete(cb);
  }
}

export const hardwareService = new HardwareCommunicationService();
