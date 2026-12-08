// -----------------------------------------------------------------------------
// In-memory BFT cloud for the tests: a `fetch` answering like the U-Control
// API and dispatcher, so the real BftClient runs without any network.
// (No test in this file: node --test imports it and finds nothing to run.)
// -----------------------------------------------------------------------------

import { API_URL, DISPATCHER_URL } from '../src/bft.js';

export const GATE_UUID = '7f3b2a10-0c1d-4e5f-8a9b-1c2d3e4f5a6b';
export const SECOND_GATE_UUID = '2a4c6e80-1b3d-4f5a-9c8e-7d6b5a4c3b2a';

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/**
 * @param {object} [options]
 * @param {Array<{ uuid, name, position?, online? }>} [options.gates]
 */
export function createFakeBftCloud({
  email = 'me@example.com',
  password = 'secret-password',
  gates = [{ uuid: GATE_UUID, name: 'Driveway gate', position: 0 }],
} = {}) {
  let tokenCounter = 0;
  const cloud = {
    email,
    password,
    tokens: new Set(),
    requests: [],
    commands: [],
    // Make the next requests fail at the network level.
    down: false,
    gates: new Map(
      gates.map((g) => [
        g.uuid,
        {
          name: g.name,
          online: g.online ?? true,
          first: g.position ?? 0,
          second: g.second ?? 0,
          velocity: 0,
        },
      ]),
    ),
    /** Revoke every token, as the cloud does when one expires. */
    expireTokens() {
      cloud.tokens.clear();
    },
    setGate(uuid, patch) {
      Object.assign(cloud.gates.get(uuid), patch);
    },
    async fetch(url, init = {}) {
      cloud.requests.push({ url, method: init.method ?? 'GET', headers: init.headers ?? {} });
      if (cloud.down) {
        throw new TypeError('fetch failed');
      }
      const parsed = new URL(url);

      if (url === `${API_URL}/oauth/token`) {
        const expected = `Basic ${Buffer.from('particle:particle').toString('base64')}`;
        const form = new URLSearchParams(init.body);
        if (
          init.headers.Authorization !== expected ||
          form.get('grant_type') !== 'password' ||
          form.get('username') !== cloud.email ||
          form.get('password') !== cloud.password
        ) {
          return json(400, { error: 'invalid_grant' });
        }
        tokenCounter += 1;
        const token = `token-${tokenCounter}`;
        cloud.tokens.add(token);
        return json(200, { access_token: token, token_type: 'bearer', expires_in: 7776000 });
      }

      if (parsed.origin + parsed.pathname === `${API_URL}/api/v1/users/`) {
        if (!cloud.tokens.has(parsed.searchParams.get('access_token'))) {
          return json(401, { error: 'invalid_token' });
        }
        return json(200, {
          data: {
            automations: [...cloud.gates.entries()].map(([uuid, gate]) => ({
              uuid,
              info: { name: gate.name, model: 'B-EBA U-LINK' },
            })),
          },
        });
      }

      if (url.startsWith(`${DISPATCHER_URL}/`)) {
        const token = (init.headers.Authorization ?? '').replace(/^Bearer /, '');
        if (!cloud.tokens.has(token)) {
          return json(401, { error: 'invalid_token' });
        }
        const [uuid, , command] = url.slice(DISPATCHER_URL.length + 1).split('/');
        const gate = cloud.gates.get(decodeURIComponent(uuid));
        if (!gate) {
          return json(404, { error: 'Automation not found' });
        }
        if (!gate.online) {
          return json(400, { error: 'Socket not found' });
        }
        if (command === 'diagnosis') {
          return json(200, {
            first_engine_pos_int: gate.first,
            second_engine_pos_int: gate.second,
            first_engine_vel_int: gate.velocity,
            second_engine_vel_int: 0,
          });
        }
        cloud.commands.push({ uuid: decodeURIComponent(uuid), command });
        return json(200, { status: 'done' });
      }

      return json(404, { error: 'not found' });
    },
  };
  return cloud;
}
