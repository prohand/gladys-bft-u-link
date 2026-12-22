# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

### Fixed

- An error of Gladys right after the connection (restart, too many requests) no
  longer stops the integration.

## [1.1.0] - 2026-12-08

### Added

- First version of the BFT U-Link integration, created from the Gladys JavaScript template.
- BFT account connection through the U-Link / U-Control cloud (email and password), with a "Test the connection" button and the connection status shown in the Configuration screen.
- Every gate of the account discovered as a shutter device: open, close and stop, known state and opening percentage, read every 10 seconds while moving or after a command and at a configurable interval at rest.
- Cloud badge per gate, turning "unreachable" when the gate loses its BFT cloud connection.
- Scene triggers "Gate state changed" and "Gate connection changed", scene actions "Control a BFT gate" and "Read a BFT gate".
- "BFT gate" dashboard widget: live opening, state, connection, and open (with confirmation), close and stop buttons.
- English, French, German and Spanish texts and documentation, and a cover image drawn for the integration.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The demonstration devices, the Open-Meteo example and the example scene entries and widget of the template.

[Unreleased]: https://github.com/prohand/gladys-bft-u-link/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-bft-u-link/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-bft-u-link/releases/tag/v1.1.0
