import React, { useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { formatTime } from '../utils/formatters';

export function Alerts({ alerts, onAcknowledge, onClearAll }) {
  const [filter, setFilter] = useState('all');
  const visibleAlerts = alerts.filter((a) => (filter === 'all' ? true : a.severity === filter));

  const getIcon = (severity) => {
    if (severity === 'critical') return <ShieldAlert size={15} color="#f87171" style={{ flexShrink: 0, marginTop: 2 }} />;
    if (severity === 'warning') return <AlertTriangle size={15} color="#fbbf24" style={{ flexShrink: 0, marginTop: 2 }} />;
    if (severity === 'success') return <CheckCircle2 size={15} color="#34d399" style={{ flexShrink: 0, marginTop: 2 }} />;
    return <Info size={15} color="#22d3ee" style={{ flexShrink: 0, marginTop: 2 }} />;
  };

  return (
    <section className="panel" aria-label="Notifications and Alerts">
      <div className="panel-header">
        <h2 className="panel-title">Notifications &amp; Alerts</h2>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {['all', 'critical', 'warning'].map((sev) => (
            <button
              key={sev}
              type="button"
              className="btn-sim"
              onClick={() => setFilter(sev)}
              style={{
                textTransform: 'capitalize',
                borderColor: filter === sev ? 'var(--accent-water)' : 'var(--border-panel)',
                color: filter === sev ? 'var(--accent-water-bright)' : 'var(--text-muted)',
              }}
            >
              {sev}
            </button>
          ))}
          {alerts.length > 0 && (
            <button type="button" className="btn-ghost" onClick={onClearAll}>
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="panel-body">
        {visibleAlerts.length === 0 ? (
          <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            No alerts.
          </div>
        ) : (
          <div className="alert-list">
            {visibleAlerts.map((alert) => (
              <div key={alert.id} className={`alert-item ${alert.acknowledged ? 'ack' : ''}`}>
                <div style={{ display: 'flex', gap: 10 }}>
                  {getIcon(alert.severity)}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                        {alert.title}
                      </strong>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--text-faint)' }}>
                        {formatTime(alert.timestamp)}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {alert.message}
                    </div>
                  </div>
                </div>

                {!alert.acknowledged && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: '4px 8px', fontSize: 11, flexShrink: 0 }}
                    onClick={() => onAcknowledge(alert.id)}
                  >
                    <Check size={12} />
                    Ack
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
