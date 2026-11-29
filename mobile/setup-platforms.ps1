$ErrorActionPreference = 'Stop'
if (-not (Get-Command flutter -ErrorAction SilentlyContinue)) {
  Write-Host 'Flutter SDK is not installed or is not in PATH.' -ForegroundColor Red
  Write-Host 'Install Flutter for Windows, reopen PowerShell, then run this script again.'
  exit 1
}
Push-Location $PSScriptRoot
try {
  flutter create --platforms=android,ios .
  if ($LASTEXITCODE -ne 0) { throw 'flutter_create_failed' }
  $manifest = Join-Path $PSScriptRoot 'android\app\src\main\AndroidManifest.xml'
  if (Test-Path $manifest) {
    $xml = Get-Content -Raw $manifest
    if ($xml -notmatch 'usesCleartextTraffic') { $xml = $xml -replace '<application', '<application android:usesCleartextTraffic="true"' }
    Set-Content -Path $manifest -Value $xml -Encoding UTF8
  }
  $plist = Join-Path $PSScriptRoot 'ios\Runner\Info.plist'
  if (Test-Path $plist) {
    $xml = Get-Content -Raw $plist
    if ($xml -notmatch 'NSAllowsLocalNetworking') { $xml = $xml -replace '<dict>', "<dict>`n    <key>NSLocalNetworkUsageDescription</key><string>Connect to your Council Room Windows computer on your private network.</string>`n    <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>" }
    Set-Content -Path $plist -Value $xml -Encoding UTF8
  }
  flutter pub get
  if ($LASTEXITCODE -ne 0) { throw 'flutter_pub_get_failed' }
  Write-Host ''
  Write-Host 'Mobile platform folders are ready.' -ForegroundColor Green
  Write-Host 'Android build: flutter build apk --release'
  Write-Host 'iOS build requires macOS and Xcode: flutter build ios --release'
} finally { Pop-Location }
