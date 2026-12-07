/**
 * Safety Engine & Interlock Definitions
 *
 * IMPORTANT ARCHITECTURAL NOTE:
 * In physical deployment, all critical safety cutoffs (Tank 1 empty/low-water,
 * Tank 2 full, and dry-run/no-flow protection) MUST execute locally on the
 * Arduino Uno microcontroller so protection continues even if WiFi drops or
 * the web dashboard is closed.
 *
 * This frontend module mirrors those thresholds for UI indicators, pre-command
 * operator guidance, and simulation-mode firmware emulation.
 */

export const DEFAULT_THRESHOLDS = {
  tank1MinSafePercent: 15,      // Automatic motor cutoff when Tank 1 <= this %
  tank1LowWarnPercent: 25,      // Early warning indicator when Tank 1 <= this %
  tank2WarnPercent: 90,         // Early warning when Tank 2 >= this %
  tank2FullPercent: 95,         // Automatic motor cutoff when Tank 2 >= this %
  noFlowGraceSeconds: 5,        // Seconds of 0 flow while motor ON before warning
  noFlowShutdownSeconds: 10,    // Seconds of 0 flow before automatic safety stop
  noFlowAutoShutdown: true,     // Enable/disable automatic no-flow cutoff
  autoTransferEnabled: false,   // Optional auto-refill mode indicator
};

export const ALERT_SEVERITY = {
  CRITICAL: 'critical',
  WARNING: 'warning',
  INFO: 'info',
  SUCCESS: 'success',
};

/**
 * Evaluates current hardware telemetry against configured safety thresholds.
 * @param {object} telemetry - Canonical telemetry snapshot
 * @param {object} thresholds - Configured safety thresholds
 * @param {number} noFlowElapsedSec - Continuous seconds with motor ON and zero flow
 * @returns {object} Derived safety status, tank states, and start interlocks
 */
export function evaluateSafetyState(telemetry, thresholds, noFlowElapsedSec = 0) {
  const { tank1, tank2, flow, motor, system } = telemetry;

  const tank1Critical = tank1.levelPercent <= thresholds.tank1MinSafePercent;
  const tank1LowWarn =
    !tank1Critical && tank1.levelPercent <= thresholds.tank1LowWarnPercent;

  const tank2Full = tank2.levelPercent >= thresholds.tank2FullPercent;
  const tank2AlmostFull =
    !tank2Full && tank2.levelPercent >= thresholds.tank2WarnPercent;

  const allSensorsOk =
    system.tank1SensorConnected &&
    system.tank2SensorConnected &&
    system.flowSensorConnected;

  const isMotorOn = motor.status === 'ON';
  const hasActiveFlow = isMotorOn && flow.rateLpm > 0.25;
  const isNoFlowWarning =
    isMotorOn &&
    system.flowSensorConnected &&
    flow.rateLpm <= 0.25 &&
    noFlowElapsedSec >= thresholds.noFlowGraceSeconds;

  const isNoFlowFault =
    isNoFlowWarning && noFlowElapsedSec >= thresholds.noFlowShutdownSeconds;

  // Determine whether starting the motor is currently permitted by safety rules
  let canStartMotor = true;
  let startBlockReason = null;

  if (!system.wifiConnected) {
    canStartMotor = false;
    startBlockReason = 'ESP8266 WiFi offline — remote command unavailable';
  } else if (!allSensorsOk) {
    canStartMotor = false;
    startBlockReason = 'Sensor fault detected — verify Tank 1, Tank 2 & Flow sensors';
  } else if (tank1Critical) {
    canStartMotor = false;
    startBlockReason = `Tank 1 below minimum safe level (${thresholds.tank1MinSafePercent}%)`;
  } else if (tank2Full) {
    canStartMotor = false;
    startBlockReason = `Tank 2 at maximum capacity threshold (${thresholds.tank2FullPercent}%)`;
  }

  let overallStatus = 'SAFE';
  if (!system.wifiConnected || !allSensorsOk || tank1Critical || tank2Full || isNoFlowFault) {
    overallStatus = 'INTERLOCK_ACTIVE';
  } else if (tank1LowWarn || tank2AlmostFull || isNoFlowWarning) {
    overallStatus = 'WARNING';
  } else if (isMotorOn) {
    overallStatus = 'TRANSFERRING';
  }

  return {
    overallStatus,
    tank1Status: tank1Critical ? 'CRITICAL_LOW' : tank1LowWarn ? 'LOW_WARNING' : 'NORMAL',
    tank2Status: tank2Full ? 'FULL' : tank2AlmostFull ? 'ALMOST_FULL' : 'NORMAL',
    allSensorsOk,
    hasActiveFlow,
    isNoFlowWarning,
    isNoFlowFault,
    noFlowElapsedSec,
    canStartMotor,
    startBlockReason,
  };
}
