import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../index.js';
import { BftClient } from '../src/bft.js';
import { GATE_UUID, SECOND_GATE_UUID, createFakeBftCloud } from './fake-bft-cloud.js';

async function boot({ gates, config, created = true } = {}) {
  const cloud = createFakeBftCloud(gates ? { gates } : {});
  const gladys = createFakeGladys({
    config: config ?? { email: cloud.email, password: cloud.password },
  });
  registerHandlers(gladys, {
    createClient: (options) => new BftClient({ ...options, fetch: cloud.fetch }),
  });
  await gladys.connect();
  if (created) {
    for (const device of gladys.fake.discoveredDevices) {
      await gladys.fake.deviceCreated(device);
    }
  }
  return { cloud, gladys, devices: gladys.fake.discoveredDevices };
}

const getContent = async (gladys, settings = {}, language = 'en') => {
  const ack = await gladys.fake.widgetGet('gate_status', { settings, language, units: 'metric' });
  assert.equal(ack.success, true, ack.error);
  return ack.data.content;
};

test('one gate: heading, live opening tile, status rows and the three buttons', async () => {
  const { gladys, devices } = await boot();
  await gladys.fake.poll(devices[0]);
  const content = await getContent(gladys);
  // [] = nothing the core would drop, truncate or trim to the content budget.
  assert.deepEqual(validateWidgetContent(content), []);
  const tile = content.components.find((c) => c.type === 'value');
  assert.equal(tile.device_feature, `${devices[0].external_id}:position`);
  const status = content.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].value, 'Closed');
  assert.deepEqual(
    content.components.filter((c) => c.type === 'button').map((c) => c.action.key),
    ['open', 'close', 'stop'],
  );
  // Opening from a dashboard asks for a confirmation.
  assert.equal(content.components.find((c) => c.action?.key === 'open').action.confirm, true);
});

test('the content follows the viewer language', async () => {
  const { gladys, devices } = await boot();
  await gladys.fake.poll(devices[0]);
  const content = await getContent(gladys, {}, 'fr');
  assert.equal(content.components.find((c) => c.type === 'status').items[0].value, 'Fermé');
});

test('a gate not added yet shows its last opening instead of a live tile', async () => {
  const { gladys, devices } = await boot({ created: false });
  await gladys.fake.poll(devices[0]);
  const content = await getContent(gladys);
  assert.deepEqual(validateWidgetContent(content), []);
  const tile = content.components.find((c) => c.type === 'value');
  assert.equal(tile.device_feature, undefined);
  assert.equal(tile.value, 0);
});

test('several gates: one status row each, or the chosen one', async () => {
  const { gladys, devices } = await boot({
    gates: [
      { uuid: GATE_UUID, name: 'Driveway gate' },
      { uuid: SECOND_GATE_UUID, name: 'Garden gate', online: false },
    ],
  });
  for (const device of devices) {
    await gladys.fake.poll(device);
  }
  const all = await getContent(gladys);
  assert.deepEqual(validateWidgetContent(all), []);
  assert.deepEqual(
    all.components[0].items.map((item) => [item.label, item.value]),
    [
      ['Driveway gate', 'Closed'],
      ['Garden gate', 'Offline'],
    ],
  );
  const chosen = await getContent(gladys, { device: devices[1].external_id });
  assert.equal(chosen.components.find((c) => c.type === 'text').text, 'Garden gate');
});

test('no account yet: a valid empty state', async () => {
  const { gladys } = await boot({ config: {} });
  const content = await getContent(gladys);
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].type, 'text');
});

test('every button of the content sends its command and answers a short toast', async () => {
  const { cloud, gladys, devices } = await boot();
  const buttons = (await getContent(gladys)).components.filter((c) => c.type === 'button');
  for (const { action } of buttons) {
    const ack = await gladys.fake.widgetAction('gate_status', action.key, action.params, {
      settings: {},
    });
    assert.equal(ack.success, true, ack.error);
    for (const text of Object.values(ack.data.message)) {
      assert.ok(text.length <= 200);
    }
  }
  assert.deepEqual(
    cloud.commands.map((c) => [c.uuid, c.command]),
    [
      [GATE_UUID, 'open'],
      [GATE_UUID, 'close'],
      [GATE_UUID, 'stop'],
    ],
  );
  assert.ok(devices.length === 1);
});

test('a button on an offline gate answers why instead of failing', async () => {
  const { cloud, gladys, devices } = await boot();
  cloud.setGate(GATE_UUID, { online: false });
  const ack = await gladys.fake.widgetAction(
    'gate_status',
    'open',
    { device: devices[0].external_id },
    { settings: {} },
  );
  assert.equal(ack.success, true);
  assert.match(ack.data.message.en, /not connected/);
});
