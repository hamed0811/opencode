# Companion transport and security protocol

## Pairing
1. Start the companion service manually from the Windows Companion panel.
2. The desktop binds to all network interfaces but accepts only loopback and private-network source addresses.
3. The desktop shows a six-digit, one-time pairing code. It expires after five minutes.
4. The phone sends the code to `POST /v1/pair`. The desktop consumes the code and returns a random device token.
5. The phone stores the token in platform secure storage.
6. Tokens expire after 30 days. Stopping the desktop service revokes all paired devices.

## Endpoints
- `GET /v1/health` — public local service check.
- `POST /v1/pair` — one-time pairing.
- `GET /v1/projects` — paired device only.
- `GET /v1/runs?projectId=...` — paired device only.
- `GET /v1/events?projectId=...&runId=...` — paired device only.
- `GET /v1/memory?projectId=...` — paired device only.
- `POST /v1/messages` — submit a task to the desktop council.
- `GET /v1/characters` and `PUT /v1/profile` — read and sync agent appearance.
- `GET /v1/devices` and `DELETE /v1/devices/{id}` — list and revoke paired devices.

All authenticated requests use `Authorization: Bearer <device-token>`.

## Security status
- The service rejects non-private source addresses.
- Pairing attempts are rate-limited after repeated failures.
- Request bodies are limited to 64 KiB.
- Device tokens are random, held in memory as SHA-256 hashes, and expire after 30 days.
- Stopping the service clears all device tokens.
- Connector credentials and OS shell access are not exposed by this API.
- Writes through connected services are not exposed. The mobile app can submit Council tasks only.
- **The current LAN transport uses HTTP, not TLS.** Use only a trusted private network. Do not expose this port to the Internet or use it on public Wi-Fi.
- The service currently uses polling. WebSocket streaming and mobile push notifications are future work.

## Event envelope
Events are read from the desktop's persistent event store:
`{ eventId, runId, projectId, type, timestamp, payload }`.
