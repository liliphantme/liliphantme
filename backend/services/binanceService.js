/**
 * Binance WebSocket Service
 * Connects to Binance public streams for real-time price data
 * Uses !miniTicker@arr (all market mini-tickers) + individual kline streams
 */

const WebSocket = require('ws');
const { updatePrice } = require('./priceMonitor');

// Top coins to track (USDT pairs)
const TRACKED_SYMBOLS = [
  'BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT',
  'ADAUSDT', 'DOGEUSDT', 'AVAXUSDT', 'LINKUSDT', 'DOTUSDT',
  'MATICUSDT', 'UNIUSDT', 'LTCUSDT', 'ATOMUSDT', 'NEARUSDT',
  'FTMUSDT', 'AAVEUSDT', 'ALGOUSDT', 'VETUSDT', 'FILUSDT',
];

const BINANCE_WS_BASE = 'wss://stream.binance.com:9443/ws';
const RECONNECT_DELAY_MS = 5000;

let miniTickerWs = null;
let klineWsMap = new Map(); // symbol -> ws
let onAlertCallback = null;
let isRunning = false;

// Kline (candlestick) data per symbol, 1m candles, last 60 candles
const klineData = new Map();

function setAlertCallback(cb) {
  onAlertCallback = cb;
}

function connectMiniTicker() {
  const url = `${BINANCE_WS_BASE}/!miniTicker@arr`;
  console.log('[Binance] Connecting to mini-ticker stream...');

  miniTickerWs = new WebSocket(url);

  miniTickerWs.on('open', () => {
    console.log('[Binance] Mini-ticker stream connected');
  });

  miniTickerWs.on('message', (raw) => {
    try {
      const tickers = JSON.parse(raw);
      for (const t of tickers) {
        const symbol = t.s;
        if (!TRACKED_SYMBOLS.includes(symbol)) continue;

        const price = parseFloat(t.c);
        const volume = parseFloat(t.v);
        const quoteVolume = parseFloat(t.q);

        const alert = updatePrice(symbol, price, volume, quoteVolume);
        if (alert && onAlertCallback) {
          onAlertCallback(alert);
        }
      }
    } catch (err) {
      console.error('[Binance] Error parsing mini-ticker:', err.message);
    }
  });

  miniTickerWs.on('error', (err) => {
    console.error('[Binance] Mini-ticker WS error:', err.message);
  });

  miniTickerWs.on('close', () => {
    console.warn('[Binance] Mini-ticker stream closed. Reconnecting...');
    if (isRunning) {
      setTimeout(connectMiniTicker, RECONNECT_DELAY_MS);
    }
  });
}

function connectKline(symbol) {
  const stream = `${symbol.toLowerCase()}@kline_1m`;
  const url = `${BINANCE_WS_BASE}/${stream}`;

  const ws = new WebSocket(url);
  klineWsMap.set(symbol, ws);

  if (!klineData.has(symbol)) {
    klineData.set(symbol, []);
  }

  ws.on('message', (raw) => {
    try {
      const data = JSON.parse(raw);
      const k = data.k;
      if (!k) return;

      const candle = {
        ts: k.t,
        open: parseFloat(k.o),
        high: parseFloat(k.h),
        low: parseFloat(k.l),
        close: parseFloat(k.c),
        volume: parseFloat(k.v),
        closed: k.x,
      };

      const candles = klineData.get(symbol);

      if (candles.length > 0 && candles[candles.length - 1].ts === candle.ts) {
        // Update the current open candle
        candles[candles.length - 1] = candle;
      } else {
        candles.push(candle);
        // Keep last 60 candles (1 hour of 1m data)
        if (candles.length > 60) candles.shift();
      }
    } catch (err) {
      console.error(`[Binance] Kline parse error for ${symbol}:`, err.message);
    }
  });

  ws.on('error', (err) => {
    console.error(`[Binance] Kline WS error (${symbol}):`, err.message);
  });

  ws.on('close', () => {
    if (isRunning) {
      setTimeout(() => connectKline(symbol), RECONNECT_DELAY_MS);
    }
  });
}

function getKlineData(symbol) {
  return klineData.get(symbol) || [];
}

function getAllKlineData() {
  const result = {};
  for (const [symbol, candles] of klineData.entries()) {
    result[symbol] = candles;
  }
  return result;
}

function start() {
  if (isRunning) return;
  isRunning = true;
  connectMiniTicker();

  // Stagger kline connections to avoid hitting rate limits
  TRACKED_SYMBOLS.forEach((symbol, i) => {
    setTimeout(() => connectKline(symbol), i * 200);
  });

  console.log(`[Binance] Monitoring ${TRACKED_SYMBOLS.length} symbols`);
}

function stop() {
  isRunning = false;
  if (miniTickerWs) miniTickerWs.close();
  for (const ws of klineWsMap.values()) ws.close();
  klineWsMap.clear();
}

module.exports = { start, stop, setAlertCallback, getKlineData, getAllKlineData, TRACKED_SYMBOLS };
