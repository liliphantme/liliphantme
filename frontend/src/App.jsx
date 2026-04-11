import React, { useState, useCallback, useEffect, useRef } from 'react';
import Header from './components/Header';
import CoinCard from './components/CoinCard';
import AlertPanel from './components/AlertPanel';
import PriceChart from './components/PriceChart';
import { useWebSocket } from './hooks/useWebSocket';
import { Search, SlidersHorizontal } from 'lucide-react';

const WS_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

const SORT_OPTIONS = [
  { label: 'Alerts', value: 'alert' },
  { label: 'Volume', value: 'volume' },
  { label: '24h %', value: 'change' },
  { label: 'Price', value: 'price' },
  { label: 'Name', value: 'name' },
];

export default function App() {
  const [prices, setPrices] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [dismissedAlerts, setDismissedAlerts] = useState(new Set());
  const [selectedSymbol, setSelectedSymbol] = useState('BTCUSDT');
  const [klines, setKlines] = useState({});
  const [connected, setConnected] = useState(false);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('alert');
  const [showSettings, setShowSettings] = useState(false);
  const connectedRef = useRef(false);

  const handleSnapshot = useCallback((data) => {
    if (!connectedRef.current) {
      connectedRef.current = true;
      setConnected(true);
    }
    setPrices(data.prices || []);
    setAlerts(data.alerts || []);
  }, []);

  const handleAlert = useCallback((alert) => {
    setAlerts(prev => {
      const idx = prev.findIndex(a => a.symbol === alert.symbol);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = alert;
        return updated;
      }
      return [alert, ...prev].slice(0, 100);
    });
  }, []);

  useWebSocket(WS_URL, { onSnapshot: handleSnapshot, onAlert: handleAlert });

  // Fetch kline data for selected symbol
  useEffect(() => {
    if (!selectedSymbol) return;
    fetch(`/api/klines/${selectedSymbol}`)
      .then(r => r.json())
      .then(data => {
        if (data.candles) {
          setKlines(prev => ({ ...prev, [selectedSymbol]: data.candles }));
        }
      })
      .catch(() => {});
  }, [selectedSymbol]);

  const dismissAlert = useCallback((symbol) => {
    setDismissedAlerts(prev => new Set([...prev, symbol]));
  }, []);

  const visibleAlerts = alerts.filter(a => !dismissedAlerts.has(a.symbol));

  const selectedCoin = prices.find(p => p.symbol === selectedSymbol);
  const selectedKlines = klines[selectedSymbol] || [];
  const selectedAlert = selectedCoin?.alert || null;

  // Filter + sort
  const filteredPrices = prices
    .filter(p => p.symbol.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      switch (sort) {
        case 'alert': {
          const sev = { HIGH: 3, MEDIUM: 2, LOW: 1 };
          return (sev[b.alert?.severity] || 0) - (sev[a.alert?.severity] || 0);
        }
        case 'volume': return b.quoteVolume - a.quoteVolume;
        case 'change': return Math.abs(b.change24h) - Math.abs(a.change24h);
        case 'price': return b.price - a.price;
        case 'name': return a.symbol.localeCompare(b.symbol);
        default: return 0;
      }
    });

  return (
    <div className="h-screen flex flex-col bg-[#0d1117] text-[#e6edf3] overflow-hidden">
      <Header
        connected={connected}
        alertCount={visibleAlerts.length}
        symbolCount={prices.length}
      />

      <div className="flex flex-1 overflow-hidden">
        {/* Left sidebar: coin list */}
        <aside className="w-72 flex flex-col border-r border-[#30363d] overflow-hidden shrink-0">
          {/* Search + sort */}
          <div className="p-3 border-b border-[#30363d] space-y-2">
            <div className="flex items-center gap-2 bg-[#0d1117] border border-[#30363d] rounded px-2 py-1.5">
              <Search className="w-3.5 h-3.5 text-gray-500 shrink-0" />
              <input
                className="flex-1 bg-transparent text-sm outline-none placeholder-gray-600"
                placeholder="Search symbol…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <div className="flex gap-1 flex-wrap">
              {SORT_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => setSort(opt.value)}
                  className={`text-[10px] px-2 py-0.5 rounded transition-colors ${
                    sort === opt.value
                      ? 'bg-blue-600 text-white'
                      : 'bg-[#21262d] text-gray-400 hover:bg-[#30363d]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Coin grid */}
          <div className="flex-1 overflow-y-auto p-2 grid grid-cols-1 gap-2">
            {filteredPrices.length === 0 && (
              <div className="text-center text-gray-500 text-sm mt-8">
                {prices.length === 0 ? 'Connecting to Binance…' : 'No results'}
              </div>
            )}
            {filteredPrices.map(coin => (
              <CoinCard
                key={coin.symbol}
                coin={coin}
                selected={coin.symbol === selectedSymbol}
                onClick={setSelectedSymbol}
              />
            ))}
          </div>
        </aside>

        {/* Main area: chart */}
        <main className="flex-1 flex flex-col overflow-hidden p-4 gap-3">
          {/* Symbol header */}
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold">{selectedSymbol.replace('USDT', '')}/USDT</h2>
            {selectedCoin && (
              <span className="text-gray-400 text-sm font-mono">
                ${selectedCoin.price >= 1000
                  ? selectedCoin.price.toLocaleString('en-US', { minimumFractionDigits: 2 })
                  : selectedCoin.price.toFixed(4)}
              </span>
            )}
            <span className="text-xs text-gray-500 ml-2">1m candles (live)</span>
          </div>

          {/* Chart */}
          <div className="flex-1 bg-[#161b22] rounded-lg border border-[#30363d] p-3 overflow-hidden">
            <PriceChart
              symbol={selectedSymbol}
              klines={selectedKlines}
              priceHistory={[]}
              alert={selectedAlert}
            />
          </div>
        </main>

        {/* Right panel: alerts */}
        <aside className="w-80 flex flex-col border-l border-[#30363d] overflow-hidden shrink-0">
          <div className="px-4 py-3 border-b border-[#30363d] flex items-center justify-between">
            <span className="text-sm font-semibold">Scalp Alerts</span>
            {visibleAlerts.length > 0 && (
              <span className="text-[10px] bg-red-900 text-red-300 px-1.5 py-0.5 rounded-full font-bold">
                {visibleAlerts.length}
              </span>
            )}
          </div>
          <div className="flex-1 overflow-hidden">
            <AlertPanel
              alerts={visibleAlerts}
              onSelectCoin={(sym) => { setSelectedSymbol(sym); }}
              onDismiss={dismissAlert}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
