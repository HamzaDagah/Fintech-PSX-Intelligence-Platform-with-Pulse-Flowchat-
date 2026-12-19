import { Menu, Search, User, X } from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { StockAnalytics } from '../types/market';
import { formatPct, formatPkr } from '../utils/marketProcessing';

interface TopBarProps {
  stocks: StockAnalytics[];
  datasetDate: string;
  isSimulationRunning: boolean;
  onSelectStock: (symbol: string) => void;
  onOpenMobileMenu: () => void;
  onOpenProfileModal: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  stocks,
  datasetDate,
  isSimulationRunning,
  onSelectStock,
  onOpenMobileMenu,
  onOpenProfileModal,
}) => {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return stocks
      .filter(
        (s) =>
          s.company.symbol.toLowerCase().includes(q) ||
          s.company.company_name.toLowerCase().includes(q) ||
          s.company.sector.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [query, stocks]);

  const handleChoose = (symbol: string) => {
    onSelectStock(symbol);
    setQuery('');
    setFocused(false);
    inputRef.current?.blur();
  };

  return (
    <header className="sticky top-0 z-30 h-14 bg-[#080D12]/95 backdrop-blur-md border-b border-white/[0.08] px-4 lg:px-6 flex items-center justify-between gap-4">
      {/* Left: Mobile Menu Trigger + Global Search */}
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-md text-[#8B9BAC] hover:text-[#F0F5FA] hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="lg:hidden font-display font-bold text-sm tracking-tight text-[#F0F5FA] whitespace-nowrap shrink-0">
          PSX PULSE
        </div>

        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8B9BAC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 160)}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matches.length > 0) {
                handleChoose(matches[0].company.symbol);
              } else if (e.key === 'Escape') {
                setQuery('');
                setFocused(false);
              }
            }}
            placeholder="Search PSX ticker, company, or sector..."
            aria-label="Global stock search"
            className="w-full h-9 pl-9 pr-8 rounded-md bg-[#101820] border border-white/[0.08] text-sm text-[#F0F5FA] placeholder-[#8B9BAC]/70 focus:outline-none focus:border-[#00D9FF]/60 transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8B9BAC] hover:text-[#F0F5FA]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {focused && query.trim().length > 0 && (
            <div className="absolute left-0 right-0 mt-1.5 rounded-md bg-[#151D29] border border-white/[0.12] shadow-2xl overflow-hidden z-50">
              {matches.length === 0 ? (
                <div className="px-3.5 py-3 text-xs text-[#8B9BAC]">
                  No PSX equity matched &ldquo;{query}&rdquo;.
                </div>
              ) : (
                <ul className="divide-y divide-white/[0.06] max-h-72 overflow-y-auto">
                  {matches.map((stock) => {
                    const pos = stock.percentChange >= 0;
                    return (
                      <li key={stock.company.symbol}>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleChoose(stock.company.symbol);
                          }}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.04] text-left transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-[#00D9FF]">
                                {stock.company.symbol}
                              </span>
                              <span className="text-xs text-[#F0F5FA] truncate">
                                {stock.company.company_name}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#8B9BAC] truncate">
                              {stock.company.sector}
                            </div>
                          </div>
                          <div className="text-right shrink-0 font-mono tabular-nums">
                            <div className="text-xs text-[#F0F5FA]">
                              {formatPkr(stock.latestPrice)}
                            </div>
                            <div
                              className={`text-[11px] ${
                                pos ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                              }`}
                            >
                              {pos ? '▲' : '▼'} {formatPct(stock.percentChange)}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: Clean unboxed Market Context + Demo Profile */}
      <div className="flex items-center gap-4 shrink-0">
        <div className="hidden md:flex items-center gap-2 text-xs text-[#8B9BAC] tabular-nums whitespace-nowrap">
          <span className="text-[#F0F5FA] font-medium">PSX Reference</span>
          <span aria-hidden="true">·</span>
          <span>Session {datasetDate}</span>
          <span aria-hidden="true">·</span>
          <span className={isSimulationRunning ? 'text-[#00D9FF]' : 'text-[#8B9BAC]'}>
            {isSimulationRunning ? 'Demo Sim Active' : 'Historical Mode'}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenProfileModal}
          className="h-9 px-3 rounded-md bg-[#101820] border border-white/[0.08] hover:border-[#00D9FF]/40 text-xs font-medium text-[#F0F5FA] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF]"
        >
          <User className="w-3.5 h-3.5 text-[#00D9FF]" />
          <span className="hidden sm:inline">Student Demo</span>
        </button>
      </div>
    </header>
  );
};
