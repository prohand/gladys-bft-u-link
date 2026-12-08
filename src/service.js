// -----------------------------------------------------------------------------
// Gate service: the state of the BFT gates of the account, shared by the device
// handlers (index.js), the scene actions (src/scenes.js), the dashboard widget
// (src/widgets.js) and the manifest action.
//
// It owns the BFT cloud client, remembers the last diagnosis of every gate, and
// turns the changes into what Gladys understands:
//   - feature states (publishChangedStates: only what changed);
//   - transport badges (cloud, or unreachable when the gate lost the cloud);
//   - scene events (gate_state_changed, gate_connection_changed), one per
//     transition, never on the first read;
//   - the connection status of the integration (account refused, cloud down).
// -----------------------------------------------------------------------------

import { DEVICE_TRANSPORTS, createLogger } from '@gladysassistant/integration-sdk';
import {
  BftAuthError,
  BftClient,
  BftConnectionError,
  BftDeviceOfflineError,
  COMMANDS,
  GATE_STATES,
} from './bft.js';
import { hasCredentials } from './config.js';
import { buildDiscoveredDevices } from './devices/index.js';
import { SCENE_TRIGGERS, gateIds, statesFromStatus, uuidFromExternalId } from './devices/gate.js';

const logger = createLogger({ name: 'bft' });

// After a command, read the gate at every Gladys poll (10 s) this long: a BFT
// gate takes 15 to 60 s to travel, the poll catches the movement and the end.
export const FAST_POLL_WINDOW_MS = 90000;
// Gladys polls every 10 s with a few ms of drift: a read due within the next
// 5 s runs now, so a 30 s interval does not slip to 40 s.
const POLL_TOLERANCE_MS = 5000;

export const CONNECTION = Object.freeze({ ONLINE: 'online', OFFLINE: 'offline' });

export const MESSAGES = Object.freeze({
  NOT_CONFIGURED: {
    en: 'Enter the email and the password of your BFT account.',
    fr: 'Saisissez l’e-mail et le mot de passe de votre compte BFT.',
    de: 'Geben Sie die E-Mail-Adresse und das Passwort Ihres BFT-Kontos ein.',
    es: 'Introduzca el correo electrónico y la contraseña de su cuenta BFT.',
  },
  AUTH_FAILED: {
    en: 'The BFT account refused the email or the password.',
    fr: 'Le compte BFT a refusé l’e-mail ou le mot de passe.',
    de: 'Das BFT-Konto hat die E-Mail-Adresse oder das Passwort abgelehnt.',
    es: 'La cuenta BFT ha rechazado el correo electrónico o la contraseña.',
  },
  CLOUD_UNREACHABLE: {
    en: 'The BFT cloud cannot be reached, new attempt at the next refresh.',
    fr: 'Le cloud BFT est injoignable, nouvel essai au prochain rafraîchissement.',
    de: 'Die BFT-Cloud ist nicht erreichbar, neuer Versuch bei der nächsten Aktualisierung.',
    es: 'No se puede acceder a la nube de BFT, nuevo intento en la próxima actualización.',
  },
  GATE_OFFLINE: {
    en: 'The gate is not connected to the BFT cloud.',
    fr: 'Le portail n’est pas connecté au cloud BFT.',
    de: 'Das Tor ist nicht mit der BFT-Cloud verbunden.',
    es: 'La cancela no está conectada a la nube de BFT.',
  },
});

/** Error whose `messages` holds the same text in every language. */
export class GateServiceError extends Error {
  constructor(messages) {
    super(messages.en);
    this.name = 'GateServiceError';
    this.messages = messages;
  }
}

export class GateService {
  /**
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
   * @param {object} [options]
   * @param {(options: object) => BftClient} [options.createClient] injected in the tests
   * @param {() => number} [options.now]
   * @param {() => void} [options.onChange] called when a state or a connection changed
   */
  constructor(gladys, { createClient, now = Date.now, onChange = () => {} } = {}) {
    this.gladys = gladys;
    this.createClient = createClient ?? ((options) => new BftClient(options));
    this.now = now;
    this.onChange = onChange;
    this.config = null;
    this.client = null;
    /** @type {Map<string, object>} runtime state of each gate, by uuid */
    this.gates = new Map();
    // Last connection status sent to Gladys: `true`, or the message of the
    // failure (null until the first report).
    this.accountStatus = null;
  }

  /** Apply a (normalized) configuration; new credentials mean a new session. */
  configure(config) {
    const previous = this.config;
    this.config = config;
    if (!previous || previous.email !== config.email || previous.password !== config.password) {
      this.client = null;
    }
  }

  getClient() {
    if (!this.config || !hasCredentials(this.config)) {
      throw new GateServiceError(MESSAGES.NOT_CONFIGURED);
    }
    if (!this.client) {
      this.client = this.createClient({ email: this.config.email, password: this.config.password });
    }
    return this.client;
  }

  /**
   * (Re)connect to the account: list the gates, publish them, report the
   * connection status. Never throws: a failure is reported in the
   * Configuration screen and retried at the next poll or scan.
   */
  async start() {
    if (!hasCredentials(this.config ?? {})) {
      await this.reportAccount(MESSAGES.NOT_CONFIGURED);
      return [];
    }
    try {
      return await this.discover();
    } catch (err) {
      logger.warn(`BFT account connection failed: ${err.message}`);
      return [];
    }
  }

  /** List the gates of the account and publish them as discovered devices. */
  async discover() {
    const gates = await this.call(() => this.getClient().listGates());
    for (const gate of gates) {
      Object.assign(this.entry(gate.uuid), { name: gate.name, model: gate.model, listed: true });
    }
    await this.gladys.publishDiscoveredDevices(buildDiscoveredDevices(this.gladys, gates));
    logger.info(`${gates.length} BFT gate(s) found`);
    return gates;
  }

  /** Runtime state of a gate, created on first use. */
  entry(uuid) {
    let gate = this.gates.get(uuid);
    if (!gate) {
      gate = {
        uuid,
        name: null,
        model: null,
        listed: false,
        status: null,
        online: null,
        lastRead: 0,
        fastUntil: 0,
        updatedAt: null,
      };
      this.gates.set(uuid, gate);
    }
    return gate;
  }

  /** The uuid of a gate device external_id; throws on a foreign id. */
  uuidOf(externalId) {
    const uuid = uuidFromExternalId(this.gladys, externalId);
    if (!uuid) {
      throw new Error(`${externalId} is not a BFT gate of this integration`);
    }
    return uuid;
  }

  /**
   * `onPoll` handler: read the gate when due — at every poll while it moves or
   * right after a command, at the configured interval otherwise. Resolves
   * whether the gate was read.
   */
  async poll(device) {
    const uuid = this.uuidOf(device.external_id);
    const gate = this.entry(uuid);
    const now = this.now();
    const interval = (this.config?.poll_frequency ?? 30) * 1000;
    const due =
      gate.lastRead === 0 ||
      gate.status?.state === GATE_STATES.MOVING ||
      now < gate.fastUntil ||
      now - gate.lastRead >= interval - POLL_TOLERANCE_MS;
    if (!due) {
      return false;
    }
    try {
      await this.refresh(uuid);
    } catch (err) {
      // An offline gate is a normal situation, already reported by its badge
      // and its scene event: do not fail the poll for it.
      if (!(err instanceof BftDeviceOfflineError)) {
        throw err;
      }
    }
    return true;
  }

  /** Read the status of a gate now, publish what changed, and return it. */
  async refresh(uuid) {
    const gate = this.entry(uuid);
    let status;
    try {
      status = await this.call(() => this.getClient().diagnosis(uuid));
    } catch (err) {
      gate.lastRead = this.now();
      if (err instanceof BftDeviceOfflineError) {
        await this.setOnline(gate, false);
      }
      throw err;
    }
    gate.lastRead = this.now();
    gate.updatedAt = new Date(gate.lastRead).toISOString();
    const previous = gate.status;
    gate.status = status;
    await this.setOnline(gate, true);
    await this.gladys.publishChangedStates(statesFromStatus(this.gladys, uuid, status));
    if (previous && previous.state !== status.state) {
      await this.fireEvent(SCENE_TRIGGERS.STATE_CHANGED, {
        device: gateIds(this.gladys, uuid).device,
        state: status.state,
        previous_state: previous.state,
        position: status.position,
      });
      this.onChange();
    }
    return this.snapshot(uuid);
  }

  /** Send open / close / stop to a gate. */
  async command(uuid, command) {
    if (![COMMANDS.OPEN, COMMANDS.CLOSE, COMMANDS.STOP].includes(command)) {
      throw new Error(`Unsupported gate command "${command}"`);
    }
    const gate = this.entry(uuid);
    logger.info(`Gate ${gate.name ?? uuid}: ${command}`);
    try {
      await this.call(() => this.getClient().execute(uuid, command));
    } catch (err) {
      if (err instanceof BftDeviceOfflineError) {
        await this.setOnline(gate, false);
        throw new GateServiceError(MESSAGES.GATE_OFFLINE);
      }
      throw err;
    }
    // Follow the movement closely from now on (see FAST_POLL_WINDOW_MS).
    gate.fastUntil = this.now() + FAST_POLL_WINDOW_MS;
    await this.setOnline(gate, true);
  }

  /** What the scene actions and the widget know of a gate. */
  snapshot(uuid) {
    const gate = this.entry(uuid);
    const externalId = gateIds(this.gladys, uuid).device;
    const created = (this.gladys.devices ?? []).find((d) => d.external_id === externalId);
    return {
      uuid,
      external_id: externalId,
      name: created?.name ?? gate.name ?? uuid,
      state: gate.status?.state ?? null,
      position: gate.status?.position ?? null,
      online: gate.online,
      updated_at: gate.updatedAt,
    };
  }

  /**
   * The gates to show: the devices the user created in Gladys, or else the
   * gates found on the account.
   */
  listGates() {
    const created = (this.gladys.devices ?? [])
      .map((device) => uuidFromExternalId(this.gladys, device.external_id))
      .filter(Boolean);
    const uuids =
      created.length > 0
        ? created
        : [...this.gates.values()].filter((g) => g.listed).map((g) => g.uuid);
    return uuids.map((uuid) => this.snapshot(uuid));
  }

  // --- internals -------------------------------------------------------------

  /**
   * Run a cloud call and keep the connection status of the integration in
   * line with its outcome: an accepted call means the account works, a
   * refused login or an unreachable cloud is shown in the Configuration
   * screen. A gate that is offline says nothing about the account.
   */
  async call(fn) {
    try {
      const result = await fn();
      await this.reportAccount(true);
      return result;
    } catch (err) {
      if (err instanceof GateServiceError) {
        await this.reportAccount(err.messages);
      } else if (err instanceof BftAuthError) {
        this.client = null;
        await this.reportAccount(MESSAGES.AUTH_FAILED);
        throw new GateServiceError(MESSAGES.AUTH_FAILED);
      } else if (err instanceof BftDeviceOfflineError) {
        await this.reportAccount(true);
      } else if (err instanceof BftConnectionError) {
        await this.reportAccount(MESSAGES.CLOUD_UNREACHABLE);
      }
      throw err;
    }
  }

  async reportAccount(status) {
    if (this.accountStatus === status) {
      return;
    }
    this.accountStatus = status;
    try {
      if (status === true) {
        await this.gladys.setConnectionStatus(true);
      } else {
        await this.gladys.setConnectionStatus(false, status);
      }
    } catch (err) {
      logger.warn(`Connection status not reported: ${err.message}`);
    }
  }

  async setOnline(gate, online) {
    if (gate.online === online) {
      return;
    }
    const previous = gate.online;
    gate.online = online;
    const externalId = gateIds(this.gladys, gate.uuid).device;
    try {
      await this.gladys.publishTransports([
        {
          external_id: externalId,
          transport: online ? DEVICE_TRANSPORTS.CLOUD : DEVICE_TRANSPORTS.UNREACHABLE,
        },
      ]);
    } catch (err) {
      logger.warn(`Transport badge not published: ${err.message}`);
    }
    if (previous !== null) {
      logger.info(`Gate ${gate.name ?? gate.uuid} is ${online ? 'back online' : 'offline'}`);
      await this.fireEvent(SCENE_TRIGGERS.CONNECTION_CHANGED, {
        device: externalId,
        connection: online ? CONNECTION.ONLINE : CONNECTION.OFFLINE,
      });
    }
    this.onChange();
  }

  async fireEvent(key, data) {
    try {
      await this.gladys.publishSceneEvent(key, data);
    } catch (err) {
      // A refused event (rate limit, old core) must not fail the poll.
      logger.warn(`Scene event ${key} not published: ${err.message}`);
    }
  }
}
