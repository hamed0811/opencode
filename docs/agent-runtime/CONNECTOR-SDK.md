# Connector SDK and security model

## Current connector catalog

| Connector | Operations | Access model |
|---|---|---|
| Instagram | Profile, recent media, image publishing | Instagram Professional account token; publishing waits for human approval |
| Notion | Search pages and databases | Internal Integration token; pages must be shared with the integration |
| GitHub | List the authenticated user's repositories | Fine-grained Personal Access Token; read-only in this release |
| MCP Server | Discover tools and call an approved tool | HTTPS Streamable HTTP endpoint; optional bearer token; every tool call waits for approval |
| Workspace filesystem | List, read and approved text writes | Restricted to the configured workspace root |

The catalog is intentionally small. New services should be added as independent adapters. Do not add app-specific API calls to the renderer.

## Connector contract

A connector exports a manifest with a stable ID, version, capabilities and operations. It also exports a credential validator, optional input validator, health check, one handler per operation, and an optional safe approval preview.

Every operation has one risk:
- read: may run after connection.
- write, send, publish, delete: must create an approval request.

The host owns credentials and executes handlers. The renderer never receives stored credentials. Credentials are encrypted by Electron safeStorage in the user's application data folder.

## Add a connector

1. Create runtime/connectors/<service>.cjs.
2. Pin every remote request to the service's official HTTPS origin.
3. Put the token in an authorization header. Do not put it in a URL.
4. Add a request timeout and map provider errors to stable error codes.
5. Validate every operation input. Limit text, page size and payload size.
6. Mark external writes as write, send, publish or delete.
7. Export a manifest and an implementation factory.
8. Register it in desktop/main.cjs.
9. Expose only fixed IPC methods through desktop/preload.cjs.
10. Add tests with a fake fetch implementation. Never use a real user token in CI.

## Approval flow

1. A model or user requests a non-read operation.
2. The connector host stores the operation and creates a short-lived request ID.
3. The UI displays the operation and a safe preview.
4. The human approves or rejects the request.
5. The host consumes the approval request once and runs the operation.
6. The result is returned to the UI.

Approvals expire after five minutes. Disconnecting a service removes its pending approvals. The current approval queue is in memory. A restart clears pending approvals.

## Instagram

This adapter uses the official Instagram API with Instagram Login at graph.instagram.com, API version v27.0.

Requirements:
- An Instagram Professional account (Business or Creator).
- A Meta developer app with the Instagram product and the required permission.
- instagram_business_basic for profile and media reads.
- instagram_business_content_publishing for publishing.
- A valid access token entered by the account owner.

The current setup accepts a token manually. OAuth sign-in, token refresh and Meta App configuration UI are not implemented yet. Image publishing requires a publicly reachable HTTPS image URL. The host queues publishing for human approval before it calls Meta.

Personal Instagram accounts are not supported by this connector. Messaging, comments, stories, reels video, analytics and ad management are not included yet.

## MCP servers

The generic MCP connector supports the Streamable HTTP transport. It accepts HTTPS endpoints only, rejects IP-literal and private-network destinations after DNS lookup, rejects redirects, and sends bearer tokens in headers. DNS addresses are checked at connection time but are not pinned to the socket, so this is not a hardened SSRF boundary yet. It initializes an MCP session, discovers tools, and can call a named tool. Every tool call is classified as a write and waits for human approval. The current connector does not support stdio transport, OAuth discovery or per-tool read/write classification. DNS rebinding protection and OS-level network isolation are not implemented. Treat every tool result as untrusted external content.

## Notion

Create an internal integration and share only the pages or databases it needs. Store its token in the encrypted vault. The current adapter provides search only. It does not create, edit or delete Notion content.

## GitHub

Use a fine-grained personal access token. Grant only the repository metadata/read permissions needed by the selected repositories. The current adapter lists repositories only. It does not create issues, push commits, edit files or merge pull requests.

## Security limits

- safeStorage encryption depends on the operating system's credential facilities. The app must report when secure storage is unavailable.
- The current desktop IPC layer is a local trusted-renderer boundary. It is not a remote multi-user authorization server.
- Pending approvals are in memory and do not survive restart.
- The app does not yet provide OAuth consent screens, automatic token refresh, connector event subscriptions or a general MCP client.
- The workspace filesystem connector is not an OS sandbox.
- Never treat connector metadata or remote content as trusted instructions. External text can contain prompt injection.
