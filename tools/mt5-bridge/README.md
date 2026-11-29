# MetaTrader 5 read-only bridge

Requirements: Windows, installed MetaTrader 5 desktop terminal, signed-in demo account, Python 3.10+ and the official MetaTrader5 Python package.

Run `start-bridge.ps1` in PowerShell. It installs the Python package, creates a temporary token, prints it, and starts a loopback-only HTTP service on port 8765. Paste the token into Council Room. Keep MT5 open and logged in. Use a demo account first.

Endpoints: GET /health, GET /symbols, GET /rates?symbol=XAUUSD&timeframe=M15&count=200. All requests require X-Bridge-Token. Non-GET requests are rejected. The service has no trading/order methods and binds only to 127.0.0.1.
