# Multi-agent workspace product direction

This document records product patterns to implement. It does not copy proprietary source code, private prompts, models or visual assets from other products.

## Patterns observed in public product descriptions

### Muse-style personal workbench
- One primary assistant that keeps a durable task context.
- A clean work surface for plans, files, browser work and finished deliverables.
- Connected apps with separate read and write permissions.
- An audit trail that shows what the agent did and what it wants to do next.
- A separate approval boundary for outbound actions.
- Background tasks that can continue and return when human input is required.

### Grok Bot-style agent team
- Named agents with stable roles and instructions.
- A group conversation in which agents can hand work to one another.
- Parallel work for independent subtasks.
- Reusable skills and routines for repeated processes.
- One visible primary agent that coordinates specialist agents.

## Council Room design decisions

- Keep a primary coordinator and named specialist agents.
- Show a task board with queued, running, waiting-for-approval, completed and failed states.
- Show agent ownership, handoffs, tool calls and results in one timeline.
- Use parallel execution only for independent tasks. Keep the final reviewer separate.
- Keep provider choice independent from agent role. A role can use Gemini, OpenAI-compatible providers or a local CLI.
- Keep connector credentials in the desktop host. Never include them in prompts.
- Require approval for sends, publishing, writes, deletes and purchases.
- Keep a searchable audit trail with redaction.
- Make skills reusable, versioned instruction and tool bundles.
- Support scheduled and event-triggered work only after durable run recovery and permission checks exist.

## Current implementation evidence

- A multi-agent orchestrator runs three specialist roles in parallel and synthesizes their reports.
- Gemini can be used as the model for this council flow.
- Connector host supports scoped operations and one-time human approvals, including a generic HTTPS MCP connector.
- Instagram, Notion and GitHub read connectors are available; Instagram image publishing is approval-gated.
- Connector secrets use Electron safeStorage.
- The original agent roster and discussion timeline still contain demo content.

## Remaining product gates

- Persist run state and approval queue. Recover interrupted work after restart.
- Add a proper task board and real-time event timeline.
- Add OAuth authorization and token refresh for services that support it.
- Add more connectors: Gmail, Google Calendar, Slack, Discord, Telegram, Linear, Drive and Shopify.
- Add stdio MCP transport and per-tool read/write permission policies. Current MCP tool calls all require human approval.
- Add a browser worker and OS-level isolation before browser or shell automation.
- Add durable memory with explicit scope, retention and deletion controls.
- Add schedules and webhooks with retry, idempotency and audit records.
- Add multi-agent budgets, per-agent model settings, cancellation and rate-limit controls.
- Add tests for prompt injection, SSRF, credential leakage, approval replay and concurrent connector calls.

## Release principle

Do not claim parity with Muse or Grok Bot. Council Room is a local desktop project with a growing runtime. A secure cloud computer, browser automation, OAuth lifecycle, background scheduling and full connector coverage are separate engineering milestones.
