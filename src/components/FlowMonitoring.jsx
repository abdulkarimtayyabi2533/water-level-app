import React from 'react';
import { formatDuration } from '../utils/formatters';

export function FlowMonitoring({ telemetry, safety }) {
  const { flow, motor, system } = telemetry;
  const isMotorOn = motor.status === 'ON';

  return (
    <section className="panel" aria-label="Live Water Flow Monitoring">
      <div className="panel-header">
        <h2 className="panel-title">Live Flow Monitoring</h2>
        <span
          style={{
            fontSize: 12,
            color: !system.flowSensorConnected
              ? '#fca5a5'
              : safety.isNoFlowWarning
              ? '#fcd34d'
              : '#6ee7b7',
          }}
        >
          {!system.flowSensorConnected
            ? 'Flow Sensor Offline'
            : safety.isNoFlowWarning
            ? 'No Flow Detected'
            : 'Flow Sensor OK'}
        </span>
      </div>

      <div className="panel-body">
        <div className="flow-kpi-grid">
          <div className="kpi-tile">
            <div className="kpi-label">Flow Rate</div>
            <div className="kpi-value tabular-nums">
              {system.flowSensorConnected ? flow.rateLpm.toFixed(1) : '--'}
              <span className="kpi-unit">L/min</span>
            </div>
          </div>

          <div className="kpi-tile">
            <div className="kpi-label">Transferred Water</div>
            <div className="kpi-value tabular-nums">
              {flow.totalLitres.toFixed(1)}
              <span className="kpi-unit">L</span>
            </div>
          </div>

          <div className="kpi-tile">
            <div className="kpi-label">Motor Status</div>
            <div
              className="kpi-value"
              style={{ fontSize: 20, color: isMotorOn ? '#6ee7b7' : 'var(--text-secondary)' }}
            >
              {motor.status}
              <span className="kpi-unit">({motor.mode})</span>
            </div>
          </div>

          <div className="kpi-tile">
            <div className="kpi-label">Session Duration</div>
            <div className="kpi-value tabular-nums mono" style={{ fontSize: 20 }}>
              {formatDuration(motor.sessionDurationSec)}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
