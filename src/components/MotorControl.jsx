import React, { useState } from 'react';
import { AlertTriangle, Play, ShieldAlert, Sliders, Square } from 'lucide-react';

export function MotorControl({
  telemetry,
  safety,
  thresholds,
  onSendCommand,
  onUpdateThresholds,
  isHardwareDisconnected,
}) {
  const [confirmAction, setConfirmAction] = useState(null);
  const [selectedMode, setSelectedMode] = useState('MANUAL');
  const [feedback, setFeedback] = useState(null);
  const [showThresholds, setShowThresholds] = useState(false);
  const [draftThresholds, setDraftThresholds] = useState(thresholds);

  const isMotorOn = telemetry.motor.status === 'ON';

  const handleConfirmCommand = async () => {
    const cmd = confirmAction;
    setConfirmAction(null);
    const result = await onSendCommand({ command: cmd, mode: selectedMode });
    if (!result.ok) {
      setFeedback({ type: 'error', text: result.error });
    } else {
      setFeedback(null);
    }
  };

  const handleSaveThresholds = (e) => {
    e.preventDefault();
    onUpdateThresholds({
      ...draftThresholds,
      tank1MinSafePercent: Number(draftThresholds.tank1MinSafePercent),
      tank1LowWarnPercent: Number(draftThresholds.tank1LowWarnPercent),
      tank2WarnPercent: Number(draftThresholds.tank2WarnPercent),
      tank2FullPercent: Number(draftThresholds.tank2FullPercent),
      noFlowGraceSeconds: Number(draftThresholds.noFlowGraceSeconds),
      noFlowShutdownSeconds: Number(draftThresholds.noFlowShutdownSeconds),
    });
    setShowThresholds(false);
  };

  return (
    <section className="panel" aria-label="Motor Control">
      <div className="panel-header">
        <h2 className="panel-title">Motor Control</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {['MANUAL', 'AUTO'].map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setSelectedMode(mode)}
              className="btn-sim"
              style={{
                borderColor:
                  selectedMode === mode ? 'var(--accent-water)' : 'var(--border-panel)',
                color:
                  selectedMode === mode ? 'var(--accent-water-bright)' : 'var(--text-muted)',
              }}
            >
              {mode}
            </button>
          ))}
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              setDraftThresholds(thresholds);
              setShowThresholds((prev) => !prev);
            }}
            title="Configure safety limits"
          >
            <Sliders size={14} />
            Limits
          </button>
        </div>
      </div>

      <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="motor-actions-grid">
          <button
            type="button"
            className="btn-motor start"
            disabled={isMotorOn || !safety.canStartMotor || isHardwareDisconnected}
            onClick={() => setConfirmAction('START')}
          >
            <Play size={18} />
            <span>TURN ON</span>
          </button>

          <button
            type="button"
            className="btn-motor stop"
            disabled={!isMotorOn || isHardwareDisconnected}
            onClick={() => setConfirmAction('STOP')}
          >
            <Square size={18} />
            <span>TURN OFF</span>
          </button>
        </div>

        {!safety.canStartMotor && !isMotorOn && (
          <div className="tank-alert-note danger">
            <ShieldAlert size={15} style={{ flexShrink: 0 }} />
            <span>{safety.startBlockReason}</span>
          </div>
        )}

        {feedback && feedback.type === 'error' && (
          <div className="tank-alert-note danger">
            <AlertTriangle size={15} style={{ flexShrink: 0 }} />
            <span>{feedback.text}</span>
          </div>
        )}

        {showThresholds && (
          <form
            onSubmit={handleSaveThresholds}
            style={{
              paddingTop: 10,
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div className="threshold-grid">
              <label className="field-group">
                <span className="field-label">Tank 1 Min Cutoff (%)</span>
                <input
                  type="number"
                  min={5}
                  max={50}
                  className="field-input"
                  value={draftThresholds.tank1MinSafePercent}
                  onChange={(e) =>
                    setDraftThresholds({ ...draftThresholds, tank1MinSafePercent: e.target.value })
                  }
                />
              </label>
              <label className="field-group">
                <span className="field-label">Tank 2 Warn (%)</span>
                <input
                  type="number"
                  min={60}
                  max={95}
                  className="field-input"
                  value={draftThresholds.tank2WarnPercent}
                  onChange={(e) =>
                    setDraftThresholds({ ...draftThresholds, tank2WarnPercent: e.target.value })
                  }
                />
              </label>
              <label className="field-group">
                <span className="field-label">Tank 2 Full Cutoff (%)</span>
                <input
                  type="number"
                  min={70}
                  max={100}
                  className="field-input"
                  value={draftThresholds.tank2FullPercent}
                  onChange={(e) =>
                    setDraftThresholds({ ...draftThresholds, tank2FullPercent: e.target.value })
                  }
                />
              </label>
              <label className="field-group">
                <span className="field-label">No-Flow Cutoff (sec)</span>
                <input
                  type="number"
                  min={4}
                  max={60}
                  className="field-input"
                  value={draftThresholds.noFlowShutdownSeconds}
                  onChange={(e) =>
                    setDraftThresholds({
                      ...draftThresholds,
                      noFlowShutdownSeconds: e.target.value,
                    })
                  }
                />
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn-ghost" onClick={() => setShowThresholds(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Save Limits
              </button>
            </div>
          </form>
        )}
      </div>

      {confirmAction && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="motor-confirm-title">
          <div className="modal-card">
            <div className="panel-header">
              <h3 id="motor-confirm-title" className="panel-title">
                Confirm Motor {confirmAction === 'START' ? 'Start' : 'Stop'}
              </h3>
            </div>
            <div className="panel-body" style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              {confirmAction === 'START'
                ? `Start the water motor in ${selectedMode} mode? Arduino will verify Tank 1 and Tank 2 safety levels before activating the relay.`
                : 'Stop the water motor immediately?'}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-ghost" onClick={() => setConfirmAction(null)}>
                Cancel
              </button>
              <button
                type="button"
                className={`btn-primary ${confirmAction === 'STOP' ? 'danger' : ''}`}
                onClick={handleConfirmCommand}
              >
                {confirmAction === 'START' ? 'Start Motor' : 'Stop Motor'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
