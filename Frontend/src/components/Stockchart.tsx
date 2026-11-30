import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import type { StockHistory } from "../utils/stockApi";

type Props = {
  ticker: string;
  history: StockHistory | null;
  loading: boolean;
  error?: string;
  onRetry: () => void;
};

function dateLabel(value: string, full = false) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short", day: "numeric", ...(full ? { year: "numeric" } as const : {}),
    timeZone: "UTC",
  }).format(new Date(`${value.slice(0, 10)}T12:00:00Z`));
}

function Stockchart({ ticker, history, loading, error, onRetry }: Props) {
  const points = history?.points ?? [];
  const first = points[0];
  const last = points.at(-1);
  const change = first && last && first.actualPrice > 0
    ? (last.actualPrice / first.actualPrice - 1) * 100 : null;
  const priceFormat = new Intl.NumberFormat(undefined, {
    style: "currency", currency: history?.currency ?? "USD",
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
  const gradientId = `price-fill-${ticker.replace(/[^a-zA-Z0-9]/g, "-")}`;

  return (
    <section className="stock-chart-container" aria-label={`${ticker} historical prices`} aria-busy={loading}>
      <div className="stock-chart-header">
        <div>
          <p className="chart-eyebrow">MARKET OVERVIEW</p>
          <h2>Price history</h2>
          <p>Daily closing prices · Past {history?.period_days ?? 90} days</p>
        </div>
        {last && !loading && !error && (
          <div className="chart-summary">
            <strong>{priceFormat.format(last.actualPrice)}</strong>
            {change !== null && <span className={change < 0 ? "chart-change chart-change-negative" : "chart-change"}>
              {change >= 0 ? "+" : ""}{change.toFixed(2)}% over period
            </span>}
          </div>
        )}
      </div>

      {loading || error || !points.length ? (
        <div className="chart-state" role={error ? "alert" : "status"}>
          {loading ? <><span className="chart-loading-mark" aria-hidden="true" /><p>Loading price history…</p></>
            : error ? <><p>{error}</p><button className="button" onClick={onRetry}>Try again</button></>
            : <><p>No price history available for {ticker}.</p><span>Try another stock ticker.</span></>}
        </div>
      ) : (
        <>
          <div className="stock-chart" role="img" aria-label={`${ticker}: ${points.length} daily closes from ${dateLabel(first.date, true)} to ${dateLabel(last!.date, true)}. Latest close ${priceFormat.format(last!.actualPrice)}.`}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={points} margin={{ top: 12, right: 8, left: 0, bottom: 8 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
                <XAxis dataKey="date" tickFormatter={(value: string) => dateLabel(value)}
                  axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 12 }} minTickGap={38} dy={8} />
                <YAxis domain={["auto", "auto"]} width={70} axisLine={false} tickLine={false}
                  tick={{ fill: "var(--muted)", fontSize: 12 }} tickFormatter={(value: number) => priceFormat.format(value)} />
                <Tooltip labelFormatter={(value) => dateLabel(String(value), true)}
                  formatter={(value) => [priceFormat.format(Number(value)), "Close"]}
                  contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, color: "var(--text)" }}
                  itemStyle={{ color: "var(--accent)" }} cursor={{ stroke: "var(--muted)", strokeDasharray: "4 4" }} />
                <Area type="linear" dataKey="actualPrice" stroke="var(--accent)" strokeWidth={2.5}
                  fill={`url(#${gradientId})`} dot={points.length === 1} activeDot={{ r: 4 }} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-footer">
            <span>{dateLabel(first.date, true)} – {dateLabel(last!.date, true)}</span>
            <span>Alpaca · {history?.feed.toUpperCase()} · Split-adjusted · USD</span>
          </div>
        </>
      )}
    </section>
  );
}

export default Stockchart;
