# Companion transport and security protocol

This document defines the first draft of the mobile-to-desktop API contract.

## Pairing
1. Desktop displays a short-lived pairing QR and code.
2. Phone submits code to /v1/pair over the local network.
3. Desktop validates and consumes the code. Codes are one-time and expire.
4. Desktop issues a random device credential. The phone stores it using secure storage.
5. The user can revoke paired devices from the desktop.

## Required protections
- Bind only to private/local interfaces by default.
- Never accept pairing over an insecure public network.
- HTTPS/WSS for remote access. For local initial pairing, document certificate trust.
- Rate-limit pairing attempts. Pairing codes have high entropy and short expiry.
- Credential revocation, per-device identity and server-side expiry.
- Validate every API payload. Do not trust mobile clients.
- Do not expose OS shell, unrestricted file access, or secrets through this API.
- Sensitive operations must use desktop approval flow.
- Event stream contains redacted events only.

## Event envelope
JSON: { "id": "...", "type": "run_event|message|approval|status",
        "projectId": "...", "timestamp": 0, "payload": {} }
