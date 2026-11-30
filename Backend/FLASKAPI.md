# Stock API

A Flask API for the React frontend. `alpacaapi.py` retrieves historical prices;
`flaskapi.py` includes them in the existing stock-analysis response. Sentiment
and AI projection providers remain integration points receiving an uppercase
ticker. No sample prices or AI predictions are generated.

## Configure Alpaca history

Set `APCA_API_KEY_ID` and `APCA_API_SECRET_KEY` in `Backend/.env`, or export them
in the shell that starts Flask. Credentials remain on the
server; never put them in frontend source or `VITE_` variables.
`Backend/.env.example` lists the settings. Flask startup automatically loads the
backend's `.env` file without overriding existing environment variables:

```sh
cd Backend
cp .env.example .env
# Edit .env with your credentials, then:
venv/bin/python flaskapi.py
```

The default `ALPACA_DATA_FEED=iex` uses Investors Exchange prices, rather than
consolidated all-exchange prices. Set `sip` only if your account supports the
requested historical data. Data comes from Alpaca's read-only market-data host,
not its trading API. Each request has a 10-second timeout; pagination is followed
and incomplete/malformed results are rejected. Missing credentials, access
errors, rate limits, and network failures become safe `errors.history` messages.

The current model trains on FiQA sentences and continuous sentiment scores, not
price bars. It has **no price sampling interval or dated training window** to
match. The chart therefore explicitly defaults to `1Day` bars over the previous
90 calendar days, excluding today's incomplete bar using New York midnight.
These chart defaults are defined in `alpacaapi.py`, independently of training.
Prices are split-adjusted USD closes. No forecast series is invented.

`GET /api/stocks/AAPL` now also returns `history`, containing `points` (objects
with `date` and `actualPrice`), `timeframe`, `period_days`, `feed`, `currency`,
`adjustment`, `start`, and `end`. Empty history has an empty `points` array;
failed history is `null` with an `errors.history` message. If no separate price
provider supplies a price, `stock_price` uses the final history close. The UI
labels this as the latest daily close, not a live quote. The chart consumes this
same response through the existing Vite proxy/API base URL and supports retries.

## Run locally

From the repository root (Python 3.10 or newer):

```sh
cd Backend
python3 -m venv venv
source venv/bin/activate
python -m pip install -r requirements.txt
python flaskapi.py
```

The API runs at `http://127.0.0.1:5051`, avoiding macOS AirPlay's port 5000.
For development with automatic reload:

```sh
python -m flask --app flaskapi run --debug --port 5051
```

## Endpoints

- `GET /api/health` returns `{"status": "ok"}`. This checks the API process only.
- `GET /api/stocks/AAPL` returns the stock analysis below. Tickers are trimmed
  and uppercased; letters, numbers, dots, and hyphens are supported, up to 20
  characters, beginning with a letter or number (for example `BRK.B`).

Response without Alpaca credentials or connected sentiment providers:

```json
{
  "ticker": "AAPL",
  "stock_price": null,
  "market_sentiment": null,
  "ai_projection": null,
  "history": null,
  "errors": {
    "history": "Price history is not configured. Add Alpaca credentials on the server."
  }
}
```

`stock_price` must be a finite, nonnegative Python number. Return prices in the
stock's quote currency. `market_sentiment` and `ai_projection` must be strings.
Use `None` for missing data. If you later need currency, timestamps, confidence,
or structured forecasts, add explicitly named response fields and keep these
existing fields consistent for frontend callers.

Provider exceptions and invalid return types leave that field `null` and add a
generic message under `errors[field_name]`; successful fields are preserved.
Unexpected provider failures are logged on the server. Responses use HTTP 200 for complete,
pending, and partially available results, 400 for invalid tickers, and 502 if all
three original providers fail and history is unavailable. Unknown routes and unsupported methods return JSON errors
with the appropriate HTTP status.

Keep future credentials in environment variables. Set timeouts on any outgoing
HTTP or AI requests inside your provider functions.

## Run the frontend

After installing the backend requirements and frontend packages, open `Frontend`
and run:

```sh
npm ci
npm run dev
```

This command starts Flask on port 5051, waits for its health check, then starts
Vite. If Flask is already running, it reuses that server and starts a replacement
if the existing server stops. Keep the terminal open;
Ctrl+C stops servers started by this command. `npm run dev:frontend` starts only
Vite if you prefer to run Flask separately. Restart an older Vite-only session
with `npm run dev` to use the combined launcher.

Vite forwards `/api` requests to Flask on port 5051 during development and
preview. The stock analysis page reads all three fields, with separate messages
for missing data and provider errors. It displays prices in the quote currency
without a currency symbol because the API does not supply a currency code.

For deployment, use a WSGI server pointed at `flaskapi:app` or
`flaskapi:create_app()` and route `/api` to Flask on the frontend's origin. If
Flask uses a different origin or port, set `VITE_API_BASE_URL` to its origin
before starting or building the frontend and add the frontend's origin to the
comma-separated `ALLOWED_ORIGINS` on the Flask side. Set `PORT` to change
Flask's port. Export Flask variables in your shell before starting the server.

## Connect the neural network

The network on `will-branch-awesome` takes a financial sentence and returns a
numeric `predictedSentiment`. After bringing that code over, expose inference
with the trained model and its fitted vectorizer loaded once. The script
currently trains and runs a demo at import time, so keep that workflow behind a
main guard before importing model code from Flask.

In `get_market_sentiment(ticker)`, obtain financial text for the requested
ticker and run inference on it. Convert the resulting score or an aggregate of
scores to a display string such as `"Sentiment score +0.24"` and return it.
Return `None` if there is no relevant text. The analysis page displays the
string as soon as the provider returns it. Keep `get_ai_projection(ticker)`
for a separate forecasting provider that can supply a written projection.

## Check the API

From `Backend`, with the virtual environment active:

```sh
python -m unittest discover -s tests -v
```

Tests replace provider functions locally and do not require live data or keys.
