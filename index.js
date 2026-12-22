// -----------------------------------------------------------------------------
// Entry point of the BFT U-Link integration for Gladys.
//
// SDK wiring only: the BFT cloud logic lives in src/bft.js (client) and
// src/service.js (gate states, scene events, connection status). This file:
//   1. instantiates the SDK (connection, auth, reconnection: handled by it);
//   2. registers the handlers BEFORE connect() (see registerHandlers);
//   3. connects.
//
// The Gladys supervisor gives the container GLADYS_HOST_API_URL,
// GLADYS_INTEGRATION_TOKEN and GLADYS_INTEGRATION_SELECTOR: the SDK reads them.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { pathToFileURL } from 'node:url';
import { normalizeConfig } from './src/config.js';
import { commandFromCoverState, FEATURES } from './src/devices/gate.js';
import { GateService, GateServiceError } from './src/service.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

/**
 * Register every handler of the integration on a Gladys client (the real one,
 * or the SDK's fake Gladys in the tests).
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {object} [options] passed to GateService (client factory, clock)
 * @returns {GateService}
 */
export function registerHandlers(gladys, options = {}) {
  const service = new GateService(gladys, {
    ...options,
    // Device-bound tiles follow the states by themselves; the computed rows
    // (state, connection) of the widget need a nudge.
    onChange: () => refreshWidgets(gladys),
  });
  service.configure(normalizeConfig(gladys.config ?? {}));

  // --- Discovery: Gladys asks for the list of devices ------------------------
  gladys.onScanRequest(async () => {
    logger.info('onScanRequest -> listing the gates of the BFT account');
    await service.discover();
  });

  // --- Command: the user opens, closes or stops a gate -----------------------
  gladys.onSetValue(async (device, feature, value) => {
    const uuid = service.uuidOf(device.external_id);
    if (feature.external_id !== `${device.external_id}:${FEATURES.STATE}`) {
      // Throw: the SDK acks the command as failed.
      throw new Error(`${feature.external_id} cannot be set (open, close and stop only)`);
    }
    await service.command(uuid, commandFromCoverState(value));
  });

  // --- Polling: Gladys asks to refresh a gate (every 10 s) -------------------
  gladys.onPoll(async (device) => {
    if (!(await service.poll(device))) {
      logger.debug(`onPoll skipped (not due) for ${device.external_id}`);
    }
  });

  // --- Manifest action: "Test the connection" button -------------------------
  gladys.onAction('test_connection', async () => {
    let gates;
    try {
      gates = await service.discover();
    } catch (err) {
      if (err instanceof GateServiceError) {
        return err.messages;
      }
      throw err;
    }
    const names = gates.map((gate) => gate.name).join(', ');
    return {
      en: `Connected: ${gates.length} gate(s) found${names ? ` (${names})` : ''}.`,
      fr: `Connecté : ${gates.length} portail(s) trouvé(s)${names ? ` (${names})` : ''}.`,
      de: `Verbunden: ${gates.length} Tor(e) gefunden${names ? ` (${names})` : ''}.`,
      es: `Conectado: ${gates.length} cancela(s) encontrada(s)${names ? ` (${names})` : ''}.`,
    };
  });

  // --- Scene actions ---------------------------------------------------------
  // The scene TRIGGERS need no handler: the service fires them on a change.
  for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(actionKey, (fields) => handler(service, { fields }));
  }

  // --- Dashboard widgets -----------------------------------------------------
  for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(widgetKey, (request) => widget.get(service, request));
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(service, { actionKey, params, settings }),
    );
  }

  // --- Configuration updated by the user -------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('onConfigUpdated -> new configuration received');
    // getConfig returns the secrets too (the password): read it back rather
    // than rely on the event payload carrying them.
    const fresh = await gladys.getConfig().catch(() => ({}));
    service.configure(normalizeConfig({ ...newConfig, ...fresh }));
    await service.start();
    refreshWidgets(gladys);
  });

  // --- (Re)connection to Gladys ----------------------------------------------
  // Nobody awaits this listener: an error escaping it would stop the container.
  // When Gladys refuses the read, the SDK still holds the configuration it read
  // just before emitting 'connected'.
  const onConnected = async () => {
    service.configure(normalizeConfig(await gladys.getConfig().catch(() => gladys.config)));
    // Lists and publishes the gates, reports the account status; never throws.
    await service.start();
    refreshWidgets(gladys);
  };
  gladys.on('connected', () =>
    onConnected().catch((err) => logger.error(`Start failed: ${err.message}`)),
  );

  return service;
}

// --- Startup (skipped when the tests import this file) -----------------------
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const gladys = new GladysIntegration();
  registerHandlers(gladys);
  // The SDK disconnects cleanly and exits 0 when the supervisor stops the
  // container (SIGTERM/SIGINT).
  gladys.handleShutdown((signal) => logger.info(`Received ${signal} -> graceful shutdown`));
  logger.info('Starting the BFT U-Link integration...');
  gladys.connect().catch((err) => {
    logger.error('Initial connection failed', err);
    process.exit(1);
  });
}
