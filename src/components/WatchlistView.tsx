import { BarChart3, Plus, Trash2 } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { StockAnalytics } from '../types/market';
import {
  formatCompact,
  formatPct,
  formatPkr,
  getSignalTextColor,
} from '../utils/marketProcessing';

interface WatchlistViewProps {
  stocks: StockAnalytics[];
  watchlist: string[];
  onToggleWatchlist: (symbol: string) => void;
  onSelectProfile: (symbol: string) => void;
  onOpenTechnical: (symbol: string) => void;
}

export const WatchlistView: React.FC<WatchlistViewProps> = ({
  stocks,
  watchlist,
  onToggleWatchlist,
  onSelectProfile,
  onOpenTechnical,
}) => {
  const availableToAdd = useMemo(
    () => stocks.filter((s) => !watchlist.includes(s.company.symbol)),
    [stocks, watchlist]
  );
  const [addSymbol, setAddSymbol] = useState(availableToAdd[0]?.company.symbol ?? '');

  const watchedStocks = useMemo(
    () => stocks.filter((s) => watchlist.includes(s.company.symbol)),
    [stocks, watchlist]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const target = addSymbol || availableToAdd[0]?.company.symbol;
    if (!target) return;
    onToggleWatchlist(target);
    const nextAvail = availableToAdd.find((s) => s.company.symbol !== target);
    setAddSymbol(nextAvail?.company.symbol ?? '');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#F0F5FA]">
            Saved Watchlist
          </h1>
          <p className="text-sm text-[#8B9BAC] mt-1">
            Monitor favorite PSX companies, price movement, and technical classifications · Stored locally in browser
          </p>
        </div>

        {availableToAdd.length > 0 && (
          <form onSubmit={handleAdd} className="flex items-center gap-2 shrink-0">
            <select
              value={addSymbol || availableToAdd[0]?.company.symbol}
              onChange={(e) => setAddSymbol(e.target.value)}
              aria-label="Add stock to watchlist"
              className="h-9 px-2.5 rounded-md bg-[#101820] border border-white/[0.1] font-mono text-xs text-[#F0F5FA]"
            >
              {availableToAdd.map((s) => (
                <option key={s.company.symbol} value={s.company.symbol}>
                  {s.company.symbol} — {s.company.company_name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="h-9 px-3.5 rounded-md bg-[#00D9FF] text-[#080D12] text-xs font-semibold hover:bg-[#00D9FF]/90 flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Symbol
            </button>
          </form>
        )}
      </div>

      {watchedStocks.length === 0 ? (
        <div className="panel-surface rounded-lg p-10 text-center space-y-2">
          <div className="text-sm font-medium text-[#F0F5FA]">Your Watchlist is Empty</div>
          <p className="text-xs text-[#8B9BAC]">
            Select any PSX symbol above or click Watchlist inside Stock Explorer / Technical Analysis to track companies here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {watchedStocks.map((st) => {
            const pos = st.percentChange >= 0;
            const sparkBars = st.bars.slice(-30);
            const minP = Math.min(...sparkBars.map((b) => b.close));
            const maxP = Math.max(...sparkBars.map((b) => b.close));
            const span = Math.max(0.01, maxP - minP);
            const pts = sparkBars
              .map((b, i) => {
                const x = (i / Math.max(1, sparkBars.length - 1)) * 120;
                const y = 32 - ((b.close - minP) / span) * 28;
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(' ');

            return (
              <div key={st.company.symbol} className="panel-surface rounded-lg p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectProfile(st.company.symbol)}
                      className="font-mono text-base font-bold text-[#00D9FF] hover:underline"
                    >
                      {st.company.symbol}
                    </button>
                    <div className="text-xs text-[#F0F5FA] truncate">
                      {st.company.company_name}
                    </div>
                    <div className="text-[11px] text-[#8B9BAC]">{st.company.sector}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleWatchlist(st.company.symbol)}
                    aria-label={`Remove ${st.company.symbol} from watchlist`}
                    className="p-1.5 rounded text-[#8B9BAC] hover:text-[#FF3158] hover:bg-white/[0.05]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="font-mono tabular-nums">
                    <div className="text-lg font-bold text-[#F0F5FA]">
                      {formatPkr(st.latestPrice)}
                    </div>
                    <div
                      className={`text-xs ${pos ? 'text-[#00FFA3]' : 'text-[#FF3158]'}`}
                    >
                      {pos ? '▲' : '▼'} {formatPct(st.percentChange)}
                    </div>
                  </div>

                  <svg width="120" height="36" viewBox="0 0 120 36" className="shrink-0">
                    <polyline
                      fill="none"
                      stroke={pos ? '#00FFA3' : '#FF3158'}
                      strokeWidth="1.75"
                      points={pts}
                    />
                  </svg>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.07] text-[11px] font-mono tabular-nums">
                  <div>
                    <div className="text-[#8B9BAC] font-sans">Volume</div>
                    <div className="text-[#F0F5FA]">{formatCompact(st.volume)}</div>
                  </div>
                  <div>
                    <div className="text-[#8B9BAC] font-sans">RSI 14</div>
                    <div className="text-[#F0F5FA]">{st.latestRsi14?.toFixed(1) ?? '—'}</div>
                  </div>
                  <div>
                    <div className="text-[#8B9BAC] font-sans">Signal</div>
                    <div className={`font-semibold ${getSignalTextColor(st.signal.classification)}`}>
                      {st.signal.score}/100
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className={`text-[11px] font-medium ${getSignalTextColor(st.signal.classification)}`}>
                    {st.signal.classification}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenTechnical(st.company.symbol)}
                    className="px-2.5 py-1.5 rounded bg-[#101820] border border-white/[0.1] hover:border-[#00D9FF]/40 text-[11px] text-[#00D9FF] flex items-center gap-1 whitespace-nowrap"
                  >
                    <BarChart3 className="w-3 h-3" />
                    Analyze
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
