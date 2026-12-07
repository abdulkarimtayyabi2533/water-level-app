import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_THRESHOLDS, evaluateSafetyState } from '../src/logic/safetyEngine.js';
import { SimulationEngine } from '../src/services/simulationEngine.js';
import { normalizeHardwarePayload } from '../src/services/hardwareCommunication.js';

test('Condition 1: Tank 1 low-water automatic motor shutdown', () => {
  const sim = new SimulationEngine(DEFAULT_THRESHOLDS);
  sim.setTankLevel('tank1', 16);
  const startRes = sim.sendMotorCommand({ command: 'START', mode: 'MANUAL' });
  assert.equal(startRes.ok, true);
  assert.equal(sim.getSnapshot().motor.status, 'ON');

  // Tick enough times for Tank 1 to drop from 16% to <= 15%
  for (let i = 0; i < 10; i++) {
    sim.tick();
  }

  const snap = sim.getSnapshot();
  assert.equal(snap.motor.status, 'OFF');
  assert.match(snap.motor.lastShutdownReason, /Tank 1 has insufficient water/i);
  assert.ok(snap.tank1.levelPercent <= DEFAULT_THRESHOLDS.tank1MinSafePercent);
});

test('Condition 2 & 3: Tank 2 almost-full warning and full automatic shutdown', () => {
  const sim = new SimulationEngine(DEFAULT_THRESHOLDS);
  const alerts = [];
  sim.onAlert((a) => alerts.push(a));

  sim.setTankLevel('tank1', 80);
  sim.setTankLevel('tank2', 89);
  assert.equal(sim.sendMotorCommand({ command: 'START', mode: 'AUTO' }).ok, true);

  // Tick through 90% warning up to 95% cutoff (~60 L at ~1.8 L/s)
  for (let i = 0; i < 40; i++) {
    sim.tick();
  }

  const snap = sim.getSnapshot();
  assert.equal(snap.motor.status, 'OFF');
  assert.match(snap.motor.lastShutdownReason, /Tank 2 is full/i);
  assert.ok(alerts.some((a) => a.code === 'TANK2_ALMOST_FULL'));
  assert.ok(alerts.some((a) => a.code === 'AUTO_SHUTDOWN'));
});

test('Condition 4: Motor ON with zero flow triggers warning then automatic dry-run cutoff', () => {
  const sim = new SimulationEngine(DEFAULT_THRESHOLDS);
  const alerts = [];
  sim.onAlert((a) => alerts.push(a));

  sim.toggleNoFlowFault(true);
  assert.equal(sim.sendMotorCommand({ command: 'START', mode: 'MANUAL' }).ok, true);

  // Grace period is 5s, shutdown is 10s
  for (let i = 0; i < 5; i++) {
    sim.tick();
  }
  assert.equal(sim.getSnapshot().motor.status, 'ON');
  assert.ok(alerts.some((a) => a.code === 'NO_FLOW_WARNING'));

  for (let i = 0; i < 5; i++) {
    sim.tick();
  }
  const snap = sim.getSnapshot();
  assert.equal(snap.motor.status, 'OFF');
  assert.match(snap.motor.lastShutdownReason, /No water flow detected/i);
});

test('Safety interlock blocks motor start when Tank 1 is critical, Tank 2 is full, or WiFi is offline', () => {
  const sim = new SimulationEngine(DEFAULT_THRESHOLDS);
  sim.setTankLevel('tank1', 12);
  let safety = evaluateSafetyState(sim.getSnapshot(), DEFAULT_THRESHOLDS, 0);
  assert.equal(safety.canStartMotor, false);
  assert.equal(sim.sendMotorCommand({ command: 'START' }).ok, false);

  sim.setTankLevel('tank1', 70);
  sim.setTankLevel('tank2', 96);
  safety = evaluateSafetyState(sim.getSnapshot(), DEFAULT_THRESHOLDS, 0);
  assert.equal(safety.canStartMotor, false);
  assert.equal(sim.sendMotorCommand({ command: 'START' }).ok, false);

  sim.setTankLevel('tank2', 40);
  sim.toggleWifiConnection();
  safety = evaluateSafetyState(sim.getSnapshot(), DEFAULT_THRESHOLDS, 0);
  assert.equal(safety.canStartMotor, false);
  assert.equal(sim.sendMotorCommand({ command: 'START' }).ok, false);
});

test('Hardware payload normalizer validates and tags live payloads as HARDWARE', () => {
  const normalized = normalizeHardwarePayload({
    tank1: { levelPercent: 65, waterLitres: 650, capacityLitres: 1000 },
    tank2: { levelPercent: 75, waterLitres: 750, capacityLitres: 1000 },
    flow: { rateLpm: 5.2, totalLitres: 18.5 },
    motor: { status: 'ON', mode: 'MANUAL' },
    system: {
      wifiConnected: true,
      flowSensorConnected: true,
      tank1SensorConnected: true,
      tank2SensorConnected: true,
    },
  });
  assert.equal(normalized.dataSource, 'HARDWARE');
  assert.equal(normalized.flow.rateLpm, 5.2);
  assert.equal(normalized.motor.status, 'ON');
});
