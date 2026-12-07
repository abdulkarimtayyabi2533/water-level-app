import React from 'react';
import { CheckCircle2, AlertTriangle, ShieldAlert } from 'lucide-react';

export function SafetyStatus({ telemetry, safety, thresholds }) {
  const { system } = telemetry;

  const items = [
    {
      label: `Tank 1 Guard (>${thresholds.tank1MinSafePercent}%)`,
      state:
        safety.tank1Status === 'CRITICAL_LOW'
          ? 'tripped'
          : safety.tank1Status === 'LOW_WARNING'
          ? 'warning'
          : 'ok',
      statusText:
        safety.tank1Status === 'CRITICAL_LOW'
          ? 'Cutoff'
          : safety.tank1Status === 'LOW_WARNING'
          ? 'Low'
          : 'OK',
    },
    {
      label: `Tank 2 Guard (<${thresholds.tank2FullPercent}%)`,
      state:
        safety.tank2Status === 'FULL'
          ? 'tripped'
          : safety.tank2Status === 'ALMOST_FULL'
          ? 'warning'
          : 'ok',
      statusText:
        safety.tank2Status === 'FULL'
          ? 'Full'
          : safety.tank2Status === 'ALMOST_FULL'
          ? 'Near Full'
          : 'OK',
    },
    {
      label: 'Dry-Run Flow Guard',
      state: safety.isNoFlowFault
        ? 'tripped'
        : safety.isNoFlowWarning
        ? 'warning'
        : 'ok',
      statusText: safety.isNoFlowFault
        ? 'Tripped'
        : safety.isNoFlowWarning
        ? 'No Flow'
        : 'OK',
    },
    {
      label: 'Sensors & WiFi',
      state: !safety.allSensorsOk || !system.wifiConnected ? 'tripped' : 'ok',
      statusText: !safety.allSensorsOk
        ? 'Sensor Err'
        : !system.wifiConnected
        ? 'WiFi Off'
        : 'OK',
    },
  ];

  return (
    <section aria-label="Automatic Safety Protection Status" className="safety-strip">
      {items.map((item) => (
        <div
          key={item.label}
          className={`safety-chip ${
            item.state === 'tripped' ? 'tripped' : item.state === 'warning' ? 'warning' : ''
          }`}
        >
          <span style={{ color: 'var(--text-secondary)' }}>{item.label}</span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontWeight: 600,
              color:
                item.state === 'tripped'
                  ? '#fca5a5'
                  : item.state === 'warning'
                  ? '#fcd34d'
                  : '#6ee7b7',
            }}
          >
            {item.state === 'tripped' ? (
              <ShieldAlert size={13} />
            ) : item.state === 'warning' ? (
              <AlertTriangle size={13} />
            ) : (
              <CheckCircle2 size={13} />
            )}
            {item.statusText}
          </span>
        </div>
      ))}
    </section>
  );
}
