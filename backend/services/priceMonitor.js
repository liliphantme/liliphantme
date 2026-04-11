/**
 * Price Monitor Service
 * Tracks price history and detects abnormal movements for scalping opportunities
 */

const HISTORY_WINDOW_MS = 15 * 60 * 1000; // 15 minutes of history
const CLEANUP_INTERVAL_MS = 60 * 1000; // cleanup every 1 minute

// Thresholds for anomaly detection
const THRESHOLDS = {
  change_1m: 1.0,   // 1% change in 1 minute
  change_3m: 2.0,   // 2% change in 3 minutes
  change_5m: 3.0,   // 3% change in 5 minutes
  change_15m: 5.0,  // 5% change in 15 minutes
  volume_spike: 3.0, // 3x average volume
};

// Per-coin price history: Map<symbol, [{ts, price, volume, quoteVolume}]>
const priceHistory = new Map();
// Latest price snapshot per coin
const latestPrices = new Map();
// Active alerts
const activeAlerts = new Map();

function updatePrice(symbol, price, volume, quoteVolume) {
  const now = Date.now();
  const entry = { ts: now, price, volume: parseFloat(volume), quoteVolume: parseFloat(quoteVolume) };

  if (!priceHistory.has(symbol)) {
    priceHistory.set(symbol, []);
  }

  const history = priceHistory.get(symbol);
  history.push(entry);

  // Trim old entries beyond 15-minute window
  const cutoff = now - HISTORY_WINDOW_MS;
  while (history.length > 1 && history[0].ts < cutoff) {
    history.shift();
  }

  latestPrices.set(symbol, entry);

  return analyzeAnomaly(symbol, entry, history);
}

function getPriceAt(history, msAgo) {
  const target = Date.now() - msAgo;
  // find the oldest entry at or after target
  for (let i = 0; i < history.length; i++) {
    if (history[i].ts >= target) return history[i];
  }
  return null;
}

function pctChange(from, to) {
  if (!from || from === 0) return 0;
  return ((to - from) / from) * 100;
}

function avgVolume(history, msWindow) {
  const cutoff = Date.now() - msWindow;
  const recent = history.filter(h => h.ts >= cutoff);
  if (recent.length === 0) return 0;
  const sum = recent.reduce((acc, h) => acc + h.volume, 0);
  return sum / recent.length;
}

function analyzeAnomaly(symbol, current, history) {
  if (history.length < 3) return null;

  const price = current.price;
  const signals = [];

  const windows = [
    { label: '1m', ms: 60_000, threshold: THRESHOLDS.change_1m },
    { label: '3m', ms: 3 * 60_000, threshold: THRESHOLDS.change_3m },
    { label: '5m', ms: 5 * 60_000, threshold: THRESHOLDS.change_5m },
    { label: '15m', ms: 15 * 60_000, threshold: THRESHOLDS.change_15m },
  ];

  let maxChangePct = 0;
  let maxChangeLabel = '';

  for (const { label, ms, threshold } of windows) {
    const old = getPriceAt(history, ms);
    if (!old) continue;

    const changePct = pctChange(old.price, price);
    const absChange = Math.abs(changePct);

    if (absChange > threshold) {
      signals.push({
        window: label,
        change: parseFloat(changePct.toFixed(3)),
        direction: changePct > 0 ? 'UP' : 'DOWN',
      });
    }

    if (absChange > Math.abs(maxChangePct)) {
      maxChangePct = changePct;
      maxChangeLabel = label;
    }
  }

  // Volume spike: compare current volume to 5-min avg
  const avgVol5m = avgVolume(history, 5 * 60_000);
  const volumeRatio = avgVol5m > 0 ? current.volume / avgVol5m : 0;
  const hasVolumeSpike = volumeRatio > THRESHOLDS.volume_spike;

  if (hasVolumeSpike) {
    signals.push({
      window: 'volume',
      change: parseFloat(volumeRatio.toFixed(2)),
      direction: 'SPIKE',
    });
  }

  if (signals.length === 0) return null;

  // Determine alert severity
  const absMax = Math.abs(maxChangePct);
  let severity = 'LOW';
  if (absMax >= 5 || hasVolumeSpike) severity = 'HIGH';
  else if (absMax >= 3) severity = 'MEDIUM';

  const alert = {
    symbol,
    price,
    signals,
    severity,
    maxChange: parseFloat(maxChangePct.toFixed(3)),
    maxChangeLabel,
    volumeRatio: parseFloat(volumeRatio.toFixed(2)),
    timestamp: current.ts,
  };

  activeAlerts.set(symbol, alert);
  return alert;
}

function getSnapshot() {
  const prices = [];
  for (const [symbol, data] of latestPrices.entries()) {
    const history = priceHistory.get(symbol) || [];

    // Compute 24h change (from oldest available if < 24h)
    const oldest = history[0];
    const change24h = oldest ? pctChange(oldest.price, data.price) : 0;
    const alert = activeAlerts.get(symbol) || null;

    prices.push({
      symbol,
      price: data.price,
      volume: data.volume,
      quoteVolume: data.quoteVolume,
      change24h: parseFloat(change24h.toFixed(3)),
      alert,
      ts: data.ts,
    });
  }

  return {
    prices,
    alerts: Array.from(activeAlerts.values()).sort((a, b) => Math.abs(b.maxChange) - Math.abs(a.maxChange)),
  };
}

function getPriceHistory(symbol, windowMs = 15 * 60_000) {
  const history = priceHistory.get(symbol) || [];
  const cutoff = Date.now() - windowMs;
  return history.filter(h => h.ts >= cutoff);
}

function clearStaleAlerts() {
  const now = Date.now();
  for (const [symbol, alert] of activeAlerts.entries()) {
    if (now - alert.timestamp > 5 * 60_000) {
      activeAlerts.delete(symbol);
    }
  }
}

// Cleanup stale alerts periodically
setInterval(clearStaleAlerts, CLEANUP_INTERVAL_MS);

module.exports = { updatePrice, getSnapshot, getPriceHistory, THRESHOLDS };
