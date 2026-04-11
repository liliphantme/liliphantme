const express = require('express');
const cors = require('cors');
const http = require('http');
const WebSocket = require('ws');
const apiRouter = require('./routes/api');
const binanceService = require('./services/binanceService');
const { getSnapshot } = require('./services/priceMonitor');

const PORT = process.env.PORT || 3001;
const BROADCAST_INTERVAL_MS = 1000; // push snapshot to all clients every 1s

const app = express();
app.use(cors());
app.use(express.json());
app.use('/api', apiRouter);

app.get('/health', (_, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

const server = http.createServer(app);

// WebSocket server for real-time push to frontend
const wss = new WebSocket.Server({ server, path: '/ws' });
const clients = new Set();

wss.on('connection', (ws, req) => {
  clients.add(ws);
  console.log(`[WS] Client connected. Total: ${clients.size}`);

  // Send initial snapshot immediately
  ws.send(JSON.stringify({ type: 'snapshot', data: getSnapshot() }));

  ws.on('close', () => {
    clients.delete(ws);
    console.log(`[WS] Client disconnected. Total: ${clients.size}`);
  });

  ws.on('error', (err) => {
    console.error('[WS] Client error:', err.message);
    clients.delete(ws);
  });
});

function broadcast(msg) {
  const payload = JSON.stringify(msg);
  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

// Push snapshot to all clients every second
setInterval(() => {
  if (clients.size === 0) return;
  broadcast({ type: 'snapshot', data: getSnapshot() });
}, BROADCAST_INTERVAL_MS);

// Push alerts immediately when detected
binanceService.setAlertCallback((alert) => {
  broadcast({ type: 'alert', data: alert });
});

// Start Binance WebSocket connections
binanceService.start();

server.listen(PORT, () => {
  console.log(`[Server] Crypto Monitor backend running on port ${PORT}`);
  console.log(`[Server] REST API: http://localhost:${PORT}/api`);
  console.log(`[Server] WebSocket: ws://localhost:${PORT}/ws`);
});

process.on('SIGINT', () => {
  console.log('\n[Server] Shutting down...');
  binanceService.stop();
  server.close(() => process.exit(0));
});
