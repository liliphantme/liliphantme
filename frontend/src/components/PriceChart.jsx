import React, { useEffect, useState } from 'react';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';

// Custom candlestick shape
function CandleBar(props) {
  const { x, y, width, height, payload } = props;
  if (!payload || width <= 0) return null;

  const { open, high, low, close } = payload;
  const isGreen = close >= open;
  const color = isGreen ? '#26a641' : '#da3633';

  // Normalize values to pixel coordinates
  const chartTop = y;
  const chartBottom = y + height;
  const priceRange = high - low;
  if (priceRange === 0) return null;

  const toY = (price) => chartTop + ((high - price) / priceRange) * Math.abs(height);

  const bodyTop = toY(Math.max(open, close));
  const bodyBottom = toY(Math.min(open, close));
  const bodyHeight = Math.max(bodyBottom - bodyTop, 1);

  const wickX = x + width / 2;
  const highY = toY(high);
  const lowY = toY(low);

  return (
    <g>
      {/* High-low wick */}
      <line x1={wickX} y1={highY} x2={wickX} y2={lowY} stroke={color} strokeWidth={1} />
      {/* Body */}
      <rect x={x + 1} y={bodyTop} width={Math.max(width - 2, 1)} height={bodyHeight} fill={color} />
    </g>
  );
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;

  const isGreen = d.close >= d.open;
  const change = ((d.close - d.open) / d.open * 100).toFixed(3);

  return (
    <div className="bg-[#161b22] border border-[#30363d] rounded p-3 text-xs font-mono space-y-1 shadow-xl">
      <div className="text-gray-400">{new Date(d.ts).toLocaleTimeString()}</div>
      <div>O: <span className="text-white">{d.open.toFixed(4)}</span></div>
      <div>H: <span className="text-green-400">{d.high.toFixed(4)}</span></div>
      <div>L: <span className="text-red-400">{d.low.toFixed(4)}</span></div>
      <div>C: <span className={isGreen ? 'text-green-400' : 'text-red-400'}>{d.close.toFixed(4)}</span></div>
      <div className={isGreen ? 'text-green-400' : 'text-red-400'}>
        {isGreen ? '+' : ''}{change}%
      </div>
      <div className="text-blue-400">Vol: {d.volume?.toFixed(2)}</div>
    </div>
  );
}

export default function PriceChart({ symbol, klines, priceHistory, alert }) {
  const [data, setData] = useState([]);

  useEffect(() => {
    if (klines && klines.length > 0) {
      setData(klines.slice(-50)); // show last 50 candles
    } else if (priceHistory && priceHistory.length > 0) {
      // Fallback: build pseudo-candles from tick history
      const buckets = [];
      const bucketSize = 60_000; // 1-minute buckets
      let bucket = null;

      for (const tick of priceHistory) {
        const bucketTs = Math.floor(tick.ts / bucketSize) * bucketSize;
        if (!bucket || bucket.ts !== bucketTs) {
          if (bucket) buckets.push(bucket);
          bucket = { ts: bucketTs, open: tick.price, high: tick.price, low: tick.price, close: tick.price, volume: tick.volume };
        } else {
          bucket.high = Math.max(bucket.high, tick.price);
          bucket.low = Math.min(bucket.low, tick.price);
          bucket.close = tick.price;
          bucket.volume += tick.volume;
        }
      }
      if (bucket) buckets.push(bucket);
      setData(buckets.slice(-50));
    }
  }, [klines, priceHistory]);

  if (data.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-gray-500">
        <p className="text-sm">Waiting for data…</p>
      </div>
    );
  }

  const prices = data.map(d => d.close);
  const minPrice = Math.min(...data.map(d => d.low)) * 0.9995;
  const maxPrice = Math.max(...data.map(d => d.high)) * 1.0005;
  const latestPrice = prices[prices.length - 1];

  return (
    <div className="h-full flex flex-col gap-1">
      {/* Price header */}
      <div className="flex items-center gap-3 px-1">
        <span className="font-bold text-lg font-mono">${latestPrice >= 1000 ? latestPrice.toLocaleString('en-US', { minimumFractionDigits: 2 }) : latestPrice.toFixed(4)}</span>
        {alert && (
          <span className={`text-xs px-2 py-0.5 rounded font-bold ${
            alert.severity === 'HIGH' ? 'bg-red-900 text-red-300' :
            alert.severity === 'MEDIUM' ? 'bg-yellow-900 text-yellow-300' :
            'bg-gray-800 text-gray-400'
          }`}>
            {alert.severity} — {alert.maxChange > 0 ? '+' : ''}{alert.maxChange.toFixed(2)}% ({alert.maxChangeLabel})
          </span>
        )}
      </div>

      {/* Candlestick chart */}
      <div style={{ flex: 2 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 5, right: 10, bottom: 5, left: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#21262d" />
            <XAxis
              dataKey="ts"
              tickFormatter={(ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              tick={{ fill: '#6e7681', fontSize: 10 }}
              axisLine={{ stroke: '#30363d' }}
              tickLine={false}
              interval="preserveStartEnd"
            />
            <YAxis
              domain={[minPrice, maxPrice]}
              tickFormatter={(v) => v >= 1000 ? v.toLocaleString('en-US', { minimumFractionDigits: 0 }) : v.toFixed(4)}
              tick={{ fill: '#6e7681', fontSize: 10 }}
              axisLine={{ stroke: '#30363d' }}
              tickLine={false}
              width={70}
            />
            <Tooltip content={<CustomTooltip />} />
            {/* Alert reference line */}
            {alert && (
              <ReferenceLine
                x={alert.timestamp}
                stroke="#e3b341"
                strokeDasharray="4 2"
                label={{ value: '⚡', position: 'top', fill: '#e3b341', fontSize: 12 }}
              />
            )}
            {/* Candlestick bars using custom shape */}
            <Bar dataKey="high" shape={<CandleBar />} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Volume chart */}
      <div style={{ flex: 1, maxHeight: '80px' }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 0, right: 10, bottom: 0, left: 10 }}>
            <XAxis dataKey="ts" hide />
            <YAxis
              tickFormatter={(v) => v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(0) + 'K' : v}
              tick={{ fill: '#6e7681', fontSize: 9 }}
              axisLine={false}
              tickLine={false}
              width={70}
            />
            <Bar
              dataKey="volume"
              isAnimationActive={false}
              fill="#388bfd"
              opacity={0.5}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
