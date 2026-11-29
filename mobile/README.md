# Council Room Mobile

Flutter companion for the Council Room Windows desktop.

## Target
Android and iOS. The mobile app connects to a paired Windows host over an authenticated,
TLS-protected transport when remote access is configured. Local-network pairing is the
first milestone. Do not expose the desktop service directly to the public Internet.

## Protocol
The mobile client expects a companion API:
- GET /v1/health
- POST /v1/pair (one-time pairing code; exchange for device credential)
- GET /v1/projects
- GET /v1/runs?projectId=...
- GET /v1/events?projectId=...&runId=...
- POST /v1/messages (projectId, text)
- WebSocket /v1/stream (authenticated; event stream)

Credentials must be stored in platform secure storage. Pairing codes must expire, be
single-use, and be displayed as QR codes by the Windows host. Writes and approvals
must be handled by the desktop host, not by the mobile UI.

This is a scaffold. It is not yet connected to the desktop host.
