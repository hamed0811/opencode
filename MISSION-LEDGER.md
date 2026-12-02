# Tom — Mission Ledger

Updated: 2026-12-02

## Goal
Complete Council Room as **Tom**: a polished multi-agent desktop workspace with a mobile companion. Use a cat-themed identity inspired by Garfield, without using official logos or claiming affiliation.

## History / evidence so far
- Reviewed repository `hamed0811/opencode`.
- Reviewed `muse-companion-avatars` as the most feature-complete starting point among inspected branches.
- Compared branch against main: branch contains substantial work not yet merged into main.
- Desktop runtime, providers, connector modules, event history, project memory, export code, and test files are present on the inspected branch.
- Flutter mobile source is present. Pairing code, secure token storage, project/run/event views, task submission, run resume, and character selection are described in mobile files.
- Mobile workflow now generates Android platform files, applies the required LAN HTTP and INTERNET permissions, runs Flutter analysis, and builds an APK in GitHub Actions. A successful APK artifact was verified on 2026-12-02.
- Mobile transport is HTTP over private LAN, not TLS. It must not be exposed to public Internet.
- Character roster includes robot, human, cat, fox, owl, alien, orb, and dragon.
- The mobile companion documentation indicates limitations: polling instead of WebSocket; no push notifications; no file transfer; no approval controls; desktop must remain running.
- Existing TODO notes call out multi-project completeness, runtime integration, OAuth lifecycle, approval persistence, sandboxing, cancellation/budget policies, and installer/live-provider testing.
- Current mission branch is `mission-agent-tom`, created from `muse-companion-avatars`. No merge to main has been performed.

## Priority backlog

### P0 — build evidence and integration
- [x] Inspect and validate mobile-to-desktop companion API compatibility, including resume endpoint and character profile. (character update payload bug fixed; broader API checks remain)
- [x] Run Android APK workflow and confirm the uploaded release APK artifact. Physical install and device test remain open.
- [ ] Audit the mobile service lifecycle, pairing, token expiry, LAN address discovery, error handling, and safe shutdown.
- [x] Verify Node tests, Windows packaging, Flutter analysis, and Android APK build in GitHub Actions. Physical Windows launch and Android install remain open.
- [x] Add a build verification report with workflow IDs and artifact IDs.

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


### 2026-12-02 — CI build gates and packaging verification
- Enabled the runtime foundation workflow on `mission-agent-tom`. It now runs on Ubuntu and Windows.
- Enabled the Android APK workflow on pushes to `mission-agent-tom`.
- Fixed the Flutter character selector syntax in `mobile/lib/main.dart`.
- The Flutter scaffold generated a sample test that referenced a package and app class that do not exist in this project. The APK workflow now removes that generated sample before analysis.
- Flutter 3.50 reports informational deprecations for Material imports and DropdownButtonFormField.value. Analysis now uses `--no-fatal-infos`; errors and warnings remain fatal.
- Added `mobile/scripts/prepare_android_manifest.py`. It adds Android INTERNET permission and enables cleartext traffic for the documented private-LAN HTTP companion. This is a prototype transport; do not expose it to public networks.
- Fixed the Windows installer command to use `--publish never`. Electron Builder previously built the installer, then failed because it attempted an implicit GitHub publish without GH_TOKEN.
- Latest verified branch head: `d1904d11af7c56ff1854d6a2cf2497154d2ab890`.
- Runtime Foundation Checks run `46848324241`: Ubuntu PASS; Windows PASS. Windows test suite, dependency install, unpacked build, and NSIS installer all passed.
- Windows artifacts: `council-room-windows-x64` (artifact ID `15588091526`) and `council-room-windows-installer` (artifact ID `15587163551`).
- Build Mobile APK run `46848324242`: Flutter setup PASS; Android platform generation PASS; manifest preparation PASS; dependency install PASS; Flutter analysis PASS; release APK build PASS; artifact upload PASS.
- Android artifact: `council-room-mobile-apk` (artifact ID `15586839061`, ZIP SHA-256 `c8c307021952c8ac5ae7ceb3aea75054d7691d1763a36858eb7f1ac0b7df226e`).
- The Windows installer is unsigned because no code-signing certificate is configured. The workflow only creates artifacts; it does not publish a GitHub Release.
- Remaining P0 gates: install and launch the Windows package on the owner's PC; install the APK on a physical Android device; pair both devices on a trusted private Wi-Fi network; execute a real task through a configured provider; verify the returned result and reconnect behavior. These gates are not simulated and are not marked complete.


### 2026-12-02 — Direct chat and settings redesign
- Created branch `tom-chat-settings-redesign` from `mission-agent-tom`; the mission branch and `main` remain unchanged.
- Reworked the visible agent roster to start with one built-in main agent, Tom. User-created agent profiles are stored locally and can be added without a fixed application limit.
- Added a direct chat panel with provider and model selection. Direct messages call a dedicated IPC handler and do not create a council mission or run the multi-agent orchestrator.
- Added direct-chat history per agent in local browser storage. Provider/model selection is independent of mission settings.
- Added top-level tabs for Chat, Missions, Settings, and Tools. Provider profiles, Gemini setup, connectors, OmniRoute key setup, Ollama and other configuration panels are grouped under Settings.
- CI validation is pending. This is a source implementation, not yet a verified installer or release.


### 2026-12-02 — Tom workspace redesign inspired by Grok and Dots
- Replaced the four-item navigation with six focused areas: Chat, Agents, Projects, Activity, Settings, and Tools.
- Moved the agent roster and character selector into the Agents area. Added an inline agent-creation form instead of browser prompt dialogs.
- Kept direct chat separate from project execution. The chat still uses the dedicated assistant IPC route and does not start a Council run.
- Moved provider setup, model defaults, credentials, Gemini, and connector management into Settings.
- Moved live Council events and connector approval requests into Activity.
- Kept project selection, project memory, task start, and resume controls in Projects.
- Added keyboard navigation and accessible tab semantics. The selected tab is remembered for the current browser session.
- Updated Tom branding and removed the static system-health percentage claim.
- Verification at this commit: pending GitHub Actions. This UI work does not establish physical runtime, background execution after app shutdown, or live provider verification.

### 2026-12-02 — Mission and Activity completion
- Selected custom agents can join a mission as specialist stages. Each run stores its selected agent definitions for resume.
- Added pause and cancel controls. Provider requests receive abort signals. Paused runs can resume; cancelled runs cannot.
- Connector approval requests and audit metadata are saved in the encrypted vault. The audit view does not expose request payloads or credentials.
- Added project creation form, specialist selection, editable project memory, recent mission history, and approval audit.
- Added saved provider/model defaults and a stage-based progress indicator.
- Closing the window hides Tom in the system tray. Use the tray Exit command to quit the program.
- CI and physical Windows/provider tests remain required.
