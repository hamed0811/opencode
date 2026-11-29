$ErrorActionPreference = 'Stop'
$token = [Convert]::ToBase64String((1..36 | ForEach-Object { Get-Random -Maximum 256 }))
$env:COUNCIL_MT5_TOKEN = $token
$env:COUNCIL_MT5_PORT = '8765'
Write-Host 'Installing MetaTrader5 Python package...'
py -m pip install --upgrade MetaTrader5
if ($LASTEXITCODE -ne 0) { throw 'MetaTrader5 package installation failed.' }
Write-Host ''
Write-Host 'Bridge token (copy this into Council Room; it is valid for this session):' -ForegroundColor Yellow
Write-Host $token
Write-Host ''
Write-Host 'Make sure the MT5 desktop terminal is open and logged in.'
Write-Host 'This bridge is READ-ONLY. It cannot place orders.'
py (Join-Path $PSScriptRoot 'mt5_bridge.py')
