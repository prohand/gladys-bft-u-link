# Security policy

## Supported versions

Only the latest release of the BFT U-Link integration receives security fixes. Update
the integration from Gladys before reporting a problem.

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub: open the [Security tab](https://github.com/prohand/gladys-bft-u-link/security)
of this repository, then **Report a vulnerability**.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is published
once users can update.

## What the integration handles

The integration stores the email and the password of your BFT account in the
Gladys configuration (the password as a `secret` field, never sent back to the
browser). It only sends them to the BFT cloud (`ucontrol-api.bft-automation.com`),
over HTTPS, and never writes them, nor the session token, in the logs. Anyone
who can use a gate in Gladys can open it: restrict the dashboards and scenes
accordingly.

## Scope

In scope: the code of this repository and the Docker image it publishes.

Out of scope: Gladys Assistant itself (report to
[GladysAssistant/Gladys](https://github.com/GladysAssistant/Gladys/security)) and
the third-party services and APIs this integration talks to.
