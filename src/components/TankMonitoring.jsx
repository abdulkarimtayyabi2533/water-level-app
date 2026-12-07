import React from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';

function TankCard({ title, tank, sensorConnected, status, thresholds, isSource }) {
  const pct = Math.max(0, Math.min(100, Number(tank.levelPercent || 0)));

  let cardStatusClass = '';
  let fillClass = '';
  let warningBanner = null;

  if (!sensorConnected) {
    cardStatusClass = 'status-danger';
    fillClass = 'danger';
    warningBanner = {
      tone: 'danger',
      icon: <ShieldAlert size={15} />,
      text: 'Level sensor disconnected — motor locked.',
    };
  } else if (isSource) {
    if (status === 'CRITICAL_LOW') {
      cardStatusClass = 'status-danger';
      fillClass = 'danger';
      warningBanner = {
        tone: 'danger',
        icon: <ShieldAlert size={15} />,
        text: `Low water cutoff (≤ ${thresholds.tank1MinSafePercent}%) — Motor stopped.`,
      };
    } else if (status === 'LOW_WARNING') {
      cardStatusClass = 'status-warn';
      fillClass = 'warn';
      warningBanner = {
        tone: 'warn',
        icon: <AlertTriangle size={15} />,
        text: `Low water warning (≤ ${thresholds.tank1LowWarnPercent}%).`,
      };
    }
  } else {
    if (status === 'FULL') {
      cardStatusClass = 'status-danger';
      fillClass = 'danger';
      warningBanner = {
        tone: 'danger',
        icon: <ShieldAlert size={15} />,
        text: `Tank full (≥ ${thresholds.tank2FullPercent}%) — Motor stopped.`,
      };
    } else if (status === 'ALMOST_FULL') {
      cardStatusClass = 'status-warn';
      fillClass = 'warn';
      warningBanner = {
        tone: 'warn',
        icon: <AlertTriangle size={15} />,
        text: `Tank almost full (≥ ${thresholds.tank2WarnPercent}%).`,
      };
    }
  }

  return (
    <article className={`tank-card ${cardStatusClass}`}>
      <div className="tank-head">
        <h2 className="panel-title">{title}</h2>
        <span style={{ fontSize: 12, color: sensorConnected ? '#6ee7b7' : '#fca5a5' }}>
          {sensorConnected ? 'Sensor OK' : 'Sensor Offline'}
        </span>
      </div>

      <div className="tank-visual-row">
        <div
          className="tank-vessel"
          role="meter"
          aria-label={`${title} water level`}
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          {isSource ? (
            <div
              className="tank-threshold-line danger"
              style={{ bottom: `${thresholds.tank1MinSafePercent}%` }}
              title={`Minimum safe level: ${thresholds.tank1MinSafePercent}%`}
            />
          ) : (
            <>
              <div
                className="tank-threshold-line"
                style={{ bottom: `${thresholds.tank2WarnPercent}%` }}
                title={`Almost full warning: ${thresholds.tank2WarnPercent}%`}
              />
              <div
                className="tank-threshold-line danger"
                style={{ bottom: `${thresholds.tank2FullPercent}%` }}
                title={`Full cutoff: ${thresholds.tank2FullPercent}%`}
              />
            </>
          )}

          <div className={`tank-water-fill ${fillClass}`} style={{ height: `${pct}%` }}>
            <div className="tank-wave" />
          </div>
        </div>

        <div className="tank-metrics">
          <div className="tank-percent tabular-nums">
            {pct.toFixed(1)}
            <span style={{ fontSize: 18, color: 'var(--text-muted)', marginLeft: 3 }}>%</span>
          </div>
          <div className="tank-litres-text tabular-nums">
            <strong style={{ color: 'var(--text-primary)', fontSize: 16 }}>
              {Number(tank.waterLitres || 0).toFixed(0)} L
            </strong>{' '}
            / {Number(tank.capacityLitres || 0).toFixed(0)} L capacity
          </div>
        </div>
      </div>

      {warningBanner && (
        <div className={`tank-alert-note ${warningBanner.tone}`}>
          {warningBanner.icon}
          <span>{warningBanner.text}</span>
        </div>
      )}
    </article>
  );
}

export function TankMonitoring({ telemetry, safety, thresholds }) {
  return (
    <section aria-label="Dual Tank Level Monitoring" className="grid-two">
      <TankCard
        title="Tank 1 — Source Tank"
        tank={telemetry.tank1}
        sensorConnected={telemetry.system.tank1SensorConnected}
        status={safety.tank1Status}
        thresholds={thresholds}
        isSource={true}
      />
      <TankCard
        title="Tank 2 — Destination Tank"
        tank={telemetry.tank2}
        sensorConnected={telemetry.system.tank2SensorConnected}
        status={safety.tank2Status}
        thresholds={thresholds}
        isSource={false}
      />
    </section>
  );
}
