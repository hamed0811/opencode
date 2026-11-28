# TODO — Council Room

## Completed
- [x] Persian RTL desktop command-center prototype.
- [x] Agent run lifecycle and event trace foundation.
- [x] OpenAI-compatible and native Gemini REST provider adapters.
- [x] Gemini BYOK chat with encrypted desktop storage.
- [x] Parallel three-agent council execution and synthesis.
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
- [ ] Replace the original mock roster and discussion timeline with live runtime state.
- [ ] Replace mock agent statuses, approvals and buttons with real runtime state.
- [ ] Add native Anthropic adapter; verify real provider credentials supplied by the owner.
- [ ] Add run-state snapshots and restart recovery. Event traces are persisted, but runs cannot yet resume after a restart.
- [ ] Expand GitHub operations after review; add OAuth and token refresh for supported services.
- [ ] Add OAuth lifecycle, token refresh and Windows Credential Manager integration.
- [ ] Add Gmail, Calendar, Slack, Discord, Telegram, Shopify and a general MCP client.
- [ ] Persist approval requests and audit records. Current approval queue is in memory.
- [ ] Add browser worker and OS-level sandbox. Keep shell/browser execution disabled until sandbox tests pass.
- [ ] Add provider and connector timeout, retry, rate-limit and cancellation policies.
- [ ] Add multi-agent budgets, cancellation, durable state recovery, load and failure-recovery tests.
- [ ] Build and smoke-test the packaged Windows installer and portable app.
- [ ] Review accessibility, localization coverage and security before release.

## Release gate
Do not call the application production-ready until every required item above has implementation evidence and passing tests. Do not merge to `main` without explicit owner approval.
