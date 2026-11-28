# Council Room

A multilingual, modular, local-first agent orchestration desktop project. This repository is an independent project and is not affiliated with the OpenCode maintainers.

## Current status

The desktop UI is still a prototype. Runtime foundation modules are implemented on the `agent-runtime-foundation` branch. Do not treat demo UI statuses as live provider or connector health.

## Runtime foundation

- Agent run lifecycle with planning, execution, review, cancellation and event traces.
- Optional append-only JSONL event storage with basic secret-field redaction.
- Bounded task pool with configurable concurrency (1–64).
- Provider registry with OpenAI-compatible and native Gemini REST adapters.
- Gemini BYOK chat with Electron safeStorage encryption and a parallel three-agent council run.
- Provider model discovery and chat completion using API keys from environment variables.
- Desktop provider health-check IPC with a host allowlist and fixed secret-name mapping.
- Skill manifest registry. Skills provide instructions and capability declarations; they do not execute code.
- Connector host with encrypted credentials, fixed service origins, read scopes and one-time human approvals for external writes.
- Instagram profile/media reads and approval-gated image publishing; Notion page search; GitHub repository listing; generic HTTPS MCP tool discovery and approval-gated calls.
- Confined workspace filesystem connector for directory listing, text reads and approved writes.
- English and Persian locale bundles with RTL metadata.

## Provider setup

Register an OpenAI-compatible provider in the runtime with:
- `id`: stable provider identifier.
- `baseUrl`: API base URL ending in `/v1`.
- `model`: configured model identifier.
- `apiKeyEnv`: environment variable name that contains the API key.

OpenAI-compatible providers read secrets from the environment. Gemini stores its key in the encrypted desktop vault. It does not store the secret in provider metadata or return it in normal errors. The desktop test button supports the current allowlist: OpenAI, OpenRouter, Groq, Z.ai and local OmniRoute. Other custom hosts are rejected by the desktop IPC boundary.

PowerShell example (set only the key you use, then launch from the same window):
```powershell
$env:OPENROUTER_API_KEY = "your-key"
$env:OMNIROUTE_API_KEY = "your-key"
npm run desktop
```

OpenAI-compatible gateways such as OmniRoute and OpenRouter can use this adapter. Gemini REST is available. Native Anthropic adapter is not included yet.

## Security and connector status

The connector host currently includes Instagram, Notion, GitHub and generic HTTPS MCP adapters. Instagram image publishing is approval-gated. Notion and GitHub are read-only. Gmail, Telegram, Discord, Slack, Calendar, Shopify, stdio MCP transport and OAuth-based MCP authorization are not included yet. A trusted desktop host owns the approval queue. Do not expose approval controls to model-generated input.

The workspace filesystem connector confines paths to its configured root and rejects symlink components. It is not a substitute for OS-level isolation. Connector secrets are encrypted through Electron safeStorage. Pending approvals are in memory and expire after five minutes. OAuth sign-in, token refresh, persistent approvals, Windows Credential Manager integration and a hardened sandbox are not included yet.

## Tests

Run all runtime tests:
```sh
node --test runtime/tests/*.test.cjs
```

GitHub Actions runs the runtime test suite on Ubuntu and Windows with Node.js 22.

## Remaining work

- The desktop UI includes Gemini chat, a parallel three-agent council action and a connector center. The original roster and discussion timeline still contain demo content.
- Add the native Anthropic adapter and real user-configured provider smoke tests.
- Add durable run-state snapshots and restart recovery. Append-only event storage is available.
- Expand connectors and add OAuth, token refresh and per-tool MCP permission policies. Workspace filesystem access is implemented with path confinement, but it is not an OS sandbox.
- Add OAuth lifecycle, token refresh and Windows Credential Manager support.
- Add sandboxed tool execution and audit logs.
- Replace mock UI states and actions with real runtime events and approvals.
- Add packaged Windows desktop smoke tests and load/failure-recovery tests.

See `docs/agent-runtime` for architecture, connector roadmap and localization requirements.


Connector setup, supported operations and the security model are documented in `docs/agent-runtime/CONNECTOR-SDK.md`. The multi-agent workspace product direction is documented in `docs/agent-runtime/MUSE-INSPIRED-UX.md`.
