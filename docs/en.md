# BFT U-Link

Control your BFT gates and automations fitted with U-Link (B-EBA U-Link board, BFT U-Control app) from Gladys: open, close, stop, state and opening percentage, on your dashboards and in your scenes.

## Before you start

- The gate must already work in the **BFT mobile app** (U-Control / U-Link): installed there and answering the commands.
- Write down the **email** and the **password** of that BFT account.
- The integration goes through the **BFT cloud**: BFT offers no local access to its automations. Gladys and the gate both need Internet access.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Look for **BFT U-Link** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

In the **Configuration** tab of the integration:

| Field            | Purpose                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------- |
| Email            | The email of your BFT account.                                                          |
| Password         | The password of that account (kept in Gladys, never displayed nor written in the logs). |
| Refresh interval | How often a gate at rest is read, in seconds (30 by default, 10 at least).              |

Save, then click **Test the connection**: the button shows how many gates the account holds. On an error, the connection status gives the cause (password refused, BFT cloud unreachable).

## Adding the gates

Open the **Discover** tab: every automation of the BFT account shows up. Click **Add**. Each gate becomes a "shutter" device with:

- **Gate**: the open, stop and close buttons, and the known state (open, closed, stopped);
- **Opening**: the opening percentage read on the engine (0% closed, 100% open). For a swing gate, it is the most open leaf.

A gate at rest is read at the chosen interval; after a command or while it moves, it is read every 10 seconds to follow the travel to the end. When the gate loses its connection to the BFT cloud (power or Internet cut), its badge turns "unreachable".

## Scenes and dashboards

**Scene triggers**

- **Gate state changed**: the gate opened, closed, started moving or stopped half-way. Filters: the gate, the new state. Variables: `state` (new state: `open`, `closed`, `moving`, `stopped`), `previous_state` and `position` (opening in %).
- **Gate connection changed**: the gate lost its connection to the BFT cloud, or got it back. Filters: the gate, `offline` or `online`. Variable: `connection`.

**Scene actions**

- **Control a BFT gate**: open, close or stop a gate. Outputs: `command` (the command sent) and `sent` (accepted by the cloud).
- **Read a BFT gate**: reads the gate state now. Outputs: `state`, `position` and `online`, for a condition of the scene (for instance "if the gate is still open at 11 pm, close it and send me a message").

The standard Gladys shutter commands (open, close, stop) work in the scenes too.

**"BFT gate" dashboard widget**

It shows the gate name, its live opening, its state, its cloud connection and the **Open** (with a confirmation), **Close** and **Stop** buttons. Choose a gate in the widget settings; left empty with several gates, it shows one status row per gate.

## Limits

- No target position: BFT automations only take open, close and stop.
- Everything goes through the BFT cloud: when it is down, the commands fail until it comes back (the connection status says so in the Configuration tab).

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-bft-u-link/issues).
