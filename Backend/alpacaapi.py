"""Read-only Alpaca market data. No orders or trading endpoints are used."""

import json
import math
import os
import ssl
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

# The FiQA model consumes text, not price bars: there is no training timeframe.
# This is a chart default, not a model parameter.
HISTORY_DAYS = 90
TIMEFRAME = "1Day"


class AlpacaError(RuntimeError):
    """Safe, actionable messages that can be returned to the frontend."""


def get_stock_history(ticker: str, *, now: datetime | None = None) -> dict:
    key = os.getenv("APCA_API_KEY_ID", "").strip()
    secret = os.getenv("APCA_API_SECRET_KEY", "").strip()
    if not key or not secret:
        raise AlpacaError("Price history is not configured. Add Alpaca credentials on the server.")
    feed = os.getenv("ALPACA_DATA_FEED", "iex").strip().lower()
    if feed not in ("iex", "sip"):
        raise AlpacaError("The server's Alpaca data feed must be iex or sip.")

    # Stop at the previous New York midnight, excluding a partial trading day.
    market_today = (now or datetime.now(timezone.utc)).astimezone(ZoneInfo("America/New_York"))
    boundary = market_today.replace(hour=0, minute=0, second=0, microsecond=0)
    start = (boundary - timedelta(days=HISTORY_DAYS)).astimezone(timezone.utc)
    end = (boundary - timedelta(microseconds=1)).astimezone(timezone.utc)
    params = {
        "timeframe": TIMEFRAME, "start": start.isoformat(), "end": end.isoformat(),
        "limit": 1000, "sort": "asc", "adjustment": "split", "feed": feed,
        "currency": "USD",
    }
    points = {}
    seen_tokens = set()
    context = ssl.create_default_context()
    # Match the dataset loader's macOS certificate-store fallback.
    system_ca = Path("/etc/ssl/cert.pem")
    if (ssl.get_default_verify_paths().cafile is None
            and "SSL_CERT_FILE" not in os.environ and system_ca.is_file()):
        context.load_verify_locations(cafile=str(system_ca))
    while True:
        request = Request(
            f"https://data.alpaca.markets/v2/stocks/{quote(ticker, safe='')}/bars?{urlencode(params)}",
            headers={"APCA-API-KEY-ID": key, "APCA-API-SECRET-KEY": secret,
                     "Accept": "application/json"},
        )
        try:
            with urlopen(request, timeout=10, context=context) as response:
                payload = json.load(response)
        except HTTPError as error:
            messages = {
                401: "Alpaca authentication failed. Check the server's API credentials.",
                403: "The Alpaca account cannot access this data feed. Check its data subscription.",
                429: "Alpaca's request limit was reached. Please try again shortly.",
                400: "Alpaca could not retrieve history for this ticker.",
                404: "No Alpaca price history was found for this ticker.",
            }
            message = messages.get(error.code, "Alpaca is temporarily unavailable. Please try again.")
            error.close()
            raise AlpacaError(message) from None
        except (URLError, TimeoutError, OSError):
            raise AlpacaError("Could not reach Alpaca. Please try again.") from None
        except (ValueError, UnicodeError):
            raise AlpacaError("Alpaca returned an unreadable response. Please try again.") from None

        if not isinstance(payload, dict) or not isinstance(payload.get("bars"), list):
            raise AlpacaError("Alpaca returned invalid price history.")
        for bar in payload["bars"]:
            if not isinstance(bar, dict):
                raise AlpacaError("Alpaca returned an invalid price bar.")
            close, timestamp = bar.get("c"), bar.get("t")
            try:
                if (isinstance(close, bool) or not isinstance(close, (int, float))
                        or not math.isfinite(close) or close < 0 or not isinstance(timestamp, str)):
                    raise ValueError()
                instant = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
                if instant.tzinfo is None or not start <= instant <= end:
                    raise ValueError()
            except (ValueError, TypeError, OverflowError):
                raise AlpacaError("Alpaca returned an invalid price bar.") from None
            day = instant.astimezone(ZoneInfo("America/New_York")).date().isoformat()
            points[day] = {"date": day, "actualPrice": float(close)}
        token = payload.get("next_page_token")
        if token is None:
            break
        if not isinstance(token, str) or not token or token in seen_tokens or len(seen_tokens) >= 20:
            raise AlpacaError("Alpaca returned incomplete price history. Please try again.")
        seen_tokens.add(token)
        params["page_token"] = token

    return {
        "points": [points[day] for day in sorted(points)],
        "timeframe": TIMEFRAME, "period_days": HISTORY_DAYS, "feed": feed,
        "currency": "USD", "adjustment": "split",
        "start": start.isoformat(), "end": end.isoformat(),
    }
