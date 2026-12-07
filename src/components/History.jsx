import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDateTime, formatDuration } from '../utils/formatters';

export function History({ chartPoints, sessions, isSimulationMode }) {
  return (
    <section className="panel" aria-label="Monitoring History">
      <div className="panel-header">
        <h2 className="panel-title">Monitoring History</h2>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {isSimulationMode ? 'Simulated Data' : 'Live Hardware Data'}
        </span>
      </div>

      <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="grid-two">
          <div className="chart-card">
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
              Water Level History (%)
            </div>
            <div style={{ width: '100%', height: 200 }}>
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart data={chartPoints} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                  <YAxis domain={[0, 100]} stroke="#64748b" fontSize={11} unit="%" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111827',
                      borderColor: 'rgba(255,255,255,0.12)',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area
                    type="monotone"
                    dataKey="tank1Percent"
                    name="Tank 1 %"
                    stroke="#06b6d4"
                    fill="#06b6d4"
                    fillOpacity={0.18}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="tank2Percent"
                    name="Tank 2 %"
                    stroke="#10b981"
                    fill="#10b981"
                    fillOpacity={0.18}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="chart-card">
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
              Flow Rate History (L/min)
            </div>
            <div style={{ width: '100%', height: 200 }}>
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <LineChart data={chartPoints} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                  <YAxis domain={[0, 8]} stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111827',
                      borderColor: 'rgba(255,255,255,0.12)',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="flowRateLpm"
                    name="Flow (L/min)"
                    stroke="#298dff"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Desktop & Tablet Table */}
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date &amp; Time</th>
                <th>Start Tank 1</th>
                <th>Start Tank 2</th>
                <th>Transferred</th>
                <th>Avg Flow</th>
                <th>Duration</th>
                <th>Shutdown Reason</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td className="mono tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                    {formatDateTime(s.timestamp)}
                  </td>
                  <td className="tabular-nums">{s.startTank1Percent.toFixed(1)}%</td>
                  <td className="tabular-nums">{s.startTank2Percent.toFixed(1)}%</td>
                  <td className="tabular-nums" style={{ color: 'var(--accent-water-bright)', fontWeight: 500 }}>
                    {s.transferredLitres.toFixed(1)} L
                  </td>
                  <td className="tabular-nums">{s.avgFlowRateLpm.toFixed(2)} L/m</td>
                  <td className="mono tabular-nums">{formatDuration(s.durationSec)}</td>
                  <td style={{ color: 'var(--text-primary)' }}>{s.shutdownReason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View (Zero Horizontal Scroll) */}
        <div className="history-mobile-list">
          {sessions.map((s) => (
            <div key={s.id} className="history-mobile-card">
              <div className="history-mobile-top">
                <span className="mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {formatDateTime(s.timestamp)}
                </span>
                <span style={{ color: 'var(--accent-water-bright)', fontWeight: 600 }}>
                  {s.transferredLitres.toFixed(1)} L
                </span>
              </div>

              <div className="history-mobile-stats">
                <div>
                  <div style={{ color: 'var(--text-faint)', fontSize: 11 }}>Start Levels</div>
                  <div className="tabular-nums">
                    {s.startTank1Percent.toFixed(0)}% / {s.startTank2Percent.toFixed(0)}%
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-faint)', fontSize: 11 }}>Avg Flow</div>
                  <div className="tabular-nums">{s.avgFlowRateLpm.toFixed(1)} L/m</div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-faint)', fontSize: 11 }}>Duration</div>
                  <div className="mono tabular-nums">{formatDuration(s.durationSec)}</div>
                </div>
              </div>

              <div style={{ fontSize: 12, color: 'var(--text-primary)' }}>{s.shutdownReason}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
