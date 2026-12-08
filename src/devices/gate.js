// -----------------------------------------------------------------------------
// BFT gate (one automation of the U-Link account).
//
// Published as a Gladys "shutter": its `state` feature is the standard
// open / close / stop control (the dashboard shows the three buttons and the
// scenes can drive it), its `position` feature the opening percentage the
// diagnosis reports. The external ids are built from the automation uuid the
// BFT cloud gives the gate: renaming the gate in the BFT app never creates a
// new device in Gladys.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { COMMANDS, GATE_STATES } from '../bft.js';

export const GATE_TYPE = 'gate';

export const FEATURES = Object.freeze({ STATE: 'state', POSITION: 'position' });

// Values of the Gladys shutter `state` feature (COVER_STATE in the Gladys
// core): what the dashboard buttons send, and what the integration reports.
export const COVER_STATE = Object.freeze({ OPEN: 1, STOP: 0, CLOSE: -1 });

const COMMAND_BY_COVER_STATE = new Map([
  [COVER_STATE.OPEN, COMMANDS.OPEN],
  [COVER_STATE.STOP, COMMANDS.STOP],
  [COVER_STATE.CLOSE, COMMANDS.CLOSE],
]);

// What a settled gate reports on the `state` feature. A moving gate reports
// nothing: its direction is unknown, the last command stays displayed.
const COVER_STATE_BY_GATE_STATE = {
  [GATE_STATES.OPEN]: COVER_STATE.OPEN,
  [GATE_STATES.CLOSED]: COVER_STATE.CLOSE,
  [GATE_STATES.STOPPED]: COVER_STATE.STOP,
};

// Gladys polls the gates every 10 s: a moving gate is read at each poll, a gate
// at rest at the user's interval (see GateService.poll).
export const GATE_POLL_FREQUENCY = DEVICE_POLL_FREQUENCIES.EVERY_10_SECONDS;

// Scene triggers the gates fire (declared in the manifest `scene_triggers`).
export const SCENE_TRIGGERS = Object.freeze({
  STATE_CHANGED: 'gate_state_changed',
  CONNECTION_CHANGED: 'gate_connection_changed',
});

export function gateIds(gladys, uuid) {
  return gladys.externalIds(GATE_TYPE, uuid);
}

/**
 * The automation uuid behind a device external_id, or null when the id is
 * not one of a gate of this integration.
 */
export function uuidFromExternalId(gladys, externalId) {
  if (typeof externalId !== 'string') {
    return null;
  }
  const prefix = gateIds(gladys, '').device;
  if (!externalId.startsWith(prefix)) {
    return null;
  }
  const [uuid] = externalId.slice(prefix.length).split(':');
  return uuid || null;
}

/** Discovery payload of one gate. */
export function buildGateDevice(gladys, gate) {
  const ids = gateIds(gladys, gate.uuid);
  return {
    name: gate.name,
    external_id: ids.device,
    should_poll: true,
    poll_frequency: GATE_POLL_FREQUENCY,
    ...(gate.model ? { params: [{ name: 'model', value: gate.model }] } : {}),
    features: [
      {
        name: 'Gate',
        external_id: ids.feature(FEATURES.STATE),
        category: DEVICE_FEATURE_CATEGORIES.SHUTTER,
        type: DEVICE_FEATURE_TYPES.SHUTTER.STATE,
        min: COVER_STATE.CLOSE,
        max: COVER_STATE.OPEN,
        read_only: false,
        has_feedback: true,
        keep_history: true,
      },
      {
        name: 'Opening',
        external_id: ids.feature(FEATURES.POSITION),
        category: DEVICE_FEATURE_CATEGORIES.SHUTTER,
        type: DEVICE_FEATURE_TYPES.SHUTTER.POSITION,
        unit: DEVICE_FEATURE_UNITS.PERCENT,
        min: 0,
        max: 100,
        // BFT controllers take open/close/stop only, never a target position.
        read_only: true,
        has_feedback: true,
        keep_history: true,
      },
    ],
  };
}

/** The BFT command behind a value sent to the `state` feature. */
export function commandFromCoverState(value) {
  const command = COMMAND_BY_COVER_STATE.get(Number(value));
  if (!command) {
    throw new Error(`Unsupported gate state value ${value} (1 open, 0 stop, -1 close)`);
  }
  return command;
}

/** The states to publish for a parsed diagnosis. */
export function statesFromStatus(gladys, uuid, status) {
  const ids = gateIds(gladys, uuid);
  const states = [
    { device_feature_external_id: ids.feature(FEATURES.POSITION), state: status.position },
  ];
  const coverState = COVER_STATE_BY_GATE_STATE[status.state];
  if (coverState !== undefined) {
    states.push({ device_feature_external_id: ids.feature(FEATURES.STATE), state: coverState });
  }
  return states;
}
