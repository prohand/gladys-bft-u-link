import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../index.js';
import { BftClient } from '../src/bft.js';
import { GATE_UUID, createFakeBftCloud } from './fake-bft-cloud.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declaredOutputs = (key) =>
  manifest.scene_actions.find((action) => action.key === key).outputs.map((o) => o.key);

async function boot() {
  const cloud = createFakeBftCloud();
  const gladys = createFakeGladys({
    config: { email: cloud.email, password: cloud.password },
  });
  registerHandlers(gladys, {
    createClient: (options) => new BftClient({ ...options, fetch: cloud.fetch }),
  });
  await gladys.connect();
  const device = gladys.fake.discoveredDevices[0];
  return { cloud, gladys, device };
}

test('gate_command sends the command and resolves the declared outputs', async () => {
  const { cloud, gladys, device } = await boot();
  const ack = await gladys.fake.sceneAction('gate_command', {
    device: device.external_id,
    command: 'close',
  });
  assert.deepEqual(ack, { success: true, data: { outputs: { command: 'close', sent: true } } });
  assert.deepEqual(Object.keys(ack.data.outputs).sort(), declaredOutputs('gate_command').sort());
  assert.deepEqual(cloud.commands, [{ uuid: GATE_UUID, command: 'close' }]);
});

test('gate_command refuses an unknown command or a foreign device', async () => {
  const { cloud, gladys, device } = await boot();
  const unknown = await gladys.fake.sceneAction('gate_command', {
    device: device.external_id,
    command: 'explode',
  });
  assert.equal(unknown.success, false);
  const foreign = await gladys.fake.sceneAction('gate_command', {
    device: 'ext:other-integration:plug:1',
    command: 'open',
  });
  assert.equal(foreign.success, false);
  assert.deepEqual(cloud.commands, []);
});

test('refresh_gate reads the gate and resolves its state, opening and connection', async () => {
  const { cloud, gladys, device } = await boot();
  cloud.setGate(GATE_UUID, { first: 60, second: 60 });
  const ack = await gladys.fake.sceneAction('refresh_gate', { device: device.external_id });
  assert.deepEqual(ack, {
    success: true,
    data: { outputs: { state: 'stopped', position: 60, online: true } },
  });
  assert.deepEqual(Object.keys(ack.data.outputs).sort(), declaredOutputs('refresh_gate').sort());
});

test('refresh_gate answers an offline gate instead of failing the scene', async () => {
  const { cloud, gladys, device } = await boot();
  cloud.setGate(GATE_UUID, { online: false });
  const ack = await gladys.fake.sceneAction('refresh_gate', { device: device.external_id });
  assert.deepEqual(ack, {
    success: true,
    data: { outputs: { state: 'unknown', position: 0, online: false } },
  });
});
