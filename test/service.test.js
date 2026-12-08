// -----------------------------------------------------------------------------
// The integration end to end: index.js handlers, against the SDK's fake Gladys
// and the in-memory BFT cloud (test/fake-bft-cloud.js). No network.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../index.js';
import { BftClient } from '../src/bft.js';
import { FAST_POLL_WINDOW_MS, MESSAGES } from '../src/service.js';
import { COVER_STATE } from '../src/devices/gate.js';
import { GATE_UUID, SECOND_GATE_UUID, createFakeBftCloud } from './fake-bft-cloud.js';

const CONFIG = { email: 'me@example.com', password: 'secret-password', poll_frequency: 30 };

async function boot({ config = CONFIG, gates, created = true } = {}) {
  const cloud = createFakeBftCloud(gates ? { gates } : {});
  const clock = { now: 1_000_000 };
  const gladys = createFakeGladys({ config });
  const service = registerHandlers(gladys, {
    createClient: (options) => new BftClient({ ...options, fetch: cloud.fetch }),
    now: () => clock.now,
  });
  await gladys.connect();
  if (created) {
    // The user adds the discovered gates in Gladys.
    for (const device of gladys.fake.discoveredDevices) {
      await gladys.fake.deviceCreated(device);
    }
  }
  const device = gladys.fake.discoveredDevices[0];
  const feature = (key) => `${device.external_id}:${key}`;
  return { cloud, clock, gladys, service, device, feature };
}

test('publishes the gates of the account on connection and reports the account connected', async () => {
  const { gladys, device } = await boot({ created: false });
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  assert.equal(device.name, 'Driveway gate');
  assert.equal(device.external_id, `ext:test-integration:gate:${GATE_UUID}`);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
});

test('without credentials, asks for them in the Configuration screen', async () => {
  const { gladys, cloud } = await boot({ config: {}, created: false });
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.deepEqual(gladys.fake.connectionStatus.message, MESSAGES.NOT_CONFIGURED);
  assert.equal(cloud.requests.length, 0);
});

test('a refused password is reported, then fixed by a new configuration', async () => {
  const { gladys } = await boot({
    config: { ...CONFIG, password: 'wrong-password' },
    created: false,
  });
  assert.deepEqual(gladys.fake.connectionStatus, {
    connected: false,
    message: MESSAGES.AUTH_FAILED,
  });
  await gladys.fake.configUpdated(CONFIG);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('the scan lists every gate of the account', async () => {
  const { gladys } = await boot({
    gates: [
      { uuid: GATE_UUID, name: 'Driveway gate' },
      { uuid: SECOND_GATE_UUID, name: 'Garden gate' },
    ],
    created: false,
  });
  await gladys.fake.scanRequest();
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((d) => d.name),
    ['Driveway gate', 'Garden gate'],
  );
});

test('the poll publishes the opening and the state of the gate', async () => {
  const { gladys, device, feature, cloud } = await boot();
  cloud.setGate(GATE_UUID, { first: 100, second: 100 });
  assert.deepEqual(await gladys.fake.poll(device), { success: true });
  assert.equal(gladys.fake.lastState(feature('position')), 100);
  assert.equal(gladys.fake.lastState(feature('state')), COVER_STATE.OPEN);
  assert.equal(gladys.fake.transports.at(-1).transport, 'cloud');
  // The first read says nothing happened: no scene event.
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('a gate at rest is read at the configured interval only', async () => {
  const { gladys, device, cloud, clock } = await boot();
  const diagnoses = () => cloud.requests.filter((r) => r.url.endsWith('/diagnosis')).length;
  await gladys.fake.poll(device);
  clock.now += 10_000;
  await gladys.fake.poll(device);
  assert.equal(diagnoses(), 1);
  clock.now += 20_000;
  await gladys.fake.poll(device);
  assert.equal(diagnoses(), 2);
});

test('a state change fires gate_state_changed once, with the scene variables', async () => {
  const { gladys, device, cloud, clock } = await boot();
  await gladys.fake.poll(device); // closed
  cloud.setGate(GATE_UUID, { first: 35, velocity: 20 });
  clock.now += 30_000;
  await gladys.fake.poll(device); // moving
  cloud.setGate(GATE_UUID, { first: 100, velocity: 0 });
  clock.now += 10_000; // a moving gate is read at every poll
  await gladys.fake.poll(device); // open
  clock.now += 30_000;
  await gladys.fake.poll(device); // still open: no event
  assert.deepEqual(gladys.fake.sceneEvents, [
    {
      key: 'gate_state_changed',
      data: { device: device.external_id, state: 'moving', previous_state: 'closed', position: 35 },
    },
    {
      key: 'gate_state_changed',
      data: { device: device.external_id, state: 'open', previous_state: 'moving', position: 100 },
    },
  ]);
  assert.ok(gladys.fake.widgetRefreshes.includes('gate_status'));
});

test('a gate losing the cloud turns unreachable and fires gate_connection_changed', async () => {
  const { gladys, device, cloud, clock } = await boot();
  await gladys.fake.poll(device);
  cloud.setGate(GATE_UUID, { online: false });
  clock.now += 30_000;
  // An offline gate is not a failed poll.
  assert.deepEqual(await gladys.fake.poll(device), { success: true });
  assert.equal(gladys.fake.transports.at(-1).transport, 'unreachable');
  // The account itself still works.
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  cloud.setGate(GATE_UUID, { online: true });
  clock.now += 30_000;
  await gladys.fake.poll(device);
  assert.equal(gladys.fake.transports.at(-1).transport, 'cloud');
  assert.deepEqual(
    gladys.fake.sceneEvents.map((e) => e.data.connection),
    ['offline', 'online'],
  );
});

test('an unreachable cloud fails the poll and is reported in the Configuration screen', async () => {
  const { gladys, device, cloud } = await boot();
  cloud.down = true;
  const ack = await gladys.fake.poll(device);
  assert.equal(ack.success, false);
  assert.deepEqual(gladys.fake.connectionStatus.message, MESSAGES.CLOUD_UNREACHABLE);
});

test('the dashboard buttons of the shutter send open, close and stop', async () => {
  const { gladys, device, feature, cloud } = await boot();
  const state = device.features.find((f) => f.external_id === feature('state'));
  for (const value of [COVER_STATE.OPEN, COVER_STATE.STOP, COVER_STATE.CLOSE]) {
    assert.deepEqual(await gladys.fake.setValue(device, state, value), { success: true });
  }
  assert.deepEqual(
    cloud.commands.map((c) => c.command),
    ['open', 'stop', 'close'],
  );
});

test('the opening percentage cannot be set, nor an unknown state value', async () => {
  const { gladys, device, feature, cloud } = await boot();
  const position = device.features.find((f) => f.external_id === feature('position'));
  const state = device.features.find((f) => f.external_id === feature('state'));
  assert.equal((await gladys.fake.setValue(device, position, 50)).success, false);
  assert.equal((await gladys.fake.setValue(device, state, 7)).success, false);
  assert.deepEqual(cloud.commands, []);
});

test('after a command, the gate is followed at every poll', async () => {
  const { gladys, device, feature, cloud, clock } = await boot();
  const diagnoses = () => cloud.requests.filter((r) => r.url.endsWith('/diagnosis')).length;
  await gladys.fake.poll(device);
  const state = device.features.find((f) => f.external_id === feature('state'));
  await gladys.fake.setValue(device, state, COVER_STATE.OPEN);
  clock.now += 10_000;
  await gladys.fake.poll(device);
  clock.now += 10_000;
  await gladys.fake.poll(device);
  assert.equal(diagnoses(), 3);
  clock.now += FAST_POLL_WINDOW_MS;
  await gladys.fake.poll(device);
  clock.now += 10_000;
  await gladys.fake.poll(device); // back to the 30 s interval
  assert.equal(diagnoses(), 4);
});

test('a command to an offline gate fails with a clear message', async () => {
  const { gladys, device, feature, cloud } = await boot();
  cloud.setGate(GATE_UUID, { online: false });
  const state = device.features.find((f) => f.external_id === feature('state'));
  const ack = await gladys.fake.setValue(device, state, COVER_STATE.OPEN);
  assert.equal(ack.success, false);
  assert.match(ack.error, /not connected to the BFT cloud/);
});

test('the test_connection action lists the gates found', async () => {
  const { gladys } = await boot({ created: false });
  const ack = await gladys.fake.action('test_connection', {});
  assert.equal(ack.success, true);
  assert.equal(ack.data.message.en, 'Connected: 1 gate(s) found (Driveway gate).');
  assert.match(ack.data.message.fr, /^Connecté : 1 portail/);
});

test('the test_connection action explains a missing configuration', async () => {
  const { gladys } = await boot({ config: {}, created: false });
  const ack = await gladys.fake.action('test_connection', {});
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.message, MESSAGES.NOT_CONFIGURED);
});
