// -----------------------------------------------------------------------------
// Device registry.
//
// BFT U-Link has a single device type, the gate (src/devices/gate.js): one per
// automation of the account, discovered from the cloud. This module gathers
// what the rest of the code and the tests need to know about the devices.
// -----------------------------------------------------------------------------

import { SCENE_TRIGGERS, buildGateDevice } from './gate.js';

// Every scene trigger key the devices fire: each one must be declared in the
// manifest `scene_triggers` field, or the core answers 404 (see the tests).
export const SCENE_TRIGGER_KEYS = Object.values(SCENE_TRIGGERS);

/**
 * Build the discovery payload for Gladys from the gates of the account.
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {Array<{ uuid: string, name: string, model: string | null }>} gates
 */
export function buildDiscoveredDevices(gladys, gates) {
  return gates.map((gate) => buildGateDevice(gladys, gate));
}
