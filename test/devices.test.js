import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { GATE_STATES } from '../src/bft.js';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import {
  COVER_STATE,
  buildGateDevice,
  commandFromCoverState,
  statesFromStatus,
  uuidFromExternalId,
} from '../src/devices/gate.js';
import { GATE_UUID } from './fake-bft-cloud.js';

const gladys = createFakeGladys();
const gate = { uuid: GATE_UUID, name: 'Driveway gate', model: 'B-EBA U-LINK' };

test('the gate is published and accepted by the fake Gladys', async () => {
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, [gate]));
  const [device] = gladys.fake.discoveredDevices;
  assert.equal(device.external_id, `ext:test-integration:gate:${GATE_UUID}`);
  assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_10_SECONDS);
  assert.deepEqual(device.params, [{ name: 'model', value: 'B-EBA U-LINK' }]);
});

test('every feature carries name, min, max, read_only and has_feedback', () => {
  for (const feature of buildGateDevice(gladys, gate).features) {
    assert.equal(typeof feature.name, 'string');
    assert.ok(Number.isFinite(feature.min), `${feature.external_id}: min`);
    assert.ok(Number.isFinite(feature.max), `${feature.external_id}: max`);
    assert.equal(typeof feature.read_only, 'boolean');
    assert.equal(typeof feature.has_feedback, 'boolean');
  }
});

test('the gate is a shutter: a controllable state and a read-only opening', () => {
  const [state, position] = buildGateDevice(gladys, gate).features;
  assert.equal(state.category, DEVICE_FEATURE_CATEGORIES.SHUTTER);
  assert.equal(state.type, DEVICE_FEATURE_TYPES.SHUTTER.STATE);
  assert.equal(state.read_only, false);
  assert.deepEqual([state.min, state.max], [-1, 1]);
  assert.equal(position.type, DEVICE_FEATURE_TYPES.SHUTTER.POSITION);
  assert.equal(position.read_only, true);
  assert.deepEqual([position.min, position.max], [0, 100]);
});

test('the external ids stay those of the BFT uuid, whatever the gate name', () => {
  const renamed = buildGateDevice(gladys, { ...gate, name: 'Front gate' });
  assert.equal(renamed.external_id, buildGateDevice(gladys, gate).external_id);
  assert.equal(uuidFromExternalId(gladys, renamed.external_id), GATE_UUID);
  assert.equal(uuidFromExternalId(gladys, `${renamed.external_id}:state`), GATE_UUID);
  assert.equal(uuidFromExternalId(gladys, 'ext:test-integration:plug:1'), null);
  assert.equal(uuidFromExternalId(gladys, undefined), null);
});

test('the shutter values map to the BFT commands', () => {
  assert.equal(commandFromCoverState(COVER_STATE.OPEN), 'open');
  assert.equal(commandFromCoverState(COVER_STATE.STOP), 'stop');
  assert.equal(commandFromCoverState(COVER_STATE.CLOSE), 'close');
  assert.throws(() => commandFromCoverState(2), /Unsupported/);
});

test('a moving gate publishes its opening only', () => {
  const states = statesFromStatus(gladys, GATE_UUID, { state: GATE_STATES.MOVING, position: 40 });
  assert.equal(states.length, 1);
  assert.equal(states[0].state, 40);
  const stopped = statesFromStatus(gladys, GATE_UUID, { state: GATE_STATES.STOPPED, position: 40 });
  assert.equal(stopped[1].state, COVER_STATE.STOP);
});
