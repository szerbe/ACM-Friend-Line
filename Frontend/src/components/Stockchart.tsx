
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

// This will eventually describe each point returned by the backend.
interface StockDataPoint {
  date: string;
  actualPrice?: number;
  predictedPrice?: number;
}

function Stockchart() {

  const data: StockDataPoint[] = [];

  return (
    <div className="stock-chart-container">

      <div className="stock-chart-header">
        <div>
          <h2>Stock Price Prediction</h2>
          <p>Historical performance and AI forecast</p>
        </div>
      </div>

      <div className="stock-chart">

        {data.length === 0 ? (
          <div className="chart-placeholder">
            <p>Stock prediction data will appear here.</p>
          </div>
        ) : null}

        <ResponsiveContainer width="100%" height={350}>
          <LineChart
            data={data}
            margin={{
              top: 10,
              right: 20,
              left: 10,
              bottom: 10,
            }}
          >
            <CartesianGrid strokeDasharray="3 3" />

            <XAxis
              dataKey="date"
              tick={{ fontSize: 12 }}
            />

            <YAxis
              domain={["auto", "auto"]}
              tick={{ fontSize: 12 }}
            />

            <Tooltip />

            <Legend />

            <Line
              type="monotone"
              dataKey="actualPrice"
              name="Historical Price"
              stroke="#3987e8"
              strokeWidth={2}
              dot={false}
              connectNulls={false}
            />

            <Line
              type="monotone"
              dataKey="predictedPrice"
              name="AI Prediction"
              stroke="#20a477"
              strokeWidth={2}
              strokeDasharray="6 4"
              dot={false}
              connectNulls={false}
            />

          </LineChart>
        </ResponsiveContainer>

      </div>
    </div>
  );
}

export default Stockchart;
