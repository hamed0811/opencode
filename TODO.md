# TODO — Council Room

## Completed
- [x] Persian RTL desktop command-center prototype.
- [x] Agent run lifecycle and event trace foundation.
- [x] OpenAI-compatible and native Gemini REST provider adapters.
- [x] Gemini BYOK chat with encrypted desktop storage.
- [x] Five-stage agent handoff: architect → builder → critic → builder revision → coordinator synthesis.
- [x] Live IPC event stream for agent starts, messages, handoffs, completion and pauses.
- [x] Persistent project memory and per-run checkpoints.
- [x] Resume paused or interrupted runs with a different model.
- [x] OmniRoute-first gateway with encrypted Endpoint key and live model discovery.
- [x] MIT license for free software use.
- [x] Provider model discovery and chat contract tests with a local fake HTTP server.
- [x] Environment-only provider API key handling.
- [x] Skill manifest registry and validation tests.
- [x] Bounded task pool with concurrency limit and failure tests.
- [x] Optional append-only JSONL event persistence with secret-field redaction.
- [x] Connector host with encrypted credentials and short-lived, single-use human approvals.
- [x] Instagram profile/media read and approval-gated image publishing.
- [x] Notion page search connector.
- [x] GitHub repository read connector.
- [x] Connector center UI with connection, health and action controls.
- [x] Confined workspace filesystem connector for directory listing, text reads and approved writes.
- [x] Desktop provider health-check IPC with a host allowlist and fixed secret-name mapping.
- [x] English and Persian locale bundles.
- [x] Runtime test suite passes on Ubuntu and Windows with Node.js 22.

## Remaining — required before production
- [x] Replace the mock roster and discussion timeline with live runtime state.
- [ ] Add multiple named projects and project switching.
- [ ] Replace mock agent statuses, approvals and buttons with real runtime state.
- [ ] Add native Anthropic adapter; verify real provider credentials supplied by the owner.
- [x] Add run-state snapshots, event history and restart recovery. Resume from the last completed stage.
- [ ] Expand GitHub operations after review; add OAuth and token refresh for supported services.
- [ ] Add OAuth lifecycle, token refresh and Windows Credential Manager integration.
- [ ] Add Gmail, Calendar, Slack, Discord, Telegram, Shopify and a general MCP client.
- [ ] Persist approval requests and audit records. Current approval queue is in memory.
- [ ] Add browser worker and OS-level sandbox. Keep shell/browser execution disabled until sandbox tests pass.
- [ ] Add unified provider retry, rate-limit and cancellation policies.
- [ ] Add per-agent model selection, budget controls, run cancellation and load tests.
- [ ] Build and smoke-test the packaged Windows installer and portable app.
- [ ] Test live OmniRoute connection on a real Windows installation.
- [ ] Add multi-project memory isolation and export/import.
- [ ] Review accessibility, localization coverage and security before release.

## Release gate
Do not call the application production-ready until every required item above has implementation evidence and passing tests. Do not merge to `main` without explicit owner approval.
