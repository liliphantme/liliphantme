import React from 'react';
import { Activity, Zap, Wifi, WifiOff } from 'lucide-react';

export default function Header({ connected, alertCount, symbolCount }) {
  return (
    <header className="flex items-center justify-between px-6 py-3 border-b border-[#30363d] bg-[#161b22]">
      <div className="flex items-center gap-3">
        <Activity className="text-blue-400 w-5 h-5" />
        <span className="font-bold text-lg tracking-tight">CryptoMonitor</span>
        <span className="text-xs text-gray-500 bg-[#0d1117] px-2 py-0.5 rounded-full">
          Scalp Alerts
        </span>
      </div>

      <div className="flex items-center gap-6 text-sm">
        {alertCount > 0 && (
          <div className="flex items-center gap-1.5 text-yellow-400 pulse">
            <Zap className="w-4 h-4" />
            <span>{alertCount} active alert{alertCount !== 1 ? 's' : ''}</span>
          </div>
        )}

        <div className="text-gray-400">
          {symbolCount} symbols
        </div>

        <div className={`flex items-center gap-1.5 ${connected ? 'text-green-400' : 'text-red-400'}`}>
          {connected ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
          <span>{connected ? 'Live' : 'Disconnected'}</span>
        </div>
      </div>
    </header>
  );
}
