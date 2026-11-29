# Council Room Mobile

Flutter companion for the Council Room Windows desktop.

## Current features
- Pair with the Windows host using a one-time six-digit code.
- Store the issued device token in Android/iOS secure storage.
- List projects and saved runs.
- Submit a task to the Windows Council Room.
- Resume paused runs from the phone.
- Poll the desktop event log and follow agent progress.
- Choose one of eight character styles for each agent. The profile syncs with Windows.

## First-time setup on Windows
1. Open Council Room.
2. Open **Companion**.
3. Select **Activate mobile connection**.
4. Copy the displayed private-LAN address and six-digit code.
5. Keep the Windows app open while using the mobile companion.

## Build the Flutter platforms
From PowerShell, open this folder and run:

```powershell
flutter create --platforms=android,ios .
flutter pub get
flutter build apk --release
```

This creates the standard Android and iOS platform folders. Build an iOS app on macOS with Xcode:

```bash
flutter build ios --release
```

## Pairing and network limits
- Use a trusted private Wi-Fi network only.
- Do not forward the companion port from your router.
- Do not use this first local-LAN transport on public Wi-Fi.
- The current HTTP transport does not provide TLS encryption. The pairing code is single-use and expires after five minutes. Device tokens expire after 30 days or when the Windows companion service stops.
- The Windows companion service is not a cloud service. The Windows host process must keep running. When the mobile service is active, closing the desktop window keeps the app in the Windows tray. Do not select Exit from the tray menu.
- A task is submitted to the Windows host. It uses the configured default OpenCode-free provider. It does not run inference on the phone.
- The mobile client polls events every three seconds. WebSocket push, push notifications, remote access, background jobs after Windows shutdown, file transfer and approval controls are not yet implemented.

See [protocol.md](docs/protocol.md) for the API contract.
