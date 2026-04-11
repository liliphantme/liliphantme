import React, { useEffect, useRef, useState } from 'react';
import { TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react';

function formatPrice(price) {
  if (price >= 1000) return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (price >= 1) return price.toFixed(4);
  return price.toFixed(6);
}

function formatVolume(vol) {
  if (vol >= 1e9) return (vol / 1e9).toFixed(2) + 'B';
  if (vol >= 1e6) return (vol / 1e6).toFixed(2) + 'M';
  if (vol >= 1e3) return (vol / 1e3).toFixed(2) + 'K';
  return vol.toFixed(2);
}

export default function CoinCard({ coin, selected, onClick }) {
  const { symbol, price, change24h, quoteVolume, alert } = coin;
  const prevPriceRef = useRef(price);
  const [flashClass, setFlashClass] = useState('');

  useEffect(() => {
    if (price !== prevPriceRef.current) {
      const dir = price > prevPriceRef.current ? 'flash-up' : 'flash-down';
      setFlashClass(dir);
      const timer = setTimeout(() => setFlashClass(''), 800);
      prevPriceRef.current = price;
      return () => clearTimeout(timer);
    }
  }, [price]);

  const isUp = change24h >= 0;
  const baseName = symbol.replace('USDT', '');
  const severity = alert?.severity;

  const borderColor = severity === 'HIGH'
    ? 'border-red-500'
    : severity === 'MEDIUM'
    ? 'border-yellow-500'
    : selected
    ? 'border-blue-500'
    : 'border-[#30363d]';

  return (
    <div
      onClick={() => onClick(symbol)}
      className={`${flashClass} relative cursor-pointer rounded-lg border ${borderColor} bg-[#161b22] p-3 hover:bg-[#1c2128] transition-colors`}
    >
      {/* Alert indicator */}
      {severity && (
        <span className={`absolute top-2 right-2 text-[10px] font-bold px-1.5 py-0.5 rounded ${
          severity === 'HIGH' ? 'bg-red-900 text-red-300' :
          severity === 'MEDIUM' ? 'bg-yellow-900 text-yellow-300' :
          'bg-gray-800 text-gray-400'
        }`}>
          {severity}
        </span>
      )}

      <div className="flex items-center gap-2 mb-1">
        <span className="font-bold text-sm text-white">{baseName}</span>
        <span className="text-[10px] text-gray-500">USDT</span>
      </div>

      <div className="font-mono text-sm text-white">
        ${formatPrice(price)}
      </div>

      <div className={`flex items-center gap-1 text-xs mt-1 ${isUp ? 'text-green-400' : 'text-red-400'}`}>
        {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
        <span>{isUp ? '+' : ''}{change24h.toFixed(2)}%</span>
      </div>

      <div className="text-[10px] text-gray-500 mt-1">
        Vol: ${formatVolume(quoteVolume)}
      </div>

      {/* Alert signals */}
      {alert?.signals && alert.signals.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {alert.signals.slice(0, 3).map((sig, i) => (
            <span key={i} className={`text-[9px] px-1.5 py-0.5 rounded font-mono ${
              sig.direction === 'UP' ? 'bg-green-900/50 text-green-400' :
              sig.direction === 'DOWN' ? 'bg-red-900/50 text-red-400' :
              'bg-blue-900/50 text-blue-400'
            }`}>
              {sig.direction === 'SPIKE' ? `VOL×${sig.change}` : `${sig.direction} ${sig.window} ${sig.change > 0 ? '+' : ''}${sig.change}%`}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
