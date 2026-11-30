# Tom — Mission Ledger

Updated: 2026-11-30

## Goal
Complete Council Room as **Tom**: a polished multi-agent desktop workspace with a mobile companion. Use a cat-themed identity inspired by Garfield, without using official logos or claiming affiliation.

## History / evidence so far
- Reviewed repository `hamed0811/opencode`.
- Reviewed `muse-companion-avatars` as the most feature-complete starting point among inspected branches.
- Compared branch against main: branch contains substantial work not yet merged into main.
- Desktop runtime, providers, connector modules, event history, project memory, export code, and test files are present on the inspected branch.
- Flutter mobile source is present. Pairing code, secure token storage, project/run/event views, task submission, run resume, and character selection are described in mobile files.
- Mobile workflow generates Android platform files and builds APK in GitHub Actions, but a successful build artifact has not been verified yet.
- Mobile transport is HTTP over private LAN, not TLS. It must not be exposed to public Internet.
- Character roster includes robot, human, cat, fox, owl, alien, orb, and dragon.
- The mobile companion documentation indicates limitations: polling instead of WebSocket; no push notifications; no file transfer; no approval controls; desktop must remain running.
- Existing TODO notes call out multi-project completeness, runtime integration, OAuth lifecycle, approval persistence, sandboxing, cancellation/budget policies, and installer/live-provider testing.
- Current mission branch is `mission-agent-tom`, created from `muse-companion-avatars`. No merge to main has been performed.

## Priority backlog

### P0 — build evidence and integration
- [x] Inspect and validate mobile-to-desktop companion API compatibility, including resume endpoint and character profile. (character update payload bug fixed; broader API checks remain)
- [ ] Run or trigger Android APK workflow. Confirm successful artifact, not just workflow configuration.
- [ ] Audit the mobile service lifecycle, pairing, token expiry, LAN address discovery, error handling, and safe shutdown.
- [ ] Verify desktop and mobile source builds/tests. Fix critical failures with focused changes.
- [ ] Add a release checklist and evidence log for Windows and APK packaging.

### P1 — product completion
- [ ] Implement/verify project creation and switching with isolated project data and memories.
- [ ] Ensure agent status, event timeline, approvals, and buttons reflect actual runtime data.
- [ ] Add clear pause/cancel/resume controls and safe error recovery.
- [ ] Verify provider selection and model switching across OmniRoute and Ollama.
- [ ] Finish Persian/English localization and accessibility checks.

### P2 — companion features
- [ ] WebSocket event delivery (replace or complement polling).
- [ ] Approval controls on mobile, with approval state and audit trail.
- [ ] File transfer with strict project-scoped permissions.
- [ ] Notifications, if supported without requiring an unsafe exposed service.
- [ ] Secure remote connection option. Do not expose HTTP companion port to Internet.

### P3 — release / identity
- [ ] Rebrand app UI, installer, icon, documentation and package identifiers as Tom.
- [ ] Create cat-inspired iconography and UI assets. Avoid copied Garfield artwork/logos.
- [ ] Build and test Windows installer and portable package.
- [ ] Build Android release APK, check install, pairing and task execution.
- [ ] Produce a final release report with hashes, test evidence, limitations, and installation links.

## Current session
- [x] Created mission agent charter and ledger branch.
- [ ] Verify repository tests and mobile build.
- [ ] Continue implementation based on verification findings.

## Change log
### 2026-11-30
- Added persistent mission charter and ledger on `mission-agent-tom`.
- Branch base: `muse-companion-avatars`.
- No main-branch change, merge, or release.


### 2026-11-30 — Mobile character selector bug
- Fixed Flutter map key syntax in `mobile/lib/main.dart`: character selection uses the selected agent ID as a dynamic map key (`agent: id` in Dart syntax).
- Fixed the profile update request payload to use the selected agent ID as the key in `characters` (Dart map syntax `agent: id`).
- This prevents profile updates from adding/updating a stray `agent` entry and preserves per-agent character selection.
- Verification: reviewed both local profile mutation and HTTP payload source. Flutter build/test execution is still pending; no build result is claimed.


### Follow-up audit — 2026-11-30
- Corrected the prior edit: Dart map literals use `agent: id` for a variable key; JavaScript-style `[agent]: id` is not valid Dart syntax. The mobile file was corrected accordingly.
- Found the APK workflow was checking out `muse-companion-avatars`, not the mission branch. Changed checkout ref to `mission-agent-tom`.
- Commit evidence: mobile source `03ffca62adcd7483ebdcf2f65b408237148f4e1d`; workflow `5e6d7923b91d010a3dc88788f95efb05ceb7fa2c`.
- Static source review completed. Flutter analyze/build has not run because no Flutter execution environment is available through this GitHub connection. Workflow is manual and cannot be dispatched through the connected GitHub tool.


### 2026-11-30 — Mobile/Windows end-to-end source audit (in progress)
- Reviewed the mobile Flutter source, companion HTTP service, Windows Electron main/preload paths, OpenCode runner, orchestrator, workspace store, agent runner/pool, provider wiring, package scripts, and CI workflow configuration.
- Found and fixed a critical desktop companion module path: `desktop/companion-server.cjs` was requiring `./agent-characters.cjs`, which does not exist in the desktop folder. It now loads `../runtime/agent-characters.cjs`.
- Found that mobile run-resume requests forced `opencode-free`, overriding the saved run's provider. Resume now omits this override so Windows uses the stored provider/model unless the request explicitly specifies one.
- Added regression coverage for loading the desktop companion module and preserving provider selection during resume.
- Enabled manual dispatch for the runtime foundation CI workflow.
- Verification remains incomplete: connected GitHub tools can edit/read files but do not execute the Node test suite, Flutter analyze/build, or dispatch the workflow. No successful test/build claim is made.
- Additional risks identified during static review remain under investigation. This is not a full release audit.
