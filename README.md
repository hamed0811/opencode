# Council Room

Council Room is a free, local-first desktop workspace for multi-agent work. It is an independent implementation inspired by public agent-workspace patterns. It is not affiliated with Meta, Muse, Grok or OpenCode.

## Current implementation

- The default chat provider is the installed OpenCode CLI. Tom uses the user's saved OpenCode login and model configuration. Tom does not call the public OpenCode free-inference endpoint directly.
- OmniRoute, Gemini, Ollama, discovered local OpenAI-compatible servers and supported agent CLIs are optional providers.
- The five-stage council uses architect, builder, critic, builder revision and coordinator stages. Users can add specialist agents.
- Each agent receives shared project context, earlier reports and automatically selected workflow skills.
- Agent-to-agent handoffs appear in a live event timeline. Runs, checkpoints, reports, provider/model IDs, selected skills and project memory are stored locally.
- A paused run resumes at the first unfinished stage. The user can change the provider or model before resuming.
- Project memory is independent of the model. A replacement model receives the same project memory and saved stage reports.
- Project text is filtered for common API-key and token patterns before it is written to run files, event logs or memory.
- Sensitive connector operations enter the approval queue. Chat shows them as pending until the user approves them.

## Chat and agent workbench

- Every agent has separate chat sessions. Recent sessions are stored locally. The app keeps up to 20 sessions and 40 messages per session.
- The chat has four modes: Agent, Ask, Plan and Debug. Only the primary agent in Agent mode can use Tom's approved tools. Ask, Plan and Debug do not run tools or missions.
- Press Ctrl+K to open the command palette. It searches workspace sections and recent chat sessions. It can also start a new chat or mission, scan local AI tools, and open model or connection settings.
- Mission templates help start research, product design, software work and security reviews. A template fills the mission prompt. It does not start a mission.
- Seven built-in workflow skills are available. Tom selects up to two skills from the request text. Skills guide the workflow. They do not grant tools or approval rights.
- The Tools page shows the available skill catalog and local AI discovery results.

The chat history is stored in the current Windows user profile. Cloud chat sync is not included.

## Additional desktop tools

- Local Ollama discovery and chat use the native Ollama API at http://127.0.0.1:11434. Ollama URLs are restricted to loopback addresses. Select Ollama as the council provider and choose one of the discovered local models to run the five-stage workflow without OmniRoute.
- Export actions create XLSX, DOCX and PDF files from the actual reports of the selected council run. Excel output includes a summary sheet and an agent-report sheet. Word and PDF output include the task and stage reports. PDF reports use bidi-shaper for Arabic/Persian glyph shaping and Unicode bidirectional ordering. On Windows, Tahoma/Arial system fonts are detected automatically. If no supported font is found, set COUNCIL_PDF_FONT to a TTF font that supports Arabic presentation forms. Visual output still requires Windows PDF review with mixed Persian/Latin fixtures.
- The user can configure a self-hosted Browser Worker URL. The connection checks Worker health and capabilities and stores its token in the encrypted vault. This does not yet execute browser actions or provide an OS-level sandbox. Do not treat it as an isolated browser service.

## Connect a model provider

### OmniRoute

1. Start OmniRoute on the same computer.
2. Open the OmniRoute dashboard at http://127.0.0.1:20128.
3. Create or copy an Endpoint API key.
4. Start Council Room.
5. Paste the key into the OmniRoute setup field.
6. Select a model returned by the gateway.
7. Select OmniRoute as the council provider.
8. Enter a task and start the council.

### Ollama

1. Install and start Ollama on the same computer.
2. Make sure a model is already available in Ollama.
3. Open the additional tools section in Council Room.
4. Confirm the local URL is http://127.0.0.1:11434 and click Connect Ollama.
5. Choose a discovered model in the Ollama model list.
6. Select Ollama as the council provider.
7. Enter a task and start the council.

The local provider does not need an API key. Model speed and quality depend on the local hardware and installed model.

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
- The provider and model ID used for each completed stage.

A paused run resumes from the first unfinished stage. The user can select another model before resuming. Completed stages are not repeated. The new model receives the prior reports and project memory.

The desktop app supports multiple named local projects. Each project has separate runs, event history and persistent memory. Project switching and project creation are available in the workspace UI. Cloud synchronization and project deletion are not included.

## Connector system

The Cloudflare connector accepts a scoped API Token (recommended) or the legacy Global API Key with the account email. Credentials are encrypted in the Electron safeStorage vault. The Cloudflare credential is used only by the desktop main process for API requests; it is not inserted into agent prompts or project memory. Read operations include accounts, zones, DNS records, Workers scripts and Pages projects. DNS record creation, updates and deletion require human approval before the API request is sent. Workers and Pages deployment actions are not included yet.

For an API Token, grant only the permissions needed for the planned operations. Typical read permissions are Zone Read, DNS Read, Workers Scripts Read and Pages Read. DNS changes need DNS Edit. Limit the token to the required zones or account. Cloudflare recommends API Tokens over Global API Keys because API Tokens can be scoped to specific resources and permissions.

The connector host currently supports:
- Instagram profile and media reads, plus approval-gated image publishing.
- Notion page search.
- GitHub repository listing.
- Cloudflare accounts, zones, DNS records, Workers scripts and Pages projects; DNS mutations require approval.
- Generic HTTPS MCP tool discovery and approval-gated tool calls.
- Confined workspace filesystem operations.

External writes and MCP tool calls require human approval. OAuth sign-in, token refresh, stdio MCP transport and connectors for Gmail, Calendar, Slack, Discord, Telegram and Shopify remain future work.

## Run the desktop app on Windows

Use Node.js 22 or later. Open PowerShell in the repository folder:

```powershell
npm install
npm run desktop
```

To build a Windows installer:

```powershell
npm run desktop:installer
```

The installer is written to `dist/`. CI builds are not code-signed. Windows may show an unknown-publisher or SmartScreen warning. Do not ignore a warning unless you trust the repository and have checked the downloaded file.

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

## MetaTrader 5 market room (read-only)

The market room can receive real quotes and OHLC candles from a Windows MetaTrader 5 desktop terminal through a local Python bridge. The terminal must be installed, open and logged in. Use a demo account for validation.

1. On the Windows PC, open the repository folder and run PowerShell as the normal desktop user.
2. Run `tools/mt5-bridge/start-bridge.ps1`. The script installs the official Python `MetaTrader5` package, creates a temporary bridge token and starts a loopback-only service.
3. Copy the printed token into the MetaTrader 5 connection panel in Council Room.
4. Select the broker's exact symbol (for example XAUUSD or a broker-specific suffix) and timeframe. Press **دریافت داده زنده**.

The bridge binds to 127.0.0.1 and requires the token on every request. It exposes only health, symbol discovery and historical/current OHLC plus quote reads. It has no order, position-management or account-trading endpoint. The token exists only in the desktop app's memory and must be entered again after restart. Never expose port 8765 to the public internet. The terminal login is managed inside MetaTrader 5, not in Council Room.

The market room calculates EMA20, EMA50, RSI14, MACD and a last-bar range proxy from returned MT5 candles. The displayed agent roles are deterministic analysis modules, not autonomous LLM agents. News analysis, multi-agent LLM debate, backtesting and trade execution are not included. No live order execution is implemented.

## OpenCode CLI and automatic local AI discovery

Tom uses the installed OpenCode CLI for its default model provider. It sends requests with `opencode run` and reads the model list and saved provider names from the user's OpenCode setup. It does not send requests directly to the public OpenCode free-inference HTTP endpoint. To connect an OpenCode provider, sign in from the OpenCode terminal with `opencode auth login`, then run `opencode models` to verify the available models.

Tom runs this CLI in a dedicated folder under the Electron user-data directory. The folder contains a Tom-managed OpenCode agent named `tom-bridge`. That agent denies all built-in OpenCode tool permissions. Tom routes its own approved tools through the separate desktop runtime. This prevents the OpenCode CLI from bypassing Tom's approval controls.

The **Tools → Local tools** page scans loopback model services and installed agent CLIs. It checks Ollama, LM Studio, vLLM, llama.cpp/LocalAI, Jan, GPT4All, KoboldCpp, LiteLLM and Text Generation WebUI at their usual local ports. It also checks for OpenCode, Claude Code, Codex CLI, Gemini CLI and Cursor Agent in the Windows PATH. OpenCode, Claude, Codex, Gemini and Cursor have chat adapters. Other detected command-line tools are shown as detected-only until a safe adapter is available.

Saved Gemini and OmniRoute credentials are detected by status only. Credentials are not shown in the scan results. Local OpenAI-compatible connections are limited to loopback addresses. The scanner does not connect to arbitrary LAN or public servers.

Free model availability, account limits, provider authentication, regional access and rate limits still depend on the upstream provider. The CLI route avoids Tom's previous direct free-inference HTTP integration. It cannot remove a real rate limit applied to the user's OpenCode account or provider. OmniRoute, Gemini and Ollama remain optional alternatives. The app does not bundle model weights or provider credentials.

## Mobile companion and agent characters

The `mobile/` folder contains the Flutter companion for Android and iOS. The Windows desktop can start a local companion API from **Companion → Activate mobile connection**. Pair the phone with the six-digit one-time code. The mobile app can list projects and runs, submit Council tasks, and poll the desktop event history. It stores the device token with Flutter Secure Storage.

The desktop and mobile clients share eight character IDs: robot, human, cat, fox, owl, alien, orb and dragon. Each agent has its own saved character. Character appearance does not change model behavior.

**Mobile companion status: local-network beta.** The current transport uses HTTP without TLS. Use a trusted private Wi-Fi network only. Do not expose the port to the Internet or use it on public Wi-Fi. The Windows host process must keep running. Closing its window keeps it in the Windows tray while mobile pairing is active; do not choose Exit. WebSocket push, notifications, file transfer, remote access and mobile approvals are not implemented.

To create Android/iOS platform folders and build an Android APK, run `mobile/setup-platforms.ps1` from PowerShell after installing Flutter. iOS builds require macOS and Xcode. See `mobile/README.md`.
