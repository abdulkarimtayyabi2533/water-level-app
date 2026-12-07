import React, { useState } from 'react';
import { Cpu, X } from 'lucide-react';
import { COMM_MODE } from '../services/hardwareCommunication';

const SAMPLE_PAYLOAD = `{
  "tank1": { "levelPercent": 65, "waterLitres": 650, "capacityLitres": 1000 },
  "tank2": { "levelPercent": 75, "waterLitres": 750, "capacityLitres": 1000 },
  "flow":  { "rateLpm": 5.2, "totalLitres": 18.5 },
  "motor": { "status": "ON", "mode": "MANUAL", "sessionDurationSec": 272 },
  "system": {
    "wifiConnected": true,
    "flowSensorConnected": true,
    "tank1SensorConnected": true,
    "tank2SensorConnected": true
  }
}`;

export function HardwareIntegrationModal({
  onClose,
  currentMode,
  endpointConfig,
  onApplyConfig,
}) {
  const [mode, setMode] = useState(currentMode);
  const [restBaseUrl, setRestBaseUrl] = useState(endpointConfig.restBaseUrl);
  const [wsUrl, setWsUrl] = useState(endpointConfig.wsUrl);
  const [pollIntervalMs, setPollIntervalMs] = useState(endpointConfig.pollIntervalMs);

  const applyPresetIp = (ip) => {
    setRestBaseUrl(`http://${ip}`);
    setWsUrl(`ws://${ip}:81/ws`);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onApplyConfig(mode, {
      restBaseUrl: restBaseUrl.trim().replace(/\/$/, ''),
      wsUrl: wsUrl.trim(),
      pollIntervalMs: Math.max(500, Number(pollIntervalMs) || 1500),
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="hw-modal-title">
      <div className="modal-card wide">
        <div className="panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Cpu size={17} color="var(--accent-water-bright)" />
            <h3 id="hw-modal-title" className="panel-title">
              Hardware Setup (ESP32 / Arduino Wi-Fi)
            </h3>
          </div>
          <button type="button" className="btn-ghost" onClick={onClose} aria-label="Close modal">
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-scroll-body">
          <div className="threshold-grid">
            <label className="field-group">
              <span className="field-label">Active Communication Transport</span>
              <select
                className="field-input"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                <option value={COMM_MODE.SIMULATION}>Simulation Mode (No Hardware)</option>
                <option value={COMM_MODE.HARDWARE_USB}>Arduino USB OTG (Direct Serial)</option>
                <option value={COMM_MODE.HARDWARE_REST}>ESP32 / ESP8266 REST API (HTTP JSON)</option>
                <option value={COMM_MODE.HARDWARE_WS}>ESP32 / ESP8266 WebSocket Stream</option>
              </select>
            </label>

            <label className="field-group">
              <span className="field-label">REST Polling Interval (ms)</span>
              <input
                type="number"
                min={500}
                max={10000}
                className="field-input"
                value={pollIntervalMs}
                onChange={(e) => setPollIntervalMs(e.target.value)}
              />
            </label>

            <label className="field-group">
              <span className="field-label">ESP32 Local Wi-Fi Base URL</span>
              <input
                type="text"
                className="field-input"
                value={restBaseUrl}
                onChange={(e) => setRestBaseUrl(e.target.value)}
                placeholder="http://192.168.1.50"
              />
            </label>

            <label className="field-group">
              <span className="field-label">WebSocket Endpoint URL</span>
              <input
                type="text"
                className="field-input"
                value={wsUrl}
                onChange={(e) => setWsUrl(e.target.value)}
                placeholder="ws://192.168.1.50:81/ws"
              />
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Quick presets:</span>
            <button
              type="button"
              className="btn-sim"
              onClick={() => applyPresetIp('192.168.4.1')}
            >
              ESP32 Hotspot (192.168.4.1)
            </button>
            <button
              type="button"
              className="btn-sim"
              onClick={() => applyPresetIp('192.168.1.50')}
            >
              Router LAN (192.168.1.50)
            </button>
          </div>

          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            <strong>Local Wi-Fi Integration:</strong> Ensure your Android phone and ESP32 are
            on the same Wi-Fi network (or connected directly to the ESP32 AP). Your ESP32 web server
            should expose <code className="mono">GET /api/telemetry</code> and{' '}
            <code className="mono">POST /api/motor</code> over HTTP. Settings are saved on your
            device automatically.
          </div>

          <div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>
              Expected JSON Telemetry Schema
            </div>
            <pre className="code-block">{SAMPLE_PAYLOAD}</pre>
          </div>

          <div className="modal-footer" style={{ padding: '12px 0 0', borderTop: '1px solid var(--border-subtle)' }}>
            <button type="button" className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save &amp; Apply Mode
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
