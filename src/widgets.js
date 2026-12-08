// -----------------------------------------------------------------------------
// Dashboard widgets (SDK v0.14+, Gladys 5.1+).
//
// `gate_status` shows the essentials of the BFT gates: for one gate, its
// opening (live tile), its state, its cloud connection and the open / close /
// stop buttons; for several gates without a chosen one, one status row each.
// The content is DECLARATIVE (the core renders it with its own theme); it is
// checked in the tests with the SDK's `validateWidgetContent`.
//
// Each entry of WIDGETS is keyed by the widget `key` of the manifest and
// exposes get(service, { settings, language }) and
// action(service, { actionKey, params }), registered by index.js.
// -----------------------------------------------------------------------------

import { WIDGET_BUTTON_STYLES, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { COMMANDS, GATE_STATES } from './bft.js';
import { FEATURES, gateIds } from './devices/gate.js';
import { GateServiceError } from './service.js';

export const GATE_STATUS_WIDGET = 'gate_status';

const STATE_LABELS = {
  [GATE_STATES.OPEN]: { en: 'Open', fr: 'Ouvert', de: 'Offen', es: 'Abierta' },
  [GATE_STATES.CLOSED]: { en: 'Closed', fr: 'Fermé', de: 'Geschlossen', es: 'Cerrada' },
  [GATE_STATES.MOVING]: {
    en: 'Moving',
    fr: 'En mouvement',
    de: 'In Bewegung',
    es: 'En movimiento',
  },
  [GATE_STATES.STOPPED]: {
    en: 'Stopped half-way',
    fr: 'Arrêté à mi-course',
    de: 'Halb geöffnet gestoppt',
    es: 'Detenida a medio camino',
  },
  unknown: { en: 'Unknown', fr: 'Inconnu', de: 'Unbekannt', es: 'Desconocido' },
  offline: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Sin conexión' },
};

const STATE_COLORS = {
  [GATE_STATES.OPEN]: WIDGET_COLORS.WARNING,
  [GATE_STATES.CLOSED]: WIDGET_COLORS.SUCCESS,
  [GATE_STATES.MOVING]: WIDGET_COLORS.INFO,
  [GATE_STATES.STOPPED]: WIDGET_COLORS.WARNING,
  unknown: WIDGET_COLORS.NEUTRAL,
  offline: WIDGET_COLORS.DANGER,
};

const TEXTS = {
  state: { en: 'State', fr: 'État', de: 'Zustand', es: 'Estado' },
  connection: { en: 'BFT cloud', fr: 'Cloud BFT', de: 'BFT-Cloud', es: 'Nube BFT' },
  connected: { en: 'Connected', fr: 'Connecté', de: 'Verbunden', es: 'Conectada' },
  opening: { en: 'Opening', fr: 'Ouverture', de: 'Öffnung', es: 'Apertura' },
  open: { en: 'Open', fr: 'Ouvrir', de: 'Öffnen', es: 'Abrir' },
  close: { en: 'Close', fr: 'Fermer', de: 'Schließen', es: 'Cerrar' },
  stop: { en: 'Stop', fr: 'Stop', de: 'Stopp', es: 'Parar' },
  empty: {
    en: 'No BFT gate yet: fill in your BFT account in the integration configuration.',
    fr: 'Aucun portail BFT pour l’instant : renseignez votre compte BFT dans la configuration de l’intégration.',
    de: 'Noch kein BFT-Tor: Geben Sie Ihr BFT-Konto in der Konfiguration der Integration ein.',
    es: 'Aún no hay ninguna cancela BFT: introduzca su cuenta BFT en la configuración de la integración.',
  },
  sent: {
    [COMMANDS.OPEN]: {
      en: 'Opening the gate',
      fr: 'Ouverture du portail',
      de: 'Tor wird geöffnet',
      es: 'Abriendo la cancela',
    },
    [COMMANDS.CLOSE]: {
      en: 'Closing the gate',
      fr: 'Fermeture du portail',
      de: 'Tor wird geschlossen',
      es: 'Cerrando la cancela',
    },
    [COMMANDS.STOP]: {
      en: 'Gate stopped',
      fr: 'Portail arrêté',
      de: 'Tor gestoppt',
      es: 'Cancela detenida',
    },
  },
};

const BUTTONS = [
  { command: COMMANDS.OPEN, icon: 'chevrons-up', style: WIDGET_BUTTON_STYLES.PRIMARY },
  { command: COMMANDS.CLOSE, icon: 'chevrons-down', style: WIDGET_BUTTON_STYLES.SECONDARY },
  { command: COMMANDS.STOP, icon: 'square', style: WIDGET_BUTTON_STYLES.DANGER },
];

// Pick the viewer's language among the texts (English otherwise).
const pick = (text, language) => text[language] ?? text.en;

function stateKey(gate) {
  if (gate.online === false) {
    return 'offline';
  }
  return gate.state ?? 'unknown';
}

function stateItem(label, gate, language) {
  const key = stateKey(gate);
  return { label, value: pick(STATE_LABELS[key], language), color: STATE_COLORS[key] };
}

function singleGateContent(service, gate, language) {
  const positionFeature = gateIds(service.gladys, gate.uuid).feature(FEATURES.POSITION);
  const created = (service.gladys.devices ?? []).some((d) => d.external_id === gate.external_id);
  // A live tile needs a feature that exists in Gladys: before the user adds
  // the gate, show the last opening read instead.
  const openingTile = created
    ? { type: 'value', label: TEXTS.opening, icon: 'maximize-2', device_feature: positionFeature }
    : {
        type: 'value',
        label: TEXTS.opening,
        icon: 'maximize-2',
        value: gate.position ?? '-',
        unit: gate.position === null ? undefined : '%',
      };
  if (openingTile.unit === undefined) {
    delete openingTile.unit;
  }
  return [
    { type: 'text', variant: 'heading', text: gate.name.slice(0, 40) },
    openingTile,
    {
      type: 'status',
      items: [
        stateItem(TEXTS.state, gate, language),
        {
          label: TEXTS.connection,
          value: pick(gate.online === false ? STATE_LABELS.offline : TEXTS.connected, language),
          color: gate.online === false ? WIDGET_COLORS.DANGER : WIDGET_COLORS.SUCCESS,
        },
      ],
    },
    ...BUTTONS.map(({ command, icon, style }) => ({
      type: 'button',
      label: TEXTS[command],
      icon,
      style,
      // Opening a gate from a dashboard asks first: a mis-tap opens the house.
      action: {
        key: command,
        params: { device: gate.external_id },
        ...(command === COMMANDS.OPEN ? { confirm: true } : {}),
      },
    })),
  ];
}

export const WIDGETS = {
  [GATE_STATUS_WIDGET]: {
    async get(service, { settings = {}, language = 'en' }) {
      const gates = service.listGates();
      const chosen = settings.device
        ? gates.find((gate) => gate.external_id === settings.device)
        : gates.length === 1
          ? gates[0]
          : null;
      if (chosen) {
        return { ttl_seconds: 30, components: singleGateContent(service, chosen, language) };
      }
      if (gates.length === 0) {
        return {
          ttl_seconds: 60,
          components: [{ type: 'text', variant: 'body', text: TEXTS.empty }],
        };
      }
      return {
        ttl_seconds: 30,
        components: [
          {
            type: 'status',
            items: gates
              .slice(0, 10)
              .map((gate) => stateItem(gate.name.slice(0, 40), gate, language)),
          },
        ],
      };
    },

    async action(service, { actionKey, params = {} }) {
      if (![COMMANDS.OPEN, COMMANDS.CLOSE, COMMANDS.STOP].includes(actionKey)) {
        throw new Error(`Unknown widget action "${actionKey}"`);
      }
      try {
        await service.command(service.uuidOf(params.device), actionKey);
      } catch (err) {
        if (err instanceof GateServiceError) {
          return err.messages;
        }
        throw err;
      }
      return TEXTS.sent[actionKey];
    },
  },
};

/** Ask the open dashboards to re-pull the widget (state or connection changed). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
