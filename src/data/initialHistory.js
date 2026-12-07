/**
 * Clearly Labeled Simulated Prototype History & Chart Data
 *
 * Used for initial UI prototyping and demonstration before persistent
 * backend/database logging is attached to the Arduino/ESP8266 gateway.
 */

export const INITIAL_SIMULATED_SESSIONS = [
  {
    id: 'sim-sess-101',
    timestamp: new Date(Date.now() - 1000 * 60 * 185).toISOString(),
    startTank1Percent: 92.0,
    startTank2Percent: 18.0,
    endTank1Percent: 64.5,
    endTank2Percent: 45.5,
    transferredLitres: 275.0,
    avgFlowRateLpm: 5.32,
    durationSec: 310,
    shutdownReason: 'Manual Operator Stop',
    isSimulated: true,
  },
  {
    id: 'sim-sess-102',
    timestamp: new Date(Date.now() - 1000 * 60 * 115).toISOString(),
    startTank1Percent: 64.5,
    startTank2Percent: 45.5,
    endTank1Percent: 15.0,
    endTank2Percent: 95.0,
    transferredLitres: 495.0,
    avgFlowRateLpm: 5.18,
    durationSec: 573,
    shutdownReason: 'Motor Automatically Stopped – Tank 2 is full.',
    isSimulated: true,
  },
  {
    id: 'sim-sess-103',
    timestamp: new Date(Date.now() - 1000 * 60 * 65).toISOString(),
    startTank1Percent: 34.0,
    startTank2Percent: 22.0,
    endTank1Percent: 15.0,
    endTank2Percent: 41.0,
    transferredLitres: 190.0,
    avgFlowRateLpm: 5.05,
    durationSec: 226,
    shutdownReason: 'Motor Automatically Stopped – Tank 1 has insufficient water.',
    isSimulated: true,
  },
  {
    id: 'sim-sess-104',
    timestamp: new Date(Date.now() - 1000 * 60 * 24).toISOString(),
    startTank1Percent: 78.0,
    startTank2Percent: 38.0,
    endTank1Percent: 78.0,
    endTank2Percent: 38.0,
    transferredLitres: 0.0,
    avgFlowRateLpm: 0.0,
    durationSec: 10,
    shutdownReason: 'Motor Automatically Stopped – No water flow detected for 10s (dry-run protection).',
    isSimulated: true,
  },
];

export const INITIAL_SIMULATED_ALERTS = [
  {
    id: 'sim-init-1',
    timestamp: new Date(Date.now() - 1000 * 60 * 24).toISOString(),
    title: 'System Ready (Simulation Mode)',
    message:
      'Running hydraulic simulator. Use Fault & Scenario Controls or connect an ESP8266 gateway to test live hardware.',
    severity: 'info',
    code: 'SIM_BOOT',
    source: 'SIMULATOR',
    acknowledged: false,
  },
];
