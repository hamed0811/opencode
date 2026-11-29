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
  flutter pub get
  if ($LASTEXITCODE -ne 0) { throw 'flutter_pub_get_failed' }
  Write-Host ''
  Write-Host 'Mobile platform folders are ready.' -ForegroundColor Green
  Write-Host 'Android build: flutter build apk --release'
  Write-Host 'iOS build requires macOS and Xcode: flutter build ios --release'
} finally { Pop-Location }
