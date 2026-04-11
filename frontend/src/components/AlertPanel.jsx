import React from 'react';
import { Zap, TrendingUp, TrendingDown, BarChart2, X } from 'lucide-react';

function timeAgo(ts) {
  const sec = Math.floor((Date.now() - ts) / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  return `${Math.floor(min / 60)}h ago`;
}

function AlertRow({ alert, onSelect, onDismiss }) {
  const { symbol, severity, maxChange, maxChangeLabel, signals, volumeRatio, timestamp } = alert;
  const baseName = symbol.replace('USDT', '');
  const isUp = maxChange >= 0;

  const hasVolumeSpike = signals.some(s => s.direction === 'SPIKE');

  return (
    <div
      className={`flex items-start gap-3 px-4 py-3 border-b border-[#21262d] hover:bg-[#1c2128] cursor-pointer transition-colors ${
        severity === 'HIGH' ? 'border-l-2 border-l-red-500' :
        severity === 'MEDIUM' ? 'border-l-2 border-l-yellow-500' :
        'border-l-2 border-l-gray-600'
      }`}
      onClick={() => onSelect(symbol)}
    >
      {/* Icon */}
      <div className={`mt-0.5 shrink-0 ${isUp ? 'text-green-400' : 'text-red-400'}`}>
        {hasVolumeSpike ? (
          <BarChart2 className="w-4 h-4" />
        ) : isUp ? (
          <TrendingUp className="w-4 h-4" />
        ) : (
          <TrendingDown className="w-4 h-4" />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm">{baseName}</span>
            <span className={`text-xs font-mono ${isUp ? 'text-green-400' : 'text-red-400'}`}>
              {isUp ? '+' : ''}{maxChange.toFixed(2)}% ({maxChangeLabel})
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
              severity === 'HIGH' ? 'bg-red-900 text-red-300' :
              severity === 'MEDIUM' ? 'bg-yellow-900 text-yellow-300' :
              'bg-gray-800 text-gray-400'
            }`}>
              {severity}
            </span>
            <button
              onClick={(e) => { e.stopPropagation(); onDismiss(symbol); }}
              className="text-gray-600 hover:text-gray-300"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 mt-1.5">
          {signals.map((sig, i) => (
            <span key={i} className={`text-[9px] px-1.5 py-0.5 rounded font-mono ${
              sig.direction === 'UP' ? 'bg-green-900/40 text-green-400' :
              sig.direction === 'DOWN' ? 'bg-red-900/40 text-red-400' :
              'bg-blue-900/40 text-blue-400'
            }`}>
              {sig.direction === 'SPIKE'
                ? `VOL ×${sig.change}`
                : `${sig.window}: ${sig.change > 0 ? '+' : ''}${sig.change}%`}
            </span>
          ))}
          {volumeRatio > 1.5 && (
            <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-900/40 text-purple-400 font-mono">
              vol ×{volumeRatio}
            </span>
          )}
        </div>
      </div>

      <span className="text-[10px] text-gray-500 shrink-0 mt-0.5">{timeAgo(timestamp)}</span>
    </div>
  );
}

export default function AlertPanel({ alerts, onSelectCoin, onDismiss }) {
  if (alerts.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-gray-500 gap-3">
        <Zap className="w-8 h-8 opacity-30" />
        <p className="text-sm">No active alerts</p>
        <p className="text-xs text-center px-4">Alerts appear when coins show abnormal price movements or volume spikes</p>
      </div>
    );
  }

  return (
    <div className="overflow-y-auto h-full">
      {alerts.map(alert => (
        <AlertRow
          key={alert.symbol}
          alert={alert}
          onSelect={onSelectCoin}
          onDismiss={onDismiss}
        />
      ))}
    </div>
  );
}
