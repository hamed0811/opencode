"""Read-only MetaTrader 5 bridge for Council Room.
Run on the Windows PC that has the MT5 desktop terminal installed and logged in.
This service exposes market data only. It has no order/trade endpoints.
"""
import json, os, secrets
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

try:
    import MetaTrader5 as mt5
except ImportError as exc:
    raise SystemExit("Install dependency first: py -m pip install MetaTrader5") from exc

HOST = "127.0.0.1"
PORT = int(os.environ.get("COUNCIL_MT5_PORT", "8765"))
TOKEN = os.environ.get("COUNCIL_MT5_TOKEN", "").strip()
if len(TOKEN) < 24:
    raise SystemExit("Set COUNCIL_MT5_TOKEN to a random secret with at least 24 characters.")

TIMEFRAMES = {
    "M1": mt5.TIMEFRAME_M1, "M5": mt5.TIMEFRAME_M5, "M15": mt5.TIMEFRAME_M15,
    "M30": mt5.TIMEFRAME_M30, "H1": mt5.TIMEFRAME_H1, "H4": mt5.TIMEFRAME_H4,
    "D1": mt5.TIMEFRAME_D1,
}

def initialize():
    if not mt5.initialize():
        raise RuntimeError("mt5_initialize_failed:" + str(mt5.last_error()))
    info = mt5.terminal_info()
    if info is None:
        raise RuntimeError("mt5_terminal_unavailable")
    return info

class Handler(BaseHTTPRequestHandler):
    def send_json(self, status, value):
        raw = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if not secrets.compare_digest(self.headers.get("X-Bridge-Token", ""), TOKEN):
            return self.send_json(401, {"error": "unauthorized"})
        route = urlparse(self.path)
        try:
            initialize()
            if route.path == "/health":
                terminal = mt5.terminal_info()
                account = mt5.account_info()
                return self.send_json(200, {
                    "ok": True, "connected": bool(terminal and terminal.connected),
                    "terminal": terminal.name if terminal else None,
                    "company": terminal.company if terminal else None,
                    "accountServer": account.server if account else None,
                    "orderApiAvailable": False
                })
            if route.path == "/symbols":
                names = mt5.symbols_get()
                return self.send_json(200, {"symbols": [s.name for s in (names or [])][:2000]})
            if route.path == "/rates":
                q = parse_qs(route.query)
                symbol = (q.get("symbol") or ["XAUUSD"])[0].strip()
                tf = (q.get("timeframe") or ["M15"])[0].upper()
                count = max(50, min(500, int((q.get("count") or ["200"])[0])))
                if tf not in TIMEFRAMES:
                    return self.send_json(400, {"error": "timeframe_invalid"})
                if not mt5.symbol_select(symbol, True):
                    return self.send_json(404, {"error": "symbol_not_available", "symbol": symbol, "lastError": str(mt5.last_error())})
                rates = mt5.copy_rates_from_pos(symbol, TIMEFRAMES[tf], 0, count)
                if rates is None:
                    return self.send_json(502, {"error": "rates_unavailable", "lastError": str(mt5.last_error())})
                bars = [{"time": int(x["time"]), "open": float(x["open"]), "high": float(x["high"]),
                         "low": float(x["low"]), "close": float(x["close"]), "tickVolume": int(x["tick_volume"]),
                         "spread": int(x["spread"])} for x in rates]
                tick = mt5.symbol_info_tick(symbol)
                quote = None if tick is None else {"bid": float(tick.bid), "ask": float(tick.ask),
                         "last": float(tick.last), "time": int(tick.time)}
                return self.send_json(200, {"symbol": symbol, "timeframe": tf, "bars": bars, "quote": quote,
                                            "source": "MetaTrader5", "readOnly": True})
            return self.send_json(404, {"error": "not_found"})
        except Exception as exc:
            return self.send_json(503, {"error": str(exc)[:240]})

    def do_POST(self):
        return self.send_json(405, {"error": "read_only_bridge"})

    def log_message(self, fmt, *args):
        print("[MT5 bridge] " + (fmt % args))

if __name__ == "__main__":
    initialize()
    print(f"Council Room MT5 read-only bridge listening on http://{HOST}:{PORT}")
    print("Trading operations are not exposed.")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
