// -----------------------------------------------------------------------------
// Integration configuration.
//
// The user fills it in Gladys, from the `config_schema` of
// `gladys-assistant-integration.json`. The SDK fetches it (`gladys.getConfig()`)
// and notifies every change (`gladys.onConfigUpdated()`). This module only
// provides the defaults and normalizes the received object, so the rest of the
// code never deals with `undefined` or with numbers typed as strings.
// -----------------------------------------------------------------------------

// Shortest refresh interval the user may choose: the BFT cloud asks the gate
// controller for a diagnosis on every read, so polling faster than this only
// loads the gate's connection for nothing.
export const MIN_POLL_FREQUENCY = 10;
export const MAX_POLL_FREQUENCY = 3600;

// Defaults: they MUST match the `default` values of the manifest
// `config_schema` (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  // Credentials of the BFT U-Link / U-Control account (the mobile app's).
  email: '',
  password: '',
  // Seconds between two reads of a gate at rest. A moving gate is read at
  // every Gladys poll (10 s) until it settles, whatever this value.
  poll_frequency: 30,
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const pollFrequency = Number(raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency);
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    email: typeof raw.email === 'string' ? raw.email.trim() : DEFAULT_CONFIG.email,
    password: typeof raw.password === 'string' ? raw.password : DEFAULT_CONFIG.password,
    poll_frequency: Number.isFinite(pollFrequency)
      ? Math.min(MAX_POLL_FREQUENCY, Math.max(MIN_POLL_FREQUENCY, pollFrequency))
      : DEFAULT_CONFIG.poll_frequency,
  };
}

/** True when the account credentials are filled in. */
export function hasCredentials(config) {
  return Boolean(config.email && config.password);
}
