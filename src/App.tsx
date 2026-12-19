import { X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { MarketOverview } from './components/MarketOverview';
import { PortfolioTracker } from './components/PortfolioTracker';
import { PulseFlowTerminal } from './components/PulseFlowTerminal';
import { Sidebar } from './components/Sidebar';
import { StockExplorer } from './components/StockExplorer';
import { StockScreener } from './components/StockScreener';
import { TechnicalAnalysis } from './components/TechnicalAnalysis';
import { TopBar } from './components/TopBar';
import { WatchlistView } from './components/WatchlistView';
import {
  NavigationSection,
  OhlcvBar,
  OrderBookSnapshot,
  PortfolioHolding,
  StockAnalytics,
} from './types/market';
import {
  aggregateSectorActivity,
  buildStockAnalytics,
  generateOrderBookSnapshot,
  initializeMarketDataset,
  tickOrderBook,
} from './utils/marketProcessing';

const WATCHLIST_STORAGE_KEY = 'psx_pulse_watchlist_v1';
const PORTFOLIO_STORAGE_KEY = 'psx_pulse_portfolio_v1';

const DEFAULT_WATCHLIST = ['OGDC', 'HBL', 'LUCK', 'FFC', 'SYS'];

function createDefaultPortfolio(stocks: StockAnalytics[]): PortfolioHolding[] {
  const findPrice = (sym: string, fallback: number) => {
    const st = stocks.find((s) => s.company.symbol === sym);
    if (!st) return fallback;
    const bar = st.bars[Math.max(0, st.bars.length - 45)];
    return bar ? Math.round(bar.close * 100) / 100 : st.latestPrice;
  };
  return [
    {
      id: 'demo-1',
      symbol: 'OGDC',
      purchasePrice: findPrice('OGDC', 160),
      quantity: 500,
      purchaseDate: '2026-10-15',
    },
    {
      id: 'demo-2',
      symbol: 'HBL',
      purchasePrice: findPrice('HBL', 142),
      quantity: 450,
      purchaseDate: '2026-10-22',
    },
    {
      id: 'demo-3',
      symbol: 'FFC',
      purchasePrice: findPrice('FFC', 225),
      quantity: 300,
      purchaseDate: '2026-11-04',
    },
    {
      id: 'demo-4',
      symbol: 'SYS',
      purchasePrice: findPrice('SYS', 460),
      quantity: 120,
      purchaseDate: '2026-11-12',
    },
  ];
}

export default function App() {
  const initialData = useMemo(() => initializeMarketDataset(), []);

  const [stocks, setStocks] = useState<StockAnalytics[]>(initialData.stocks);
  const [activeSection, setActiveSection] = useState<NavigationSection>('overview');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('OGDC');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Watchlist persisted in localStorage
  const [watchlist, setWatchlist] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage read error
    }
    return DEFAULT_WATCHLIST;
  });

  useEffect(() => {
    try {
      localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(watchlist));
    } catch {
      // ignore storage write error
    }
  }, [watchlist]);

  // Simulated Portfolio persisted in localStorage
  const [portfolio, setPortfolio] = useState<PortfolioHolding[]>(() => {
    try {
      const raw = localStorage.getItem(PORTFOLIO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage read error
    }
    return createDefaultPortfolio(initialData.stocks);
  });

  useEffect(() => {
    try {
      localStorage.setItem(PORTFOLIO_STORAGE_KEY, JSON.stringify(portfolio));
    } catch {
      // ignore storage write error
    }
  }, [portfolio]);

  const sectors = useMemo(() => aggregateSectorActivity(stocks), [stocks]);

  const selectedStock = useMemo(
    () => stocks.find((s) => s.company.symbol === selectedSymbol) ?? stocks[0],
    [stocks, selectedSymbol]
  );

  // Simulated Live Flow & Order Book state
  const [isSimRunning, setIsSimRunning] = useState<boolean>(true);
  const [orderBook, setOrderBook] = useState<OrderBookSnapshot>(() =>
    generateOrderBookSnapshot(selectedStock.company.symbol, selectedStock.latestPrice)
  );
  const [simTickPulseMap, setSimTickPulseMap] = useState<
    Record<string, { deltaPct: number; unusual: boolean }>
  >({});

  // Re-seed order book whenever selected stock changes
  useEffect(() => {
    setOrderBook(generateOrderBookSnapshot(selectedStock.company.symbol, selectedStock.latestPrice));
  }, [selectedStock.company.symbol, selectedStock.latestPrice]);

  // Periodic simulated ticks for Pulse Flow & Order Book
  useEffect(() => {
    if (!isSimRunning) return;
    const timer = window.setInterval(() => {
      setOrderBook((prev) => tickOrderBook(prev));

      setSimTickPulseMap((prev) => {
        const next = { ...prev };
        // Update 4 random symbols per tick
        for (let i = 0; i < 4; i++) {
          const idx = Math.floor(Math.random() * stocks.length);
          const sym = stocks[idx].company.symbol;
          const prevDelta = next[sym]?.deltaPct ?? 0;
          const nudge = (Math.random() - 0.49) * 0.24;
          const clamped = Math.max(-1.6, Math.min(1.6, prevDelta + nudge));
          next[sym] = {
            deltaPct: Math.round(clamped * 100) / 100,
            unusual: Math.abs(nudge) > 0.1 || stocks[idx].volumeRatio >= 1.45,
          };
        }
        return next;
      });
    }, 1800);

    return () => window.clearInterval(timer);
  }, [isSimRunning, stocks]);

  // Handlers
  const handleSelectProfile = (symbol: string) => {
    setSelectedSymbol(symbol);
    setActiveSection('explorer');
  };

  const handleOpenTechnical = (symbol: string) => {
    setSelectedSymbol(symbol);
    setActiveSection('technical');
  };

  const handleToggleWatchlist = (symbol: string) => {
    setWatchlist((prev) =>
      prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [...prev, symbol]
    );
  };

  const handleAddHolding = (
    symbol: string,
    purchasePrice: number,
    quantity: number,
    purchaseDate: string
  ) => {
    setPortfolio((prev) => [
      {
        id: `pos-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        symbol,
        purchasePrice,
        quantity,
        purchaseDate,
      },
      ...prev,
    ]);
  };

  const handleRemoveHolding = (id: string) => {
    setPortfolio((prev) => prev.filter((h) => h.id !== id));
  };

  const handleResetDemoPortfolio = () => {
    setPortfolio(createDefaultPortfolio(stocks));
  };

  const handleImportCustomCsv = (symbol: string, bars: OhlcvBar[]) => {
    setStocks((prev) =>
      prev.map((st) =>
        st.company.symbol === symbol ? buildStockAnalytics(st.company, bars, true) : st
      )
    );
    setSelectedSymbol(symbol);
  };

  return (
    <div className="min-h-screen bg-[#080D12] text-[#F0F5FA] flex">
      <Sidebar
        activeSection={activeSection}
        onNavigate={setActiveSection}
        watchlistCount={watchlist.length}
        portfolioCount={portfolio.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          stocks={stocks}
          datasetDate={initialData.datasetDate}
          isSimulationRunning={isSimRunning && activeSection === 'pulse-flow'}
          onSelectStock={handleSelectProfile}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenProfileModal={() => setProfileModalOpen(true)}
        />

        <main className="flex-1 terminal-grid-bg p-4 lg:p-6">
          <div className="max-w-[1440px] mx-auto">
            {activeSection === 'overview' && (
              <MarketOverview
                stocks={stocks}
                indices={initialData.indices}
                sectors={sectors}
                datasetDate={initialData.datasetDate}
                onSelectStock={handleSelectProfile}
                onNavigate={setActiveSection}
              />
            )}

            {activeSection === 'explorer' && (
              <StockExplorer
                stocks={stocks}
                selectedSymbol={selectedSymbol}
                watchlist={watchlist}
                onSelectSymbol={setSelectedSymbol}
                onOpenTechnical={handleOpenTechnical}
                onToggleWatchlist={handleToggleWatchlist}
                onQuickAddPortfolio={handleAddHolding}
                onImportCustomCsv={handleImportCustomCsv}
              />
            )}

            {activeSection === 'technical' && (
              <TechnicalAnalysis
                stocks={stocks}
                selectedSymbol={selectedSymbol}
                watchlist={watchlist}
                onSelectSymbol={setSelectedSymbol}
                onToggleWatchlist={handleToggleWatchlist}
              />
            )}

            {activeSection === 'pulse-flow' && (
              <PulseFlowTerminal
                stocks={stocks}
                sectors={sectors}
                selectedSymbol={selectedSymbol}
                orderBook={orderBook}
                isSimRunning={isSimRunning}
                simTickPulseMap={simTickPulseMap}
                onToggleSimulation={() => setIsSimRunning((v) => !v)}
                onSelectSymbol={setSelectedSymbol}
                onOpenTechnical={handleOpenTechnical}
              />
            )}

            {activeSection === 'screener' && (
              <StockScreener
                stocks={stocks}
                onSelectStock={handleSelectProfile}
                onOpenTechnical={handleOpenTechnical}
              />
            )}

            {activeSection === 'portfolio' && (
              <PortfolioTracker
                stocks={stocks}
                holdings={portfolio}
                onAddHolding={handleAddHolding}
                onRemoveHolding={handleRemoveHolding}
                onResetDemoPortfolio={handleResetDemoPortfolio}
                onOpenTechnical={handleOpenTechnical}
              />
            )}

            {activeSection === 'watchlist' && (
              <WatchlistView
                stocks={stocks}
                watchlist={watchlist}
                onToggleWatchlist={handleToggleWatchlist}
                onSelectProfile={handleSelectProfile}
                onOpenTechnical={handleOpenTechnical}
              />
            )}
          </div>
        </main>
      </div>

      {/* Student Demo Profile & Data Methodology Modal */}
      {profileModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="panel-surface rounded-lg max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#F0F5FA]">
                  PSX PULSE · Academic Demo Profile
                </h2>
                <p className="text-xs text-[#8B9BAC]">
                  Data Provenance &amp; Calculation Methodology
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="text-[#8B9BAC] hover:text-[#F0F5FA]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-[#8B9BAC] leading-relaxed">
              <div className="secondary-surface rounded-md p-3 space-y-1">
                <div className="text-[#F0F5FA] font-semibold">1. Historical Reference Dataset</div>
                <p>
                  Includes 32 representative PSX-listed companies across 10 sectors ({initialData.datasetDate} reference close) plus 5-year KSE-100, KSE-30, and KSE All Share index series. You can import official PSX CSV files via Stock Explorer.
                </p>
              </div>

              <div className="secondary-surface rounded-md p-3 space-y-1">
                <div className="text-[#F0F5FA] font-semibold">2. Deterministic Technical Math</div>
                <p>
                  SMA (20/50/200), EMA (12/26), Wilder RSI (14), MACD (12,26,9), Bollinger Bands (20,2), Wilder ATR (14), OBV, Rolling VWAP, Support/Resistance pivot clusters, and Order Block heuristics are calculated strictly from OHLCV series.
                </p>
              </div>

              <div className="secondary-surface rounded-md p-3 space-y-1">
                <div className="text-[#F0F5FA] font-semibold">3. Simulated Streams &amp; Local Storage</div>
                <p>
                  Order Book depth and Pulse Flow live ticks are clearly labeled DEMO / SIMULATED DATA. Your Watchlist ({watchlist.length} symbols) and Simulated Portfolio ({portfolio.length} positions) persist in browser local storage without requiring paid APIs or logins.
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="px-4 py-2 rounded-md bg-[#00D9FF] text-[#080D12] text-xs font-semibold hover:bg-[#00D9FF]/90"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
