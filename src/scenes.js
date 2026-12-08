// -----------------------------------------------------------------------------
// Scene actions (SDK v0.14+, Gladys 5.1+).
//
// Each entry of SCENE_ACTIONS is keyed by a `scene_actions` key of the manifest
// and registered by index.js with `gladys.onSceneAction(key, ...)`. The handler
// receives the RESOLVED fields (scene variables substituted, defaults applied,
// validated by the core) and resolves the declared `outputs`; throwing fails
// this action only, the scene goes on.
//
// The scene TRIGGERS need no handler: the gate service fires them with
// `publishSceneEvent` when a gate changes state or connection (src/service.js).
// -----------------------------------------------------------------------------

import { COMMANDS } from './bft.js';

export const SCENE_ACTION_KEYS = Object.freeze({
  COMMAND: 'gate_command',
  REFRESH: 'refresh_gate',
});

const ALLOWED_COMMANDS = [COMMANDS.OPEN, COMMANDS.CLOSE, COMMANDS.STOP];

export const SCENE_ACTIONS = {
  /** Open, close or stop a gate. Outputs the command sent. */
  async [SCENE_ACTION_KEYS.COMMAND](service, { fields }) {
    const command = String(fields.command ?? '');
    if (!ALLOWED_COMMANDS.includes(command)) {
      throw new Error(`Unknown gate command "${command}" (open, close or stop)`);
    }
    await service.command(service.uuidOf(fields.device), command);
    return { command, sent: true };
  },

  /** Read the status of a gate now. Outputs its state, opening and connection. */
  async [SCENE_ACTION_KEYS.REFRESH](service, { fields }) {
    const uuid = service.uuidOf(fields.device);
    let snapshot;
    try {
      snapshot = await service.refresh(uuid);
    } catch (err) {
      // An offline gate is an answer, not a failure: let the scene branch on it.
      if (service.entry(uuid).online !== false) {
        throw err;
      }
      snapshot = service.snapshot(uuid);
    }
    return {
      state: snapshot.state ?? 'unknown',
      position: snapshot.position ?? 0,
      online: snapshot.online === true,
    };
  },
};
