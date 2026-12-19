import { ArrowUpDown, Download, RotateCcw } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { PsxSector, SignalClassification, StockAnalytics } from '../types/market';
import {
  ALL_PSX_SECTORS,
  formatCompact,
  formatPct,
  formatPkr,
  getSignalTextColor,
} from '../utils/marketProcessing';

interface StockScreenerProps {
  stocks: StockAnalytics[];
  onSelectStock: (symbol: string) => void;
  onOpenTechnical: (symbol: string) => void;
}

type PresetKey =
  | 'all'
  | 'gainers'
  | 'losers'
  | 'high-volume'
  | 'unusual-volume'
  | 'bullish'
  | 'bearish'
  | 'oversold'
  | 'overbought';

type SortField = 'symbol' | 'price' | 'pct' | 'volume' | 'value' | 'rsi' | 'score';

export const StockScreener: React.FC<StockScreenerProps> = ({
  stocks,
  onSelectStock,
  onOpenTechnical,
}) => {
  const [preset, setPreset] = useState<PresetKey>('all');
  const [sector, setSector] = useState<'ALL' | PsxSector>('ALL');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minPct, setMinPct] = useState('');
  const [minVolumeMillions, setMinVolumeMillions] = useState('');
  const [minValueMillions, setMinValueMillions] = useState('');
  const [rsiFilter, setRsiFilter] = useState<'any' | 'oversold' | 'neutral' | 'overbought'>('any');
  const [macdFilter, setMacdFilter] = useState<'any' | 'bullish' | 'bearish'>('any');
  const [sma50Filter, setSma50Filter] = useState<'any' | 'above' | 'below'>('any');
  const [sma200Filter, setSma200Filter] = useState<'any' | 'above' | 'below'>('any');
  const [signalFilter, setSignalFilter] = useState<'ANY' | SignalClassification>('ANY');

  const [sortField, setSortField] = useState<SortField>('score');
  const [sortAsc, setSortAsc] = useState(false);

  const resetAllFilters = () => {
    setPreset('all');
    setSector('ALL');
    setMinPrice('');
    setMaxPrice('');
    setMinPct('');
    setMinVolumeMillions('');
    setMinValueMillions('');
    setRsiFilter('any');
    setMacdFilter('any');
    setSma50Filter('any');
    setSma200Filter('any');
    setSignalFilter('ANY');
  };

  const applyPreset = (key: PresetKey) => {
    resetAllFilters();
    setPreset(key);
    if (key === 'gainers') {
      setSortField('pct');
      setSortAsc(false);
    } else if (key === 'losers') {
      setSortField('pct');
      setSortAsc(true);
    } else if (key === 'high-volume') {
      setSortField('volume');
      setSortAsc(false);
    } else if (key === 'oversold') {
      setRsiFilter('oversold');
      setSortField('rsi');
      setSortAsc(true);
    } else if (key === 'overbought') {
      setRsiFilter('overbought');
      setSortField('rsi');
      setSortAsc(false);
    } else if (key === 'bullish') {
      setSortField('score');
      setSortAsc(false);
    } else if (key === 'bearish') {
      setSortField('score');
      setSortAsc(true);
    }
  };

  const filtered = useMemo(() => {
    const res = stocks.filter((st) => {
      if (sector !== 'ALL' && st.company.sector !== sector) return false;
      if (minPrice !== '' && st.latestPrice < Number(minPrice)) return false;
      if (maxPrice !== '' && st.latestPrice > Number(maxPrice)) return false;
      if (minPct !== '' && st.percentChange < Number(minPct)) return false;
      if (minVolumeMillions !== '' && st.volume < Number(minVolumeMillions) * 1e6) return false;
      if (minValueMillions !== '' && st.tradedValue < Number(minValueMillions) * 1e6) return false;

      if (rsiFilter === 'oversold' && (st.latestRsi14 === null || st.latestRsi14 >= 35)) return false;
      if (
        rsiFilter === 'neutral' &&
        (st.latestRsi14 === null || st.latestRsi14 < 35 || st.latestRsi14 > 65)
      ) {
        return false;
      }
      if (rsiFilter === 'overbought' && (st.latestRsi14 === null || st.latestRsi14 <= 65)) return false;

      if (
        macdFilter === 'bullish' &&
        (st.latestMacd === null || st.latestMacdSignal === null || st.latestMacd <= st.latestMacdSignal)
      ) {
        return false;
      }
      if (
        macdFilter === 'bearish' &&
        (st.latestMacd === null || st.latestMacdSignal === null || st.latestMacd >= st.latestMacdSignal)
      ) {
        return false;
      }

      if (sma50Filter === 'above' && (st.latestSma50 === null || st.latestPrice <= st.latestSma50)) {
        return false;
      }
      if (sma50Filter === 'below' && (st.latestSma50 === null || st.latestPrice >= st.latestSma50)) {
        return false;
      }

      if (sma200Filter === 'above' && (st.latestSma200 === null || st.latestPrice <= st.latestSma200)) {
        return false;
      }
      if (sma200Filter === 'below' && (st.latestSma200 === null || st.latestPrice >= st.latestSma200)) {
        return false;
      }

      if (signalFilter !== 'ANY' && st.signal.classification !== signalFilter) return false;

      // Preset constraints
      if (preset === 'gainers' && st.percentChange <= 0) return false;
      if (preset === 'losers' && st.percentChange >= 0) return false;
      if (preset === 'high-volume' && st.volume < 3000000) return false;
      if (preset === 'unusual-volume' && st.volumeRatio < 1.35) return false;
      if (
        preset === 'bullish' &&
        st.signal.classification !== 'BULLISH' &&
        st.signal.classification !== 'STRONG BULLISH'
      ) {
        return false;
      }
      if (
        preset === 'bearish' &&
        st.signal.classification !== 'BEARISH' &&
        st.signal.classification !== 'STRONG BEARISH'
      ) {
        return false;
      }

      return true;
    });

    res.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'symbol':
          cmp = a.company.symbol.localeCompare(b.company.symbol);
          break;
        case 'price':
          cmp = a.latestPrice - b.latestPrice;
          break;
        case 'pct':
          cmp = a.percentChange - b.percentChange;
          break;
        case 'volume':
          cmp = a.volume - b.volume;
          break;
        case 'value':
          cmp = a.tradedValue - b.tradedValue;
          break;
        case 'rsi':
          cmp = (a.latestRsi14 ?? 50) - (b.latestRsi14 ?? 50);
          break;
        case 'score':
          cmp = a.signal.score - b.signal.score;
          break;
      }
      return sortAsc ? cmp : -cmp;
    });

    return res;
  }, [
    stocks,
    preset,
    sector,
    minPrice,
    maxPrice,
    minPct,
    minVolumeMillions,
    minValueMillions,
    rsiFilter,
    macdFilter,
    sma50Filter,
    sma200Filter,
    signalFilter,
    sortField,
    sortAsc,
  ]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const handleExportCsv = () => {
    const header = 'Symbol,Company,Sector,Price,ChangePct,Volume,TradedValue,RSI14,Score,Signal\n';
    const rows = filtered
      .map(
        (s) =>
          `${s.company.symbol},"${s.company.company_name}",${s.company.sector},${s.latestPrice},${s.percentChange},${s.volume},${s.tradedValue},${s.latestRsi14 ?? ''},${s.signal.score},${s.signal.classification}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'psx_pulse_screener.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const presets: { key: PresetKey; label: string }[] = [
    { key: 'all', label: 'All Stocks' },
    { key: 'gainers', label: 'Top Gainers' },
    { key: 'losers', label: 'Top Losers' },
    { key: 'high-volume', label: 'High Volume (≥3M)' },
    { key: 'unusual-volume', label: 'Unusual Volume (≥1.35x)' },
    { key: 'bullish', label: 'Bullish Stocks' },
    { key: 'bearish', label: 'Bearish Stocks' },
    { key: 'oversold', label: 'Oversold (RSI < 35)' },
    { key: 'overbought', label: 'Overbought (RSI > 65)' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#F0F5FA]">
            PSX Technical Stock Screener
          </h1>
          <p className="text-sm text-[#8B9BAC] mt-1">
            Combine price, volume, RSI, MACD, moving-average, and technical rating filters
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={resetAllFilters}
            className="px-3 py-2 rounded-md bg-[#101820] border border-white/[0.1] text-xs text-[#8B9BAC] hover:text-[#F0F5FA] flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filters
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-2 rounded-md bg-[#00D9FF]/12 border border-[#00D9FF]/40 text-xs font-medium text-[#00D9FF] hover:bg-[#00D9FF]/20 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV ({filtered.length})
          </button>
        </div>
      </div>

      {/* Predefined Quick Filters */}
      <div className="panel-surface rounded-lg p-3.5 space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => applyPreset(p.key)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                preset === p.key
                  ? 'bg-[#00D9FF] text-[#080D12] font-semibold'
                  : 'bg-[#101820] text-[#8B9BAC] border border-white/[0.07] hover:text-[#F0F5FA]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Combinable Multi-Factor Filter Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2 border-t border-white/[0.07]">
          <label className="block text-[11px] text-[#8B9BAC]">
            Sector
            <select
              value={sector}
              onChange={(e) => setSector(e.target.value as 'ALL' | PsxSector)}
              className="mt-1 w-full h-8 px-2 rounded bg-[#101820] border border-white/[0.1] text-xs text-[#F0F5FA]"
            >
              <option value="ALL">All Sectors</option>
              {ALL_PSX_SECTORS.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-[11px] text-[#8B9BAC]">
            Price Range (PKR)
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              <input
                type="number"
                placeholder="Min"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                className="h-8 px-2 rounded bg-[#101820] border border-white/[0.1] font-mono text-xs text-[#F0F5FA]"
              />
              <input
                type="number"
                placeholder="Max"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="h-8 px-2 rounded bg-[#101820] border border-white/[0.1] font-mono text-xs text-[#F0F5FA]"
              />
            </div>
          </label>

          <label className="block text-[11px] text-[#8B9BAC]">
            Min % Change
            <input
              type="number"
              step="0.5"
              placeholder="e.g. -2 or 1.5"
              value={minPct}
              onChange={(e) => setMinPct(e.target.value)}
              className="mt-1 w-full h-8 px-2 rounded bg-[#101820] border border-white/[0.1] font-mono text-xs text-[#F0F5FA]"
            />
          </label>

          <label className="block text-[11px] text-[#8B9BAC]">
            Min Volume (Millions)
            <input
              type="number"
              step="0.5"
              placeholder="e.g. 2"
              value={minVolumeMillions}
              onChange={(e) => setMinVolumeMillions(e.target.value)}
              className="mt-1 w-full h-8 px-2 rounded bg-[#101820] border border-white/[0.1] font-mono text-xs text-[#F0F5FA]"
            />
          </label>

          <label className="block text-[11px] text-[#8B9BAC]">
            Min Value (PKR M)
            <input
              type="number"
              step="10"
              placeholder="e.g. 100"
              value={minValueMillions}
              onChange={(e) => setMinValueMillions(e.target.value)}
              className="mt-1 w-full h-8 px-2 rounded bg-[#101820] border border-white/[0.1] font-mono text-xs text-[#F0F5FA]"
            />
          </label>

          <label className="block text-[11px] text-[#8B9BAC]">
            RSI (14) Zone
            <select
              value={rsiFilter}
              onChange={(e) => setRsiFilter(e.target.value as typeof rsiFilter)}
              className="mt-1 w-full h-8 px-2 rounded bg-[#101820] border border-white/[0.1] text-xs text-[#F0F5FA]"
            >
              <option value="any">Any RSI</option>
              <option value="oversold">Oversold (&lt; 35)</option>
              <option value="neutral">Neutral (35 – 65)</option>
              <option value="overbought">Overbought (&gt; 65)</option>
            </select>
          </label>

          <label className="block text-[11px] text-[#8B9BAC]">
            MACD Crossover
            <select
              value={macdFilter}
              onChange={(e) => setMacdFilter(e.target.value as typeof macdFilter)}
              className="mt-1 w-full h-8 px-2 rounded bg-[#101820] border border-white/[0.1] text-xs text-[#F0F5FA]"
            >
              <option value="any">Any MACD</option>
              <option value="bullish">Bullish (MACD &gt; Sig)</option>
              <option value="bearish">Bearish (MACD &lt; Sig)</option>
            </select>
          </label>

          <label className="block text-[11px] text-[#8B9BAC]">
            SMA 50 Trend
            <select
              value={sma50Filter}
              onChange={(e) => setSma50Filter(e.target.value as typeof sma50Filter)}
              className="mt-1 w-full h-8 px-2 rounded bg-[#101820] border border-white/[0.1] text-xs text-[#F0F5FA]"
            >
              <option value="any">Any SMA 50</option>
              <option value="above">Above SMA 50</option>
              <option value="below">Below SMA 50</option>
            </select>
          </label>

          <label className="block text-[11px] text-[#8B9BAC]">
            SMA 200 Trend
            <select
              value={sma200Filter}
              onChange={(e) => setSma200Filter(e.target.value as typeof sma200Filter)}
              className="mt-1 w-full h-8 px-2 rounded bg-[#101820] border border-white/[0.1] text-xs text-[#F0F5FA]"
            >
              <option value="any">Any SMA 200</option>
              <option value="above">Above SMA 200</option>
              <option value="below">Below SMA 200</option>
            </select>
          </label>

          <label className="block text-[11px] text-[#8B9BAC]">
            Technical Rating
            <select
              value={signalFilter}
              onChange={(e) => setSignalFilter(e.target.value as 'ANY' | SignalClassification)}
              className="mt-1 w-full h-8 px-2 rounded bg-[#101820] border border-white/[0.1] text-xs text-[#F0F5FA]"
            >
              <option value="ANY">Any Classification</option>
              <option value="STRONG BULLISH">STRONG BULLISH</option>
              <option value="BULLISH">BULLISH</option>
              <option value="NEUTRAL">NEUTRAL</option>
              <option value="BEARISH">BEARISH</option>
              <option value="STRONG BEARISH">STRONG BEARISH</option>
            </select>
          </label>
        </div>
      </div>

      {/* Results Table */}
      <div className="panel-surface rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 border-b border-white/[0.07] flex items-center justify-between text-xs text-[#8B9BAC]">
          <span>
            Showing <strong className="text-[#F0F5FA]">{filtered.length}</strong> of {stocks.length}{' '}
            tracked PSX equities
          </span>
          <span>Click any row to open Technical Analysis</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.07] text-[11px] text-[#8B9BAC]">
                <th className="py-2.5 px-4 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort('symbol')}
                    className="flex items-center gap-1 hover:text-[#F0F5FA]"
                  >
                    Symbol <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium">Sector</th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('price')}
                    className="ml-auto flex items-center gap-1 hover:text-[#F0F5FA]"
                  >
                    Price <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('pct')}
                    className="ml-auto flex items-center gap-1 hover:text-[#F0F5FA]"
                  >
                    Change <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('volume')}
                    className="ml-auto flex items-center gap-1 hover:text-[#F0F5FA]"
                  >
                    Volume <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('value')}
                    className="ml-auto flex items-center gap-1 hover:text-[#F0F5FA]"
                  >
                    Value <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('rsi')}
                    className="ml-auto flex items-center gap-1 hover:text-[#F0F5FA]"
                  >
                    RSI 14 <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium text-right">SMA 50 / 200</th>
                <th className="py-2.5 px-4 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('score')}
                    className="ml-auto flex items-center gap-1 hover:text-[#F0F5FA]"
                  >
                    Signal <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 px-4 text-center text-[#8B9BAC]">
                    No stocks match the active filter combination. Try widening your criteria or clicking Reset Filters.
                  </td>
                </tr>
              ) : (
                filtered.map((st) => {
                  const pos = st.percentChange >= 0;
                  const above50 = st.latestSma50 !== null && st.latestPrice >= st.latestSma50;
                  const above200 = st.latestSma200 !== null && st.latestPrice >= st.latestSma200;
                  return (
                    <tr
                      key={st.company.symbol}
                      onClick={() => onOpenTechnical(st.company.symbol)}
                      className="hover:bg-white/[0.03] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#00D9FF]">
                            {st.company.symbol}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectStock(st.company.symbol);
                            }}
                            className="text-[10px] text-[#8B9BAC] hover:text-[#F0F5FA] underline"
                          >
                            Profile
                          </button>
                        </div>
                        <div className="text-[11px] text-[#8B9BAC] truncate max-w-[180px]">
                          {st.company.company_name}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[#8B9BAC] whitespace-nowrap">
                        {st.company.sector}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#F0F5FA]">
                        {formatPkr(st.latestPrice)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                          pos ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                        }`}
                      >
                        {pos ? '▲' : '▼'} {formatPct(st.percentChange)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#F0F5FA]">
                        {formatCompact(st.volume)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#8B9BAC]">
                        {formatCompact(st.tradedValue)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                          (st.latestRsi14 ?? 50) > 65
                            ? 'text-[#FF3158]'
                            : (st.latestRsi14 ?? 50) < 35
                              ? 'text-[#00FFA3]'
                              : 'text-[#F0F5FA]'
                        }`}
                      >
                        {st.latestRsi14?.toFixed(1) ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[11px] whitespace-nowrap">
                        <span className={above50 ? 'text-[#00FFA3]' : 'text-[#FF3158]'}>
                          {above50 ? '▲50' : '▼50'}
                        </span>
                        <span className="text-[#8B9BAC] mx-1">/</span>
                        <span className={above200 ? 'text-[#00FFA3]' : 'text-[#FF3158]'}>
                          {above200 ? '▲200' : '▼200'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono whitespace-nowrap">
                        <span
                          className={`font-semibold ${getSignalTextColor(
                            st.signal.classification
                          )}`}
                        >
                          {st.signal.classification}
                        </span>
                        <span className="text-[#8B9BAC] ml-1.5 tabular-nums">
                          ({st.signal.score})
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
