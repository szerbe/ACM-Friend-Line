"""Offline verification of the actual Alpaca request/response boundary."""

import io
import json
import os
import unittest
from datetime import datetime, timezone
from unittest.mock import patch
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlparse

from alpacaapi import AlpacaError, get_stock_history


NOW = datetime(2026, 11, 30, 17, tzinfo=timezone.utc)


def response(bars, token=None):
    return io.BytesIO(json.dumps({"bars": bars, "next_page_token": token}).encode())


class AlpacaTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {"APCA_API_KEY_ID": "test-key",
                                     "APCA_API_SECRET_KEY": "test-secret",
                                     "ALPACA_DATA_FEED": "iex"})
        env.start()
        self.addCleanup(env.stop)

    def test_request_pagination_dates_and_sorted_close_points(self):
        with patch("alpacaapi.urlopen", side_effect=[
            response([{"t": "2026-11-27T05:00:00Z", "c": 102}], "next"),
            response([{"t": "2026-11-25T05:00:00Z", "c": 100}]),
        ]) as get:
            history = get_stock_history("BRK.B", now=NOW)
        request = get.call_args_list[0].args[0]
        self.assertIn("/BRK.B/bars?", request.full_url)
        self.assertEqual(request.get_header("Apca-api-key-id"), "test-key")
        self.assertEqual(request.get_header("Apca-api-secret-key"), "test-secret")
        query = parse_qs(urlparse(request.full_url).query)
        self.assertEqual(query["timeframe"], ["1Day"])
        self.assertEqual(query["feed"], ["iex"])
        self.assertEqual(query["adjustment"], ["split"])
        self.assertEqual(query["start"], ["2026-09-01T04:00:00+00:00"])
        self.assertEqual(query["end"], ["2026-11-30T04:59:59.999999+00:00"])
        self.assertEqual(get.call_args.kwargs["timeout"], 10)
        self.assertEqual(history["points"], [
            {"date": "2026-11-25", "actualPrice": 100.0},
            {"date": "2026-11-27", "actualPrice": 102.0},
        ])
        self.assertEqual(parse_qs(urlparse(get.call_args.args[0].full_url).query)["page_token"], ["next"])

    def test_no_credentials_makes_no_network_request(self):
        with patch.dict(os.environ, {"APCA_API_SECRET_KEY": ""}), patch("alpacaapi.urlopen") as get:
            with self.assertRaisesRegex(AlpacaError, "credentials"):
                get_stock_history("AAPL", now=NOW)
        get.assert_not_called()

    def test_http_and_network_errors_do_not_leak_upstream_text(self):
        for code, message in ((401, "authentication"), (403, "subscription"), (429, "limit"), (500, "unavailable")):
            with self.subTest(code=code), patch("alpacaapi.urlopen", side_effect=HTTPError(
                "https://example.com", code, "test-secret", {}, None
            )), self.assertRaisesRegex(AlpacaError, message) as raised:
                get_stock_history("AAPL", now=NOW)
            self.assertNotIn("test-secret", str(raised.exception))
        with patch("alpacaapi.urlopen", side_effect=URLError("test-secret")), self.assertRaisesRegex(AlpacaError, "reach"):
            get_stock_history("AAPL", now=NOW)

    def test_empty_history(self):
        with patch("alpacaapi.urlopen", return_value=response([])):
            self.assertEqual(get_stock_history("UNKNOWN", now=NOW)["points"], [])

    def test_malformed_history_rejected(self):
        for bars in ([{"t": "2026-11-27T05:00:00Z", "c": float("nan")}],
                     [{"t": "bad date", "c": 10}], [{"t": "2026-11-27", "c": 10}],
                     [{"t": "2026-11-30T15:00:00Z", "c": 10}], [None]):
            with self.subTest(bars=bars), patch("alpacaapi.urlopen", return_value=response(bars)), self.assertRaises(AlpacaError):
                get_stock_history("AAPL", now=NOW)

    def test_repeated_page_token_rejected(self):
        with patch("alpacaapi.urlopen", side_effect=[response([], "repeat"), response([], "repeat")]), self.assertRaisesRegex(AlpacaError, "incomplete"):
            get_stock_history("AAPL", now=NOW)


if __name__ == "__main__":
    unittest.main()
