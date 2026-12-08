# BFT U-Link

Control your BFT gates fitted with U-Link from Gladys: open, close, stop, state and opening percentage, scene triggers and actions, and a dashboard widget. Goes through the BFT U-Link / U-Control cloud (BFT offers no local API), with the credentials of the BFT app.

_Pilotez vos portails BFT équipés de U-Link depuis Gladys, via le cloud BFT._

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Unofficial integration, not affiliated with BFT. The cloud API is the one the BFT app uses, as reverse-engineered by the community Home Assistant integrations.

## Install

From Gladys: **Integrations** → external integrations store → **BFT U-Link** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-bft-u-link · Open in a codespace: https://codespaces.new/prohand/gladys-bft-u-link

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-bft-u-link:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
