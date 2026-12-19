import {
  AreaSeries,
  ColorType,
  LineSeries,
  Time,
  createChart,
} from 'lightweight-charts';
import {
  BarChart3,
  Briefcase,
  GitCompare,
  Search,
  Star,
  Upload,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { parsePsxCsvDataset } from '../data/psxHistoricalGenerator';
import { OhlcvBar, PsxSector, StockAnalytics } from '../types/market';
import {
  ALL_PSX_SECTORS,
  formatCompact,
  formatPct,
  formatPkr,
  getSignalTextColor,
} from '../utils/marketProcessing';

interface StockExplorerProps {
  stocks: StockAnalytics[];
  selectedSymbol: string;
  watchlist: string[];
  onSelectSymbol: (symbol: string) => void;
  onOpenTechnical: (symbol: string) => void;
  onToggleWatchlist: (symbol: string) => void;
  onQuickAddPortfolio: (symbol: string, purchasePrice: number, quantity: number, purchaseDate: string) => void;
  onImportCustomCsv: (symbol: string, bars: OhlcvBar[]) => void;
}

export const StockExplorer: React.FC<StockExplorerProps> = ({
  stocks,
  selectedSymbol,
  watchlist,
  onSelectSymbol,
  onOpenTechnical,
  onToggleWatchlist,
  onQuickAddPortfolio,
  onImportCustomCsv,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sectorFilter, setSectorFilter] = useState<'ALL' | PsxSector>('ALL');
  const [compareSymbol, setCompareSymbol] = useState<string>('');
  const [showCompare, setShowCompare] = useState(false);
  const [showPortfolioAdd, setShowPortfolioAdd] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);

  // Portfolio quick add state
  const selectedStock = useMemo(
    () => stocks.find((s) => s.company.symbol === selectedSymbol) ?? stocks[0],
    [stocks, selectedSymbol]
  );

  const [pfQty, setPfQty] = useState('100');
  const [pfPrice, setPfPrice] = useState(selectedStock.latestPrice.toFixed(2));
  const [pfDate, setPfDate] = useState(selectedStock.lastDate);
  const [pfFeedback, setPfFeedback] = useState<string | null>(null);

  // CSV Import state
  const [csvTargetSymbol, setCsvTargetSymbol] = useState(selectedStock.company.symbol);
  const [csvText, setCsvText] = useState('');
  const [csvStatus, setCsvStatus] = useState<string | null>(null);

  useEffect(() => {
    setPfPrice(selectedStock.latestPrice.toFixed(2));
    setPfDate(selectedStock.lastDate);
    setCsvTargetSymbol(selectedStock.company.symbol);
    setPfFeedback(null);
  }, [selectedStock]);

  const filteredStocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stocks.filter((s) => {
      const matchesSector = sectorFilter === 'ALL' || s.company.sector === sectorFilter;
      const matchesQuery =
        !q ||
        s.company.symbol.toLowerCase().includes(q) ||
        s.company.company_name.toLowerCase().includes(q) ||
        s.company.sector.toLowerCase().includes(q);
      return matchesSector && matchesQuery;
    });
  }, [stocks, searchQuery, sectorFilter]);

  const compareStock = useMemo(() => {
    if (!showCompare) return null;
    const target = compareSymbol || stocks.find((s) => s.company.symbol !== selectedStock.company.symbol)?.company.symbol;
    return stocks.find((s) => s.company.symbol === target) ?? null;
  }, [showCompare, compareSymbol, stocks, selectedStock]);

  // Mini Profile Price / Comparison Chart
  const chartContainerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: '#101820' },
        textColor: '#8B9BAC',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.04)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.04)' },
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.08)',
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.08)',
      },
      height: 240,
    });

    const slice = selectedStock.bars.slice(-130);

    if (showCompare && compareStock) {
      // Normalized % return comparison over last 130 sessions
      const compMap = new Map(compareStock.bars.map((b) => [b.date, b.close]));
      const baseA = slice[0]?.close || 1;
      const firstMatch = slice.find((b) => compMap.has(b.date));
      const baseB = firstMatch ? compMap.get(firstMatch.date)! : compareStock.bars[0]?.close || 1;

      const s1 = chart.addSeries(LineSeries, {
        color: '#00D9FF',
        lineWidth: 2,
        title: `${selectedStock.company.symbol} (%)`,
      });
      s1.setData(
        slice.map((b) => ({
          time: b.date as Time,
          value: Math.round(((b.close - baseA) / baseA) * 10000) / 100,
        }))
      );

      const s2 = chart.addSeries(LineSeries, {
        color: '#A855F7',
        lineWidth: 2,
        title: `${compareStock.company.symbol} (%)`,
      });
      s2.setData(
        slice
          .filter((b) => compMap.has(b.date))
          .map((b) => ({
            time: b.date as Time,
            value: Math.round((((compMap.get(b.date)! - baseB) / baseB) * 100) * 100) / 100,
          }))
      );
    } else {
      const pos = selectedStock.percentChange >= 0;
      const area = chart.addSeries(AreaSeries, {
        lineColor: pos ? '#00FFA3' : '#FF3158',
        topColor: pos ? 'rgba(0, 255, 163, 0.25)' : 'rgba(255, 49, 88, 0.25)',
        bottomColor: pos ? 'rgba(0, 255, 163, 0.01)' : 'rgba(255, 49, 88, 0.01)',
        lineWidth: 2,
      });
      area.setData(slice.map((b) => ({ time: b.date as Time, value: b.close })));
    }

    chart.timeScale().fitContent();
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        chart.applyOptions({ width: Math.floor(entry.contentRect.width) });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [selectedStock, showCompare, compareStock]);

  const inWatchlist = watchlist.includes(selectedStock.company.symbol);
  const pos = selectedStock.percentChange >= 0;
  const range52Pos =
    selectedStock.high52W > selectedStock.low52W
      ? ((selectedStock.latestPrice - selectedStock.low52W) /
          (selectedStock.high52W - selectedStock.low52W)) *
        100
      : 50;

  const handlePortfolioSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(pfQty);
    const price = Number(pfPrice);
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) {
      setPfFeedback('Enter valid positive quantity and price.');
      return;
    }
    onQuickAddPortfolio(selectedStock.company.symbol, price, qty, pfDate);
    setPfFeedback(`Added ${qty} shares of ${selectedStock.company.symbol} to Simulated Portfolio.`);
    setTimeout(() => {
      setShowPortfolioAdd(false);
      setPfFeedback(null);
    }, 1500);
  };

  const handleCsvImport = () => {
    const res = parsePsxCsvDataset(csvTargetSymbol, csvText);
    if (res.error) {
      setCsvStatus(res.error);
      return;
    }
    onImportCustomCsv(csvTargetSymbol, res.bars);
    setCsvStatus(
      `Imported ${res.bars.length} clean sessions for ${csvTargetSymbol} (${res.rejectedRows} invalid rows skipped). Indicators recalculated.`
    );
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#F0F5FA]">
            PSX Stock Explorer
          </h1>
          <p className="text-sm text-[#8B9BAC] mt-1">
            Searchable directory of PSX equities, company fundamentals, peer comparison, and custom CSV ingestion
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCsvStatus(null);
            setShowCsvModal(true);
          }}
          className="px-3.5 py-2 rounded-md bg-[#101820] border border-white/[0.1] hover:border-[#00D9FF]/50 text-xs font-medium text-[#F0F5FA] flex items-center gap-2 whitespace-nowrap self-start sm:self-auto"
        >
          <Upload className="w-3.5 h-3.5 text-[#00D9FF]" />
          Import Historical CSV
        </button>
      </div>

      {/* Main Split: Directory List (left) + Selected Company Profile (right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Directory */}
        <div className="xl:col-span-5 panel-surface rounded-lg overflow-hidden">
          <div className="p-4 border-b border-white/[0.07] space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#8B9BAC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by ticker, company, or sector..."
                className="w-full h-9 pl-9 pr-3 rounded-md bg-[#101820] border border-white/[0.08] text-xs text-[#F0F5FA] placeholder-[#8B9BAC]/70 focus:outline-none focus:border-[#00D9FF]/60"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSectorFilter('ALL')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                  sectorFilter === 'ALL'
                    ? 'bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/40'
                    : 'bg-[#101820] text-[#8B9BAC] border border-white/[0.06] hover:text-[#F0F5FA]'
                }`}
              >
                All ({stocks.length})
              </button>
              {ALL_PSX_SECTORS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setSectorFilter(sec)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                    sectorFilter === sec
                      ? 'bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/40'
                      : 'bg-[#101820] text-[#8B9BAC] border border-white/[0.06] hover:text-[#F0F5FA]'
                  }`}
                >
                  {sec}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[640px] overflow-y-auto divide-y divide-white/[0.05]">
            {filteredStocks.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#8B9BAC]">
                No companies matched your filter criteria.
              </div>
            ) : (
              filteredStocks.map((stock) => {
                const isSelected = stock.company.symbol === selectedStock.company.symbol;
                const isUp = stock.percentChange >= 0;
                return (
                  <button
                    key={stock.company.symbol}
                    type="button"
                    onClick={() => onSelectSymbol(stock.company.symbol)}
                    className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#00D9FF]/10 border-l-0'
                        : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-xs font-semibold ${
                            isSelected ? 'text-[#00D9FF]' : 'text-[#F0F5FA]'
                          }`}
                        >
                          {stock.company.symbol}
                        </span>
                        <span className="text-[11px] text-[#8B9BAC] truncate">
                          {stock.company.sector}
                        </span>
                      </div>
                      <div className="text-xs text-[#8B9BAC] truncate mt-0.5">
                        {stock.company.company_name}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-xs text-[#F0F5FA]">
                        {formatPkr(stock.latestPrice)}
                      </div>
                      <div
                        className={`text-[11px] ${
                          isUp ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                        }`}
                      >
                        {isUp ? '▲' : '▼'} {formatPct(stock.percentChange)}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detailed Company Profile */}
        <div className="xl:col-span-7 panel-surface rounded-lg p-5 space-y-5">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-white/[0.07] pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#8B9BAC]">
                <span className="font-mono text-sm font-bold text-[#00D9FF]">
                  {selectedStock.company.symbol}
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedStock.company.sector}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {selectedStock.isCustomImported ? 'Custom Imported CSV' : 'PSX Reference'} ({selectedStock.lastDate})
                </span>
              </div>
              <h2 className="font-display text-xl font-bold text-[#F0F5FA] mt-1">
                {selectedStock.company.company_name}
              </h2>
              <p className="text-xs text-[#8B9BAC] mt-1.5 leading-relaxed max-w-2xl">
                {selectedStock.company.summary}
              </p>
            </div>

            <div className="sm:text-right shrink-0 font-mono tabular-nums">
              <div className="text-2xl font-bold text-[#F0F5FA]">
                {formatPkr(selectedStock.latestPrice)}
              </div>
              <div
                className={`text-sm font-medium mt-0.5 ${
                  pos ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                }`}
              >
                {pos ? '▲' : '▼'} {pos ? '+' : ''}
                {selectedStock.absoluteChange.toFixed(2)} ({formatPct(selectedStock.percentChange)})
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenTechnical(selectedStock.company.symbol)}
              className="px-3.5 py-2 rounded-md bg-[#00D9FF] text-[#080D12] text-xs font-semibold hover:bg-[#00D9FF]/90 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Open Technical Analysis
            </button>

            <button
              type="button"
              onClick={() => onToggleWatchlist(selectedStock.company.symbol)}
              className={`px-3.5 py-2 rounded-md text-xs font-medium border transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                inWatchlist
                  ? 'bg-[#00FFA3]/12 border-[#00FFA3]/40 text-[#00FFA3]'
                  : 'bg-[#101820] border-white/[0.1] text-[#F0F5FA] hover:border-[#00D9FF]/40'
              }`}
            >
              <Star className="w-3.5 h-3.5" />
              {inWatchlist ? 'In Watchlist' : 'Add to Watchlist'}
            </button>

            <button
              type="button"
              onClick={() => setShowPortfolioAdd((v) => !v)}
              className="px-3.5 py-2 rounded-md bg-[#101820] border border-white/[0.1] hover:border-[#00D9FF]/40 text-xs font-medium text-[#F0F5FA] flex items-center gap-1.5 whitespace-nowrap"
            >
              <Briefcase className="w-3.5 h-3.5 text-[#00FFA3]" />
              Add to Simulated Portfolio
            </button>

            <button
              type="button"
              onClick={() => {
                if (!compareSymbol) {
                  const fallback = stocks.find(
                    (s) =>
                      s.company.symbol !== selectedStock.company.symbol &&
                      s.company.sector === selectedStock.company.sector
                  ) ?? stocks.find((s) => s.company.symbol !== selectedStock.company.symbol);
                  if (fallback) setCompareSymbol(fallback.company.symbol);
                }
                setShowCompare((v) => !v);
              }}
              className={`px-3.5 py-2 rounded-md text-xs font-medium border transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                showCompare
                  ? 'bg-[#A855F7]/15 border-[#A855F7]/50 text-[#A855F7]'
                  : 'bg-[#101820] border-white/[0.1] text-[#F0F5FA] hover:border-[#A855F7]/40'
              }`}
            >
              <GitCompare className="w-3.5 h-3.5" />
              {showCompare ? 'Hide Peer Comparison' : 'Compare With Another Stock'}
            </button>
          </div>

          {/* Inline Simulated Portfolio Quick Add */}
          {showPortfolioAdd && (
            <form
              onSubmit={handlePortfolioSubmit}
              className="p-4 rounded-md bg-[#101820] border border-[#00FFA3]/30 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-[#F0F5FA]">
                  Add {selectedStock.company.symbol} to Simulated Portfolio
                </div>
                <button
                  type="button"
                  onClick={() => setShowPortfolioAdd(false)}
                  className="text-[#8B9BAC] hover:text-[#F0F5FA]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block text-[11px] text-[#8B9BAC]">
                  Purchase Price (PKR)
                  <input
                    type="number"
                    step="0.01"
                    value={pfPrice}
                    onChange={(e) => setPfPrice(e.target.value)}
                    className="mt-1 w-full h-8 px-2.5 rounded bg-[#151D29] border border-white/[0.1] font-mono text-xs text-[#F0F5FA]"
                  />
                </label>
                <label className="block text-[11px] text-[#8B9BAC]">
                  Quantity (Shares)
                  <input
                    type="number"
                    min="1"
                    value={pfQty}
                    onChange={(e) => setPfQty(e.target.value)}
                    className="mt-1 w-full h-8 px-2.5 rounded bg-[#151D29] border border-white/[0.1] font-mono text-xs text-[#F0F5FA]"
                  />
                </label>
                <label className="block text-[11px] text-[#8B9BAC]">
                  Purchase Date
                  <input
                    type="date"
                    value={pfDate}
                    onChange={(e) => setPfDate(e.target.value)}
                    className="mt-1 w-full h-8 px-2.5 rounded bg-[#151D29] border border-white/[0.1] font-mono text-xs text-[#F0F5FA]"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-[#00FFA3]">{pfFeedback ?? ''}</span>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded bg-[#00FFA3] text-[#080D12] text-xs font-semibold hover:bg-[#00FFA3]/90"
                >
                  Confirm Holding
                </button>
              </div>
            </form>
          )}

          {/* Compare Selector */}
          {showCompare && (
            <div className="p-3 rounded-md bg-[#101820] border border-[#A855F7]/30 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#F0F5FA]">
                Normalized 6M Return Comparison:{' '}
                <span className="font-mono text-[#00D9FF]">{selectedStock.company.symbol}</span> vs{' '}
                <span className="font-mono text-[#A855F7]">
                  {compareStock?.company.symbol ?? '—'}
                </span>
              </div>
              <select
                value={compareStock?.company.symbol ?? ''}
                onChange={(e) => setCompareSymbol(e.target.value)}
                aria-label="Select peer stock to compare"
                className="h-8 px-2.5 rounded bg-[#151D29] border border-white/[0.1] text-xs font-mono text-[#F0F5FA]"
              >
                {stocks
                  .filter((s) => s.company.symbol !== selectedStock.company.symbol)
                  .map((s) => (
                    <option key={s.company.symbol} value={s.company.symbol}>
                      {s.company.symbol} — {s.company.company_name}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {/* Chart Container */}
          <div
            ref={chartContainerRef}
            className="w-full rounded-md overflow-hidden border border-white/[0.06]"
          />

          {/* Key Session & Fundamental Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {[
              { label: 'Open', value: formatPkr(selectedStock.open) },
              { label: 'Session High', value: formatPkr(selectedStock.high) },
              { label: 'Session Low', value: formatPkr(selectedStock.low) },
              { label: 'Previous Close', value: formatPkr(selectedStock.previousClose) },
              { label: 'Trading Volume', value: `${formatCompact(selectedStock.volume)} sh` },
              { label: 'Traded Value', value: `PKR ${formatCompact(selectedStock.tradedValue)}` },
              {
                label: 'Market Cap',
                value: `PKR ${(selectedStock.marketCapMillions / 1000).toFixed(2)}B`,
              },
              {
                label: 'Technical Signal',
                value: `${selectedStock.signal.classification} (${selectedStock.signal.score})`,
                customClass: getSignalTextColor(selectedStock.signal.classification),
              },
            ].map((item) => (
              <div key={item.label} className="secondary-surface rounded-md p-3">
                <div className="text-[11px] text-[#8B9BAC]">{item.label}</div>
                <div
                  className={`font-mono text-xs font-semibold tabular-nums mt-1 ${
                    item.customClass ?? 'text-[#F0F5FA]'
                  }`}
                >
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          {/* 52-Week Range Bar */}
          <div className="secondary-surface rounded-md p-3.5">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="text-[#8B9BAC]">52-Week Price Range</span>
              <span className="font-mono tabular-nums text-[#F0F5FA]">
                {formatPkr(selectedStock.low52W)} — {formatPkr(selectedStock.high52W)}
              </span>
            </div>
            <div className="relative h-2 rounded-full bg-[#080D12] border border-white/[0.06]">
              <div
                className="absolute top-0 bottom-0 left-0 rounded-full bg-gradient-to-r from-[#FF3158] via-[#00D9FF] to-[#00FFA3]"
                style={{ width: `${Math.min(100, Math.max(4, range52Pos))}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* CSV Historical Dataset Importer Modal */}
      {showCsvModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="panel-surface rounded-lg max-w-xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-[#F0F5FA]">
                  Import PSX Historical OHLCV CSV
                </h3>
                <p className="text-xs text-[#8B9BAC] mt-0.5">
                  Cleans, validates, deduplicates, and recalculates all technical indicators client-side.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCsvModal(false)}
                className="text-[#8B9BAC] hover:text-[#F0F5FA]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs text-[#8B9BAC]">
                Target PSX Symbol
                <select
                  value={csvTargetSymbol}
                  onChange={(e) => setCsvTargetSymbol(e.target.value)}
                  className="mt-1 w-full h-9 px-2.5 rounded bg-[#101820] border border-white/[0.1] font-mono text-xs text-[#F0F5FA]"
                >
                  {stocks.map((s) => (
                    <option key={s.company.symbol} value={s.company.symbol}>
                      {s.company.symbol} — {s.company.company_name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs text-[#8B9BAC]">
                Upload .CSV File
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileUpload}
                  className="mt-1 w-full text-xs text-[#8B9BAC] file:mr-2 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-[#101820] file:text-[#00D9FF] file:text-xs"
                />
              </label>
            </div>

            <label className="block text-xs text-[#8B9BAC]">
              Or Paste CSV Rows (Headers: Date, Open, High, Low, Close, Volume)
              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={'Date,Open,High,Low,Close,Volume\n2026-11-01,150.0,154.2,149.1,153.5,4200000'}
                className="mt-1 w-full p-2.5 rounded bg-[#101820] border border-white/[0.1] font-mono text-[11px] text-[#F0F5FA] focus:outline-none focus:border-[#00D9FF]/60"
              />
            </label>

            {csvStatus && (
              <div className="p-2.5 rounded bg-[#101820] border border-[#00D9FF]/30 text-xs text-[#00D9FF]">
                {csvStatus}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCsvModal(false)}
                className="px-3.5 py-2 rounded text-xs text-[#8B9BAC] hover:text-[#F0F5FA]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleCsvImport}
                className="px-4 py-2 rounded bg-[#00D9FF] text-[#080D12] text-xs font-semibold hover:bg-[#00D9FF]/90"
              >
                Validate &amp; Apply Dataset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
