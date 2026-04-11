const express = require('express');
const router = express.Router();
const { getSnapshot, getPriceHistory, THRESHOLDS } = require('../services/priceMonitor');
const { getKlineData, getAllKlineData, TRACKED_SYMBOLS } = require('../services/binanceService');

// GET /api/snapshot - current prices + active alerts
router.get('/snapshot', (req, res) => {
  res.json(getSnapshot());
});

// GET /api/symbols - list of tracked symbols
router.get('/symbols', (req, res) => {
  res.json({ symbols: TRACKED_SYMBOLS });
});

// GET /api/history/:symbol - price history for a coin
router.get('/history/:symbol', (req, res) => {
  const symbol = req.params.symbol.toUpperCase();
  const windowMin = parseInt(req.query.window) || 15;
  const history = getPriceHistory(symbol, windowMin * 60_000);
  res.json({ symbol, history });
});

// GET /api/klines/:symbol - 1m candlestick data
router.get('/klines/:symbol', (req, res) => {
  const symbol = req.params.symbol.toUpperCase();
  const candles = getKlineData(symbol);
  res.json({ symbol, candles });
});

// GET /api/klines - all kline data
router.get('/klines', (req, res) => {
  res.json(getAllKlineData());
});

// GET /api/thresholds - current alert thresholds
router.get('/thresholds', (req, res) => {
  res.json(THRESHOLDS);
});

module.exports = router;
