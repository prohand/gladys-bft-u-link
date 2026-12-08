// -----------------------------------------------------------------------------
// BFT U-Link cloud client (the "U-Control" API used by the BFT mobile app).
//
// BFT publishes no local API for its U-Link gate controllers: the app, and the
// Home Assistant integrations this one reproduces, all go through two cloud
// hosts:
//   - ucontrol-api        OAuth2 "password" grant (client particle/particle)
//                         and the list of the automations of the account;
//   - ucontrol-dispatcher one GET per command on an automation:
//                         execute/open | close | stop | diagnosis.
// The diagnosis answers the position (0-100) and the speed of each of the two
// engines (one per leaf; a sliding gate only uses the first one).
//
// `fetch` is injected so the tests never touch the network. Tokens and the
// password never reach a log line nor an error message.
// -----------------------------------------------------------------------------

export const API_URL = 'https://ucontrol-api.bft-automation.com';
export const DISPATCHER_URL = 'https://ucontrol-dispatcher.bft-automation.com/automations';

// Fixed OAuth client of the BFT app (public, the same for every account).
const OAUTH_CLIENT = Buffer.from('particle:particle').toString('base64');

export const COMMANDS = Object.freeze({
  OPEN: 'open',
  CLOSE: 'close',
  STOP: 'stop',
  DIAGNOSIS: 'diagnosis',
});

// What the gate is doing, derived from the diagnosis (see parseDiagnosis).
export const GATE_STATES = Object.freeze({
  OPEN: 'open',
  CLOSED: 'closed',
  MOVING: 'moving',
  STOPPED: 'stopped',
});

const DEFAULT_TIMEOUT_MS = 15000;
// Renew the token this long before the expiry the cloud announced.
const TOKEN_RENEW_MARGIN_MS = 60000;

export class BftError extends Error {
  constructor(message) {
    super(message);
    this.name = this.constructor.name;
  }
}

/** The cloud refused the email/password. */
export class BftAuthError extends BftError {}

/** The cloud could not be reached, or answered an unexpected error. */
export class BftConnectionError extends BftError {}

/**
 * The gate controller has no open connection to the cloud ("Socket not
 * found"): it is powered off or lost its Internet access. Normal in the field,
 * reported as an offline gate rather than an integration failure.
 */
export class BftDeviceOfflineError extends BftConnectionError {}

export class BftClient {
  /**
   * @param {object} options
   * @param {string} options.email
   * @param {string} options.password
   * @param {typeof fetch} [options.fetch] injected in the tests
   * @param {number} [options.timeout] per request, in ms
   * @param {() => number} [options.now]
   */
  constructor({ email, password, fetch: fetchImpl = globalThis.fetch, timeout, now = Date.now }) {
    this.email = email;
    this.password = password;
    this.fetch = fetchImpl;
    this.timeout = timeout ?? DEFAULT_TIMEOUT_MS;
    this.now = now;
    this.accessToken = null;
    this.tokenExpiresAt = 0;
  }

  async request(url, init = {}) {
    try {
      return await this.fetch(url, { ...init, signal: AbortSignal.timeout(this.timeout) });
    } catch (err) {
      // The URL may carry the token: keep it out of the message.
      throw new BftConnectionError(`BFT cloud unreachable (${err.name ?? 'error'})`);
    }
  }

  /** Get a fresh access token (OAuth2 password grant). */
  async login() {
    const response = await this.request(`${API_URL}/oauth/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${OAUTH_CLIENT}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        grant_type: 'password',
        username: this.email,
        password: this.password,
      }).toString(),
    });
    if ([400, 401, 403].includes(response.status)) {
      throw new BftAuthError('BFT account refused: check the email and the password');
    }
    if (!response.ok) {
      throw new BftConnectionError(`BFT login failed (HTTP ${response.status})`);
    }
    const body = await readJson(response);
    if (typeof body?.access_token !== 'string' || body.access_token === '') {
      throw new BftAuthError('BFT login answered no access token');
    }
    this.accessToken = body.access_token;
    const expiresIn = Number(body.expires_in);
    this.tokenExpiresAt =
      Number.isFinite(expiresIn) && expiresIn > 0
        ? this.now() + expiresIn * 1000 - TOKEN_RENEW_MARGIN_MS
        : Number.POSITIVE_INFINITY;
    return this.accessToken;
  }

  async ensureToken() {
    if (!this.accessToken || this.now() >= this.tokenExpiresAt) {
      await this.login();
    }
    return this.accessToken;
  }

  /**
   * Run an authenticated request, logging in again once when the token was
   * refused (expired or revoked on the cloud side).
   */
  async authenticated(buildRequest) {
    for (let attempt = 0; ; attempt += 1) {
      const token = await this.ensureToken();
      const { url, init } = buildRequest(token);
      const response = await this.request(url, init);
      if ((response.status === 401 || response.status === 403) && attempt === 0) {
        this.accessToken = null;
        continue;
      }
      if (response.status === 401 || response.status === 403) {
        throw new BftAuthError(`BFT cloud refused the session (HTTP ${response.status})`);
      }
      return response;
    }
  }

  /**
   * The automations (gates) of the account.
   * @returns {Promise<Array<{ uuid: string, name: string, model: string | null }>>}
   */
  async listGates() {
    const response = await this.authenticated((token) => ({
      url: `${API_URL}/api/v1/users/?access_token=${encodeURIComponent(token)}`,
      init: { headers: { Accept: 'application/json' } },
    }));
    if (!response.ok) {
      throw new BftConnectionError(`BFT automations list failed (HTTP ${response.status})`);
    }
    const body = await readJson(response);
    const automations = body?.data?.automations;
    if (!Array.isArray(automations)) {
      throw new BftConnectionError('BFT automations list has an unexpected format');
    }
    return automations
      .filter((automation) => typeof automation?.uuid === 'string' && automation.uuid !== '')
      .map((automation) => ({
        uuid: automation.uuid,
        name: stringOrNull(automation.info?.name) ?? `BFT ${automation.uuid.slice(0, 8)}`,
        model: stringOrNull(automation.info?.model) ?? stringOrNull(automation.info?.type),
      }));
  }

  /**
   * Run one command on a gate (open, close, stop, diagnosis).
   * @returns {Promise<object>} the JSON answer (the status for a diagnosis)
   */
  async execute(uuid, command) {
    if (!Object.values(COMMANDS).includes(command)) {
      throw new BftError(`Unknown BFT command "${command}"`);
    }
    const response = await this.authenticated((token) => ({
      url: `${DISPATCHER_URL}/${encodeURIComponent(uuid)}/execute/${command}`,
      init: { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } },
    }));
    if (response.status === 400) {
      const text = await response.text().catch(() => '');
      if (/socket not found/i.test(text)) {
        throw new BftDeviceOfflineError('The gate is not connected to the BFT cloud');
      }
    }
    if (!response.ok) {
      throw new BftConnectionError(`BFT command ${command} failed (HTTP ${response.status})`);
    }
    return (await readJson(response)) ?? {};
  }

  /** Read the status of a gate. */
  async diagnosis(uuid) {
    const status = parseDiagnosis(await this.execute(uuid, COMMANDS.DIAGNOSIS));
    if (!status) {
      throw new BftConnectionError('BFT diagnosis has no engine data');
    }
    return status;
  }
}

/**
 * Turn a raw diagnosis into `{ state, position, leaves }`, or `null` when it
 * carries no engine data (the cloud sometimes answers an empty object).
 *
 * The position of the gate is the most open leaf: a pedestrian opening (one
 * leaf only) or a single-engine sliding gate (second engine always at 0) is
 * an open gate. Any engine speed means it is moving.
 */
export function parseDiagnosis(raw) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const first = toPercent(raw.first_engine_pos_int);
  const second = toPercent(raw.second_engine_pos_int);
  if (first === null && second === null) {
    return null;
  }
  const leaves = [first ?? 0, second ?? 0];
  const speeds = [raw.first_engine_vel_int, raw.second_engine_vel_int].map((v) =>
    Number.isFinite(Number(v)) ? Number(v) : 0,
  );
  const position = Math.max(...leaves);
  let state;
  if (speeds.some((speed) => speed !== 0)) {
    state = GATE_STATES.MOVING;
  } else if (position >= 100) {
    state = GATE_STATES.OPEN;
  } else if (position <= 0) {
    state = GATE_STATES.CLOSED;
  } else {
    state = GATE_STATES.STOPPED;
  }
  return { state, position, leaves };
}

function toPercent(value) {
  const number = Number(value);
  if (value === undefined || value === null || !Number.isFinite(number)) {
    return null;
  }
  return Math.min(100, Math.max(0, Math.round(number)));
}

function stringOrNull(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}
