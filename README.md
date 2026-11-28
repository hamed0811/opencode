# Council Room

Council Room is a free, local-first desktop workspace for multi-agent work. It is an independent implementation inspired by public agent-workspace patterns. It is not affiliated with Meta, Muse, Grok or OpenCode.

## Current implementation

- OmniRoute is the primary model gateway. Default API root: http://127.0.0.1:20128/v1.
- The user enters one OmniRoute Endpoint key in the desktop app. The key is encrypted with Electron safeStorage.
- The app discovers models from OmniRoute and lets the user change the active model.
- A task moves through five visible stages: architect, builder, critic, builder revision and coordinator synthesis.
- Each agent receives the shared project context and the reports from earlier agents.
- Agent-to-agent handoffs appear in a live event timeline.
- Runs, stage checkpoints, reports, selected model IDs, event history and project memory are stored locally.
- If the app closes or a model fails, the run is marked paused. The user can resume it with a different model.
- The project memory is independent of the model. A replacement model receives the same project memory and saved stage reports.
- Project text is filtered for common API-key and token patterns before it is written to run files, event logs or memory.
- Existing Gemini BYOK support remains available as a secondary integration, but OmniRoute is the primary workspace provider.

## Additional desktop tools (foundation)

- Local Ollama endpoint discovery is available at http://127.0.0.1:11434. Council Room restricts this connector to loopback addresses. Model discovery and chat are implemented through Ollama's native API. Ollama selection is not yet wired into the five-stage council runtime.
- Document export primitives for XLSX, DOCX and PDF are added. UI sample export actions are included. Agent-driven artifact creation and richer templates remain to be integrated.
- The user can configure a self-hosted Browser Worker URL. The connection checks the Worker health and capabilities and stores its token in the encrypted vault. This is only a connection foundation: remote browser actions, isolation guarantees and the approval workflow are not implemented yet.
- Image generation, motion graphics, video/GIF output and additional connectors are still planned.

## Connect OmniRoute

1. Start OmniRoute on the same computer.
2. Open the OmniRoute dashboard at http://127.0.0.1:20128.
3. Create or copy an Endpoint API key.
4. Start Council Room.
5. Paste the key into the OmniRoute setup field.
6. Select a model returned by the gateway.
7. Enter a task and start the council.

Default API root: http://127.0.0.1:20128/v1

The key is stored in the encrypted desktop vault. It is not saved in localStorage, project memory, prompts or event logs. Council Room does not create an OmniRoute account or provide upstream model credits.

## Free use

The Council Room application is released under the MIT License. Users can run it locally and connect their own OmniRoute instance.

Model access is separate from the application license. Free model availability, rate limits, geographic access and provider quotas depend on the upstream services configured in OmniRoute. The app does not promise unlimited free inference.

## Shared project memory and model switching

Each project has:
- A persistent memory file.
- A run record with task, stage index and agent reports.
- An append-only event timeline.
- The model ID used for each completed stage.

A paused run resumes from the first unfinished stage. The user can select another model before resuming. Completed stages are not repeated. The new model receives the prior reports and project memory.

The current release uses one default local project workspace. Multi-project management and cloud synchronization are not included yet.

## Connector system

The connector host currently supports:
- Instagram profile and media reads, plus approval-gated image publishing.
- Notion page search.
- GitHub repository listing.
- Generic HTTPS MCP tool discovery and approval-gated tool calls.
- Confined workspace filesystem operations.

External writes and MCP tool calls require human approval. OAuth sign-in, token refresh, stdio MCP transport and connectors for Gmail, Calendar, Slack, Discord, Telegram and Shopify remain future work.

## Run tests

Use Node.js 22 or later:

```powershell
npm test
npm run check
```

GitHub Actions runs syntax checks and the runtime test suite on Windows and Ubuntu.

## Security limits

- Electron safeStorage protects saved provider and connector credentials.
- The local workspace is not an OS sandbox.
- MCP DNS rebinding protection and network isolation are not complete.
- Approval requests are currently in memory. Connector approvals do not survive restart.
- Browser and shell automation are not enabled.
- Live third-party account tests are not part of CI.
- Review permissions before connecting a service.

See `docs/agent-runtime/CONNECTOR-SDK.md` and `docs/agent-runtime/MUSE-INSPIRED-UX.md` for connector design and product direction.
