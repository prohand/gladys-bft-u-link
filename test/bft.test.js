import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BftAuthError,
  BftClient,
  BftConnectionError,
  BftDeviceOfflineError,
  GATE_STATES,
  parseDiagnosis,
} from '../src/bft.js';
import { GATE_UUID, createFakeBftCloud } from './fake-bft-cloud.js';

const clientFor = (cloud, overrides = {}) =>
  new BftClient({ email: cloud.email, password: cloud.password, fetch: cloud.fetch, ...overrides });

test('logs in with the password grant and lists the gates of the account', async () => {
  const cloud = createFakeBftCloud();
  const gates = await clientFor(cloud).listGates();
  assert.deepEqual(gates, [{ uuid: GATE_UUID, name: 'Driveway gate', model: 'B-EBA U-LINK' }]);
  assert.equal(cloud.requests[0].method, 'POST');
});

test('reuses the token, and logs in again once when the cloud revoked it', async () => {
  const cloud = createFakeBftCloud();
  const client = clientFor(cloud);
  await client.listGates();
  await client.listGates();
  assert.equal(cloud.requests.filter((r) => r.url.endsWith('/oauth/token')).length, 1);
  cloud.expireTokens();
  await client.listGates();
  assert.equal(cloud.requests.filter((r) => r.url.endsWith('/oauth/token')).length, 2);
});

test('renews the token before the expiry the cloud announced', async () => {
  const cloud = createFakeBftCloud();
  let now = 0;
  const client = clientFor(cloud, { now: () => now });
  await client.listGates();
  now = 7776000 * 1000; // the announced lifetime
  await client.listGates();
  assert.equal(cloud.requests.filter((r) => r.url.endsWith('/oauth/token')).length, 2);
});

test('a wrong password is an authentication error that never repeats the password', async () => {
  const cloud = createFakeBftCloud();
  const client = clientFor(cloud, { password: 'wrong-password' });
  await assert.rejects(client.listGates(), (err) => {
    assert.ok(err instanceof BftAuthError);
    assert.doesNotMatch(err.message, /wrong-password/);
    return true;
  });
});

test('sends the commands to the dispatcher with the bearer token', async () => {
  const cloud = createFakeBftCloud();
  await clientFor(cloud).execute(GATE_UUID, 'open');
  assert.deepEqual(cloud.commands, [{ uuid: GATE_UUID, command: 'open' }]);
  const dispatch = cloud.requests.at(-1);
  assert.match(dispatch.url, new RegExp(`/automations/${GATE_UUID}/execute/open$`));
  assert.match(dispatch.headers.Authorization, /^Bearer token-/);
});

test('refuses an unknown command before any request', async () => {
  const cloud = createFakeBftCloud();
  await assert.rejects(clientFor(cloud).execute(GATE_UUID, 'reboot'), /Unknown BFT command/);
  assert.equal(cloud.requests.length, 0);
});

test('a gate without a cloud socket is reported offline', async () => {
  const cloud = createFakeBftCloud();
  cloud.setGate(GATE_UUID, { online: false });
  await assert.rejects(clientFor(cloud).diagnosis(GATE_UUID), BftDeviceOfflineError);
});

test('a network failure is a connection error that never shows the token', async () => {
  const cloud = createFakeBftCloud();
  const client = clientFor(cloud);
  await client.listGates();
  cloud.down = true;
  await assert.rejects(client.listGates(), (err) => {
    assert.ok(err instanceof BftConnectionError);
    assert.doesNotMatch(err.message, /token-/);
    return true;
  });
});

test('reads the diagnosis of a gate', async () => {
  const cloud = createFakeBftCloud();
  cloud.setGate(GATE_UUID, { first: 100, second: 100 });
  assert.deepEqual(await clientFor(cloud).diagnosis(GATE_UUID), {
    state: GATE_STATES.OPEN,
    position: 100,
    leaves: [100, 100],
  });
});

test('parseDiagnosis derives the state from the engines', () => {
  const diag = (first, second, v1 = 0, v2 = 0) =>
    parseDiagnosis({
      first_engine_pos_int: first,
      second_engine_pos_int: second,
      first_engine_vel_int: v1,
      second_engine_vel_int: v2,
    });
  assert.equal(diag(0, 0).state, GATE_STATES.CLOSED);
  assert.equal(diag(100, 100).state, GATE_STATES.OPEN);
  // A sliding gate only drives the first engine.
  assert.equal(diag(100, 0).state, GATE_STATES.OPEN);
  assert.equal(diag(40, 40).state, GATE_STATES.STOPPED);
  assert.equal(diag(40, 40, 12).state, GATE_STATES.MOVING);
  assert.equal(diag(40, 40, 0, -8).state, GATE_STATES.MOVING);
  assert.equal(diag(40, 55).position, 55);
  assert.equal(diag(130, 0).position, 100);
  assert.equal(parseDiagnosis({}), null);
  assert.equal(parseDiagnosis(null), null);
  assert.equal(parseDiagnosis({ first_engine_pos_int: 'n/a' }), null);
});
