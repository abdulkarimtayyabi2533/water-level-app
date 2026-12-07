import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Droplet,
  FlaskConical,
  Loader2,
  RotateCcw,
  Settings2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  COMM_MODE,
  CONNECTION_STATE,
  hardwareService,
} from '../services/hardwareCommunication';
import { DEFAULT_THRESHOLDS, evaluateSafetyState } from '../logic/safetyEngine';
import {
  INITIAL_SIMULATED_ALERTS,
  INITIAL_SIMULATED_SESSIONS,
} from '../data/initialHistory';
import { formatTime } from '../utils/formatters';
import { TankMonitoring } from './TankMonitoring';
import { WaterFlowAnimation } from './WaterFlowAnimation';
import { FlowMonitoring } from './FlowMonitoring';
import { MotorControl } from './MotorControl';
import { SafetyStatus } from './SafetyStatus';
import { Alerts } from './Alerts';
import { History } from './History';
import { HardwareIntegrationModal } from './HardwareIntegrationModal';

const MAX_CHART_POINTS = 30;

export function Dashboard() {
  const [telemetry, setTelemetry] = useState(() =>
    hardwareService.simulation.getSnapshot()
  );
  const [commStatus, setCommStatus] = useState({
    mode: COMM_MODE.SIMULATION,
    connectionState: CONNECTION_STATE.SIMULATED,
    error: null,
    config: hardwareService.endpointConfig,
  });
  const [thresholds, setThresholds] = useState(DEFAULT_THRESHOLDS);
  const [alerts, setAlerts] = useState(INITIAL_SIMULATED_ALERTS);
  const [sessions, setSessions] = useState(INITIAL_SIMULATED_SESSIONS);
  const [chartPoints, setChartPoints] = useState([]);
  const [hwModalOpen, setHwModalOpen] = useState(false);
  const [showTestControls, setShowTestControls] = useState(false);

  useEffect(() => {
    const unsubTelemetry = hardwareService.subscribeTelemetry((snap) => {
      setTelemetry(snap);
      if (snap.timestamp) {
        setChartPoints((prev) => {
          const next = [
            ...prev,
            {
              time: formatTime(snap.timestamp),
              tank1Percent: Number(snap.tank1.levelPercent.toFixed(1)),
              tank2Percent: Number(snap.tank2.levelPercent.toFixed(1)),
              flowRateLpm: Number(snap.flow.rateLpm.toFixed(2)),
            },
          ];
          return next.slice(-MAX_CHART_POINTS);
        });
      }
    });

    const unsubStatus = hardwareService.subscribeStatus((status) => {
      setCommStatus(status);
    });

    const unsubAlerts = hardwareService.subscribeAlerts((newAlert) => {
      setAlerts((prev) => [newAlert, ...prev].slice(0, 50));
    });

    const unsubSessions = hardwareService.subscribeSessions((completedSession) => {
      setSessions((prev) => [completedSession, ...prev].slice(0, 30));
    });

    hardwareService.start();

    return () => {
      unsubTelemetry();
      unsubStatus();
      unsubAlerts();
      unsubSessions();
      hardwareService.destroy();
    };
  }, []);

  const safety = useMemo(
    () =>
      evaluateSafetyState(
        telemetry,
        thresholds,
        telemetry.noFlowElapsedSec || 0
      ),
    [telemetry, thresholds]
  );

  const isSimulationMode = commStatus.mode === COMM_MODE.SIMULATION;
  const isHardwareDisconnected =
    !isSimulationMode &&
    commStatus.connectionState !== CONNECTION_STATE.CONNECTED;

  const latestUnackCritical = alerts.find(
    (a) => !a.acknowledged && a.severity === 'critical'
  );

  const handleModeSwitch = (nextMode) => {
    setChartPoints([]);
    hardwareService.setMode(nextMode);
  };

  const handleApplyHardwareConfig = (nextMode, nextConfig) => {
    setChartPoints([]);
    hardwareService.setMode(nextMode, nextConfig);
  };

  const handleUpdateThresholds = async (updated) => {
    setThresholds(updated);
    await hardwareService.syncThresholds(updated);
  };

  const handleAcknowledgeAlert = (id) => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a))
    );
  };

  const renderConnectionBadge = () => {
    if (isSimulationMode) {
      return (
        <span className="status-pill sim">
          <span className="pulse-dot live" />
          Simulation Mode
        </span>
      );
    }
    if (commStatus.connectionState === CONNECTION_STATE.CONNECTING) {
      return (
        <span className="status-pill warn">
          <Loader2 size={13} className="impeller-spin" />
          Connecting...
        </span>
      );
    }
    if (commStatus.connectionState === CONNECTION_STATE.CONNECTED) {
      return (
        <span className="status-pill ok">
          <Wifi size={13} />
          Hardware Connected
        </span>
      );
    }
    return (
      <span className="status-pill danger">
        <WifiOff size={13} />
        Hardware Offline
      </span>
    );
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-group">
            <div className="brand-mark">
              <Droplet size={20} />
            </div>
            <h1 className="brand-title">Smart Dual-Tank Water Control</h1>
          </div>

          <div className="topbar-controls">
            {renderConnectionBadge()}
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                if (commStatus.mode === COMM_MODE.HARDWARE_USB) {
                  hardwareService.setMode(COMM_MODE.SIMULATION);
                } else {
                  hardwareService.setMode(COMM_MODE.HARDWARE_USB);
                }
              }}
            >
              {commStatus.mode === COMM_MODE.HARDWARE_USB
                ? 'Disconnect USB'
                : 'Connect USB OTG'}
            </button>
          </div>
        </div>
      </header>

      <main className="dashboard-main">
        {!isSimulationMode &&
          commStatus.connectionState !== CONNECTION_STATE.CONNECTED && (
            <div
              className={`banner-strip ${
                commStatus.connectionState === CONNECTION_STATE.CONNECTING
                  ? 'info'
                  : 'danger'
              }`}
              role="status"
            >
              <div className="banner-left">
                <WifiOff size={16} />
                <span>{commStatus.error}</span>
              </div>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => handleModeSwitch(COMM_MODE.SIMULATION)}
              >
                Use Simulation
              </button>
            </div>
          )}

        {latestUnackCritical && (
          <div className="banner-strip danger" role="alert">
            <div className="banner-left">
              <AlertTriangle size={16} />
              <span>
                <strong>{latestUnackCritical.title}:</strong> {latestUnackCritical.message}
              </span>
            </div>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => handleAcknowledgeAlert(latestUnackCritical.id)}
            >
              Dismiss
            </button>
          </div>
        )}

        {isSimulationMode && showTestControls && (
          <section className="sim-drawer" aria-label="Simulation Test Controls">
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Test safety cutoffs:
            </span>
            <div className="sim-btn-group">
              <button
                type="button"
                className="btn-sim"
                onClick={() => hardwareService.simulation.setTankLevel('tank1', 18)}
              >
                Tank 1 → 18%
              </button>
              <button
                type="button"
                className="btn-sim"
                onClick={() => hardwareService.simulation.setTankLevel('tank2', 89)}
              >
                Tank 2 → 89%
              </button>
              <button
                type="button"
                className={`btn-sim ${telemetry.faults?.dryRunNoFlow ? 'active' : ''}`}
                onClick={() =>
                  hardwareService.simulation.toggleNoFlowFault(
                    !telemetry.faults?.dryRunNoFlow
                  )
                }
              >
                {telemetry.faults?.dryRunNoFlow ? 'Clear No-Flow' : 'No-Flow Fault'}
              </button>
              <button
                type="button"
                className={`btn-sim ${!telemetry.system.flowSensorConnected ? 'active' : ''}`}
                onClick={() => hardwareService.simulation.toggleSensorConnection('flow')}
              >
                {telemetry.system.flowSensorConnected ? 'Drop Sensor' : 'Restore Sensor'}
              </button>
              <button
                type="button"
                className={`btn-sim ${!telemetry.system.wifiConnected ? 'active' : ''}`}
                onClick={() => hardwareService.simulation.toggleWifiConnection()}
              >
                {telemetry.system.wifiConnected ? 'Drop WiFi' : 'Restore WiFi'}
              </button>
              <button
                type="button"
                className="btn-sim"
                onClick={() => {
                  hardwareService.simulation.resetState();
                  hardwareService.simulation.emitTelemetry();
                }}
              >
                <RotateCcw size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                Reset
              </button>
            </div>
          </section>
        )}

        {/* Dual-Tank Monitoring */}
        <TankMonitoring
          telemetry={telemetry}
          safety={safety}
          thresholds={thresholds}
        />

        {/* Animated Water Transfer Pipeline */}
        <WaterFlowAnimation telemetry={telemetry} safety={safety} />

        {/* Live Flow & Motor Control */}
        <div className="grid-two">
          <FlowMonitoring telemetry={telemetry} safety={safety} />
          <MotorControl
            telemetry={telemetry}
            safety={safety}
            thresholds={thresholds}
            onSendCommand={(cmd) => hardwareService.sendMotorCommand(cmd)}
            onUpdateThresholds={handleUpdateThresholds}
            isHardwareDisconnected={isHardwareDisconnected}
          />
        </div>

        {/* Compact Safety Protection Strip */}
        <SafetyStatus
          telemetry={telemetry}
          safety={safety}
          thresholds={thresholds}
        />

        {/* Notifications & Alerts */}
        <Alerts
          alerts={alerts}
          onAcknowledge={handleAcknowledgeAlert}
          onClearAll={() => setAlerts([])}
        />

        {/* Monitoring History & Charts */}
        <History
          chartPoints={chartPoints}
          sessions={sessions}
          isSimulationMode={isSimulationMode}
        />
      </main>

      <footer
        style={{
          textAlign: 'center',
          padding: '20px 16px 26px',
          fontFamily: 'var(--font-sans)',
          fontSize: '12px',
          fontWeight: 600,
          color: '#0f172a',
          letterSpacing: '0.05em',
          borderTop: '1px solid var(--border-subtle)',
          marginTop: '12px',
        }}
      >
        Presented by <span style={{ fontWeight: 700 }}>A. Karim &amp; Nisar</span>
      </footer>

      {hwModalOpen && (
        <HardwareIntegrationModal
          onClose={() => setHwModalOpen(false)}
          currentMode={commStatus.mode}
          endpointConfig={commStatus.config}
          onApplyConfig={handleApplyHardwareConfig}
        />
      )}
    </div>
  );
}
