import React from 'react';
import { Activity, AlertTriangle } from 'lucide-react';

function VerticalPipeBridge({ height = 36, isFlowing, isMotorOn, label }) {
  return (
    <div className="mob-pipe-bridge" style={{ height }}>
      <svg
        width="32"
        height={height}
        viewBox={`0 0 32 ${height}`}
        aria-hidden="true"
        style={{ display: 'block' }}
      >
        <line
          x1="16"
          y1="0"
          x2="16"
          y2={height}
          stroke="#1e293b"
          strokeWidth="14"
        />
        <line
          x1="16"
          y1="0"
          x2="16"
          y2={height}
          stroke={isFlowing ? '#06b6d4' : isMotorOn ? '#f59e0b' : '#334155'}
          strokeWidth="7"
          opacity={isFlowing ? 0.92 : 0.45}
        />
        {isFlowing && (
          <>
            <line
              x1="16"
              y1="0"
              x2="16"
              y2={height}
              stroke="#a5f3fc"
              strokeWidth="3"
              className="pipe-flow-dash"
            />
            <circle cx="16" r="3" fill="#ecfeff">
              <animate
                attributeName="cy"
                from="0"
                to={height}
                dur="1.1s"
                repeatCount="indefinite"
              />
            </circle>
          </>
        )}
      </svg>
      {label && (
        <span
          className="mob-pipe-label"
          style={{ color: isFlowing ? '#22d3ee' : 'var(--text-faint)' }}
        >
          {label}
        </span>
      )}
    </div>
  );
}

export function WaterFlowAnimation({ telemetry, safety }) {
  const { tank1, tank2, flow, motor, system } = telemetry;
  const isMotorOn = motor.status === 'ON';
  const isFlowing = isMotorOn && flow.rateLpm > 0.25 && system.flowSensorConnected;

  const t1Pct = Math.max(0, Math.min(100, tank1.levelPercent));
  const t2Pct = Math.max(0, Math.min(100, tank2.levelPercent));

  const t1Color =
    safety.tank1Status === 'CRITICAL_LOW'
      ? '#ef4444'
      : safety.tank1Status === 'LOW_WARNING'
      ? '#f59e0b'
      : '#06b6d4';

  const t2Color =
    safety.tank2Status === 'FULL'
      ? '#ef4444'
      : safety.tank2Status === 'ALMOST_FULL'
      ? '#f59e0b'
      : '#06b6d4';

  // Desktop SVG dimensions (horizontal)
  const dTankH = 136;
  const dT1FillH = (t1Pct / 100) * dTankH;
  const dT1FillY = 186 - dT1FillH;
  const dT2FillH = (t2Pct / 100) * dTankH;
  const dT2FillY = 186 - dT2FillH;

  const flowLabelText = system.flowSensorConnected
    ? `${flow.rateLpm.toFixed(1)} L/min`
    : 'Offline';

  return (
    <section className="panel" aria-label="Water Transfer Pipeline">
      <div className="panel-header">
        <h2 className="panel-title">Water Transfer System</h2>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {safety.isNoFlowWarning && (
            <span className="status-pill warn">
              <AlertTriangle size={13} />
              No Water Flow ({safety.noFlowElapsedSec}s)
            </span>
          )}
          <span className={`status-pill ${isFlowing ? 'sim' : isMotorOn ? 'warn' : ''}`}>
            <span className={`pulse-dot ${isFlowing ? 'live' : ''}`} />
            {isFlowing
              ? `Transferring · ${flow.rateLpm.toFixed(1)} L/min`
              : isMotorOn
              ? 'Motor ON · No Flow'
              : 'Idle'}
          </span>
        </div>
      </div>

      <div className="panel-body">
        {/* Desktop & Tablet Horizontal SVG Pipeline */}
        <div className="schematic-stage schematic-desktop">
          <svg
            viewBox="0 0 900 220"
            className="schematic-svg"
            role="img"
            aria-label="Tank 1 to Tank 2 horizontal water transfer schematic"
          >
            <defs>
              <clipPath id="clipT1">
                <rect x="34" y="50" width="120" height="136" rx="6" />
              </clipPath>
              <clipPath id="clipT2">
                <rect x="746" y="50" width="120" height="136" rx="6" />
              </clipPath>
            </defs>

            <text x="94" y="34" textAnchor="middle" fill="#94a3b8" fontSize="12" fontWeight="500">
              Tank 1 (Source)
            </text>
            <rect
              x="32"
              y="48"
              width="124"
              height="140"
              rx="8"
              fill="#0b101b"
              stroke={t1Color}
              strokeOpacity="0.55"
              strokeWidth="1.5"
            />
            <g clipPath="url(#clipT1)">
              <rect
                x="34"
                y={dT1FillY}
                width="120"
                height={dT1FillH}
                fill={t1Color}
                fillOpacity="0.72"
                style={{ transition: 'y 0.5s ease, height 0.5s ease' }}
              />
            </g>
            <text x="94" y="122" textAnchor="middle" fill="#f1f5f9" fontSize="18" fontWeight="600">
              {t1Pct.toFixed(0)}%
            </text>

            {/* Connecting Pipe */}
            <path
              d="M 156 160 L 250 160 L 250 116 L 650 116 L 650 68 L 746 68"
              fill="none"
              stroke="#1e293b"
              strokeWidth="16"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 156 160 L 250 160 L 250 116 L 650 116 L 650 68 L 746 68"
              fill="none"
              stroke={isFlowing ? '#06b6d4' : isMotorOn ? '#f59e0b' : '#334155'}
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={isFlowing ? 0.9 : 0.45}
            />

            {isFlowing && (
              <>
                <path
                  d="M 156 160 L 250 160 L 250 116 L 650 116 L 650 68 L 746 68"
                  fill="none"
                  stroke="#a5f3fc"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="pipe-flow-dash"
                />
                {[0, 0.8, 1.6].map((delay, idx) => (
                  <circle key={idx} r="3.5" fill="#ecfeff">
                    <animateMotion
                      dur="2.4s"
                      begin={`${delay}s`}
                      repeatCount="indefinite"
                      path="M 156 160 L 250 160 L 250 116 L 650 116 L 650 68 L 746 68"
                    />
                  </circle>
                ))}
              </>
            )}

            <text x="205" y="182" textAnchor="middle" fill={isFlowing ? '#22d3ee' : '#64748b'} fontSize="11">
              Flow →
            </text>

            {/* Flow Sensor Node */}
            <g transform="translate(365, 116)">
              <rect
                x="-62"
                y="-30"
                width="124"
                height="60"
                rx="8"
                fill="#111827"
                stroke={
                  safety.isNoFlowWarning
                    ? '#f59e0b'
                    : !system.flowSensorConnected
                    ? '#ef4444'
                    : isFlowing
                    ? '#06b6d4'
                    : '#334155'
                }
                strokeWidth="1.5"
              />
              <text x="0" y="-8" textAnchor="middle" fill="#94a3b8" fontSize="10">
                Flow Sensor
              </text>
              <text
                x="0"
                y="12"
                textAnchor="middle"
                fill={safety.isNoFlowWarning ? '#fcd34d' : isFlowing ? '#22d3ee' : '#f1f5f9'}
                fontSize="14"
                fontWeight="600"
              >
                {flowLabelText}
              </text>
            </g>

            {/* Motor / Pump Node */}
            <g transform="translate(540, 116)">
              <rect
                x="-64"
                y="-36"
                width="128"
                height="72"
                rx="10"
                fill="#111827"
                stroke={isMotorOn ? '#10b981' : '#334155'}
                strokeWidth="1.5"
              />
              <circle
                cx="-32"
                cy="0"
                r="17"
                fill="#0b101b"
                stroke={isMotorOn ? '#10b981' : '#475569'}
                strokeWidth="1.5"
              />
              <g className={isFlowing ? 'impeller-spin' : ''}>
                <line x1="-32" y1="-11" x2="-32" y2="11" stroke={isMotorOn ? '#34d399' : '#64748b'} strokeWidth="2.2" strokeLinecap="round" />
                <line x1="-43" y1="0" x2="-21" y2="0" stroke={isMotorOn ? '#34d399' : '#64748b'} strokeWidth="2.2" strokeLinecap="round" />
              </g>
              <text x="20" y="-8" textAnchor="middle" fill="#94a3b8" fontSize="10">
                Motor
              </text>
              <text
                x="20"
                y="12"
                textAnchor="middle"
                fill={isMotorOn ? '#6ee7b7' : '#cbd5e1'}
                fontSize="14"
                fontWeight="600"
              >
                {motor.status}
              </text>
            </g>

            <text x="806" y="34" textAnchor="middle" fill="#94a3b8" fontSize="12" fontWeight="500">
              Tank 2 (Destination)
            </text>
            <rect
              x="744"
              y="48"
              width="124"
              height="140"
              rx="8"
              fill="#0b101b"
              stroke={t2Color}
              strokeOpacity="0.55"
              strokeWidth="1.5"
            />
            <g clipPath="url(#clipT2)">
              <rect
                x="746"
                y={dT2FillY}
                width="120"
                height={dT2FillH}
                fill={t2Color}
                fillOpacity="0.72"
                style={{ transition: 'y 0.5s ease, height 0.5s ease' }}
              />
              {isFlowing && dT2FillY > 72 && (
                <line
                  x1="756"
                  y1="68"
                  x2="756"
                  y2={dT2FillY}
                  stroke="#22d3ee"
                  strokeWidth="3"
                  strokeDasharray="6 6"
                  className="pipe-flow-dash"
                />
              )}
            </g>
            <text x="806" y="122" textAnchor="middle" fill="#f1f5f9" fontSize="18" fontWeight="600">
              {t2Pct.toFixed(0)}%
            </text>
          </svg>
        </div>

        {/* Mobile-First Vertical Hydraulic Flow (Zero Overlap, Crisp Touch Layout) */}
        <div className="schematic-mobile">
          {/* Tank 1 Source Block */}
          <div
            className="mob-tank-node"
            style={{ borderColor: safety.tank1Status !== 'NORMAL' ? t1Color : 'var(--border-panel)' }}
          >
            <div className="mob-tank-top">
              <span className="mob-node-title">Tank 1 · Source</span>
              <span className="mob-node-stat tabular-nums">
                {t1Pct.toFixed(0)}% <span className="mob-node-sub">· {tank1.waterLitres.toFixed(0)} L</span>
              </span>
            </div>
            <div className="mob-tank-bar">
              <div
                className="mob-tank-fill"
                style={{
                  height: `${t1Pct}%`,
                  background: `linear-gradient(180deg, ${t1Color}cc 0%, ${t1Color} 100%)`,
                }}
              >
                <div className="tank-wave" />
              </div>
              <div className="mob-tank-ticks" aria-hidden="true">
                <span />
                <span className="half" />
                <span />
                <span className="half" />
                <span />
              </div>
              <div className="mob-tank-overlay-pct tabular-nums">
                <span>{t1Pct.toFixed(0)}%</span>
              </div>
            </div>
            <div className="mob-pipe-collar bottom" />
          </div>

          <VerticalPipeBridge
            height={34}
            isFlowing={isFlowing}
            isMotorOn={isMotorOn}
            label={isFlowing ? 'Flowing ↓' : 'Intake ↓'}
          />

          {/* Flow Sensor Block */}
          <div
            className={`mob-inline-node ${
              safety.isNoFlowWarning
                ? 'warn'
                : !system.flowSensorConnected
                ? 'danger'
                : isFlowing
                ? 'active'
                : ''
            }`}
          >
            <div className="mob-inline-left">
              <div className="mob-icon-badge">
                <Activity
                  size={18}
                  color={
                    safety.isNoFlowWarning
                      ? '#fbbf24'
                      : !system.flowSensorConnected
                      ? '#f87171'
                      : isFlowing
                      ? '#22d3ee'
                      : '#94a3b8'
                  }
                />
              </div>
              <div>
                <div className="mob-node-title">Flow Sensor</div>
                <div className="mob-node-sub">
                  {safety.isNoFlowWarning
                    ? 'No water flow detected'
                    : system.flowSensorConnected
                    ? 'YF-S201 Active'
                    : 'Sensor Disconnected'}
                </div>
              </div>
            </div>
            <div
              className="mob-inline-value tabular-nums"
              style={{
                color: safety.isNoFlowWarning
                  ? '#fcd34d'
                  : isFlowing
                  ? '#22d3ee'
                  : 'var(--text-primary)',
              }}
            >
              {flowLabelText}
            </div>
          </div>

          <VerticalPipeBridge height={26} isFlowing={isFlowing} isMotorOn={isMotorOn} />

          {/* Motor / Pump Block */}
          <div className={`mob-inline-node ${isMotorOn ? 'motor-on' : ''}`}>
            <div className="mob-inline-left">
              <div className="mob-icon-badge">
                <svg width="26" height="26" viewBox="0 0 36 36" aria-hidden="true">
                  <circle
                    cx="18"
                    cy="18"
                    r="15"
                    fill="#0b101b"
                    stroke={isMotorOn ? '#10b981' : '#475569'}
                    strokeWidth="2"
                  />
                  <g className={isFlowing ? 'impeller-spin' : ''}>
                    <line
                      x1="18"
                      y1="8"
                      x2="18"
                      y2="28"
                      stroke={isMotorOn ? '#34d399' : '#64748b'}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <line
                      x1="8"
                      y1="18"
                      x2="28"
                      y2="18"
                      stroke={isMotorOn ? '#34d399' : '#64748b'}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </g>
                </svg>
              </div>
              <div>
                <div className="mob-node-title">Motor / Pump</div>
                <div className="mob-node-sub">Mode: {motor.mode}</div>
              </div>
            </div>
            <span className={`status-pill ${isMotorOn ? 'ok' : ''}`}>
              <span className={`pulse-dot ${isMotorOn ? 'live' : ''}`} />
              {motor.status}
            </span>
          </div>

          <VerticalPipeBridge
            height={34}
            isFlowing={isFlowing}
            isMotorOn={isMotorOn}
            label={isFlowing ? 'Filling ↓' : 'Discharge ↓'}
          />

          {/* Tank 2 Destination Block */}
          <div
            className="mob-tank-node"
            style={{ borderColor: safety.tank2Status !== 'NORMAL' ? t2Color : 'var(--border-panel)' }}
          >
            <div className="mob-pipe-collar top" />
            <div className="mob-tank-top">
              <span className="mob-node-title">Tank 2 · Destination</span>
              <span className="mob-node-stat tabular-nums">
                {t2Pct.toFixed(0)}% <span className="mob-node-sub">· {tank2.waterLitres.toFixed(0)} L</span>
              </span>
            </div>
            <div className="mob-tank-bar">
              <div
                className="mob-tank-fill"
                style={{
                  height: `${t2Pct}%`,
                  background: `linear-gradient(180deg, ${t2Color}cc 0%, ${t2Color} 100%)`,
                }}
              >
                <div className="tank-wave" />
              </div>
              {isFlowing && t2Pct < 92 && <div className="mob-inlet-stream" />}
              <div className="mob-tank-ticks" aria-hidden="true">
                <span />
                <span className="half" />
                <span />
                <span className="half" />
                <span />
              </div>
              <div className="mob-tank-overlay-pct tabular-nums">
                <span>{t2Pct.toFixed(0)}%</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
