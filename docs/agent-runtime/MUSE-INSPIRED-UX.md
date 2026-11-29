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
- Give each agent a selectable visual character. Keep the character choice separate from the model and role.
- Let a paired phone submit work and follow the same persistent project and run history as the desktop.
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

- OmniRoute is the primary model gateway. Its key is encrypted with Electron safeStorage.
- The five-stage council flow passes reports between architect, builder, critic, builder revision and coordinator.
- Agent messages and handoffs are sent to the renderer as live events.
- Project memory, run checkpoints, per-stage model IDs and event history persist locally.
- Paused runs resume at the first unfinished stage. The user can select a different model.
- The visible agent board and timeline use persisted runtime events, not seeded sample messages.
- Desktop and mobile now share eight selectable character IDs. The desktop stores the profile locally; mobile profile changes are saved by the Windows host.
- The Flutter companion can pair with a one-time six-digit code, list projects and runs, submit tasks, and poll events from the Windows host.
- Instagram, Notion, GitHub and generic HTTPS MCP connectors are registered; write operations require approval.

## Remaining product gates

- Persist connector approval queue and audit records. Run checkpoints and project memory are already persisted.
- Expand the task board with multiple projects, branches and run comparisons. The live agent timeline is implemented.
- Add OAuth authorization and token refresh for services that support it.
- Add more connectors: Gmail, Google Calendar, Slack, Discord, Telegram, Linear, Drive and Shopify.
- Add stdio MCP transport and per-tool read/write permission policies. Current MCP tool calls all require human approval.
- Replace the first local HTTP pairing transport with certificate-pinned TLS before production use or any remote-network support.
- Add WebSocket event push, notification delivery, and robust reconnect handling.
- Add a browser worker and OS-level isolation before browser or shell automation.
- Add project memory management with explicit scope, retention, export and deletion controls. A single default project store is implemented.
- Add schedules and webhooks with retry, idempotency and audit records.
- Add multi-agent budgets, per-agent model settings, cancellation and rate-limit controls.
- Add tests for prompt injection, SSRF, credential leakage, approval replay and concurrent connector calls.

## Release principle

Do not claim parity with Muse or Grok Bot. Council Room is a local desktop project with a growing runtime. A secure cloud computer, browser automation, OAuth lifecycle, background scheduling and full connector coverage are separate engineering milestones.
