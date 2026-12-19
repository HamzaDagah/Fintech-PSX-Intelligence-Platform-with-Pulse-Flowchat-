import { ArrowUpRight } from 'lucide-react';
import React, { useMemo } from 'react';
import { MarketIndexSummary, NavigationSection, SectorActivity, StockAnalytics } from '../types/market';
import { formatCompact, formatNumber, formatPct, formatPkr } from '../utils/marketProcessing';
import { IndexPerformanceChart } from './IndexPerformanceChart';

interface MarketOverviewProps {
  stocks: StockAnalytics[];
  indices: MarketIndexSummary[];
  sectors: SectorActivity[];
  datasetDate: string;
  onSelectStock: (symbol: string) => void;
  onNavigate: (section: NavigationSection) => void;
}

export const MarketOverview: React.FC<MarketOverviewProps> = ({
  stocks,
  indices,
  sectors,
  datasetDate,
  onSelectStock,
  onNavigate,
}) => {
  const breadth = useMemo(() => {
    const advancing = stocks.filter((s) => s.percentChange > 0.05).length;
    const declining = stocks.filter((s) => s.percentChange < -0.05).length;
    const unchanged = stocks.length - advancing - declining;

    const totalVolume = stocks.reduce((sum, s) => sum + s.volume, 0);
    const prevTotalVolume = stocks.reduce((sum, s) => {
      const prevBar = s.bars[s.bars.length - 2];
      return sum + (prevBar ? prevBar.volume : s.volume);
    }, 0);
    const volumeDelta = totalVolume - prevTotalVolume;
    const volumeDeltaPct = prevTotalVolume ? (volumeDelta / prevTotalVolume) * 100 : 0;

    const totalValue = stocks.reduce((sum, s) => sum + s.tradedValue, 0);
    const prevTotalValue = stocks.reduce((sum, s) => {
      const prevBar = s.bars[s.bars.length - 2];
      return sum + (prevBar ? prevBar.traded_value : s.tradedValue);
    }, 0);
    const valueDelta = totalValue - prevTotalValue;
    const valueDeltaPct = prevTotalValue ? (valueDelta / prevTotalValue) * 100 : 0;

    const advPct = stocks.length ? (advancing / stocks.length) * 100 : 0;
    const decPct = stocks.length ? (declining / stocks.length) * 100 : 0;
    const unchPct = stocks.length ? (unchanged / stocks.length) * 100 : 0;

    return {
      advancing,
      declining,
      unchanged,
      advPct,
      decPct,
      unchPct,
      totalVolume,
      volumeDelta,
      volumeDeltaPct,
      totalValue,
      valueDelta,
      valueDeltaPct,
    };
  }, [stocks]);

  const movers = useMemo(() => {
    const gainers = [...stocks].sort((a, b) => b.percentChange - a.percentChange).slice(0, 6);
    const losers = [...stocks].sort((a, b) => a.percentChange - b.percentChange).slice(0, 6);
    const mostActive = [...stocks].sort((a, b) => b.volume - a.volume).slice(0, 6);
    const highestValue = [...stocks].sort((a, b) => b.tradedValue - a.tradedValue).slice(0, 6);
    return { gainers, losers, mostActive, highestValue };
  }, [stocks]);

  const sortedSectors = useMemo(
    () => [...sectors].sort((a, b) => b.averagePercentChange - a.averagePercentChange),
    [sectors]
  );

  const sentiment = useMemo(() => {
    const kse100 = indices[0];
    const ratio = breadth.declining > 0 ? breadth.advancing / breadth.declining : breadth.advancing;
    const leader = sortedSectors[0];
    const laggard = sortedSectors[sortedSectors.length - 1];

    let label = 'Constructive / Balanced';
    let tone = 'text-[#00D9FF]';
    if (ratio >= 1.4 && kse100.percentChange > 0) {
      label = 'Broad Risk-On Bullish';
      tone = 'text-[#00FFA3]';
    } else if (ratio <= 0.75 && kse100.percentChange < 0) {
      label = 'Defensive / Risk-Off';
      tone = 'text-[#FF3158]';
    }

    return {
      label,
      tone,
      ratio,
      summary: `Advancing equities outpace decliners ${breadth.advancing} to ${breadth.declining} (${ratio.toFixed(
        2
      )}x breadth ratio). Leadership comes from ${leader?.sector ?? 'Banking'} (${formatPct(
        leader?.averagePercentChange ?? 0
      )}), while ${laggard?.sector ?? 'Chemicals'} lags at ${formatPct(
        laggard?.averagePercentChange ?? 0
      )}.`,
    };
  }, [breadth, indices, sortedSectors]);

  // Donut geometry for positive vs negative distribution
  const donutSegments = useMemo(() => {
    const total = Math.max(1, stocks.length);
    const r = 42;
    const c = 2 * Math.PI * r;
    const advLen = (breadth.advancing / total) * c;
    const decLen = (breadth.declining / total) * c;
    const unchLen = (breadth.unchanged / total) * c;
    return { r, c, advLen, decLen, unchLen };
  }, [breadth, stocks.length]);

  const moverPanels: {
    title: string;
    subtitle: string;
    rows: StockAnalytics[];
  }[] = [
    { title: 'Top Gainers', subtitle: 'Highest % advance', rows: movers.gainers },
    { title: 'Top Losers', subtitle: 'Steepest % decline', rows: movers.losers },
    { title: 'Most Active', subtitle: 'Highest share volume', rows: movers.mostActive },
    { title: 'Highest Traded Value', subtitle: 'PKR turnover leaders', rows: movers.highestValue },
  ];

  const maxSectorAbsPct = Math.max(
    1,
    ...sortedSectors.map((s) => Math.abs(s.averagePercentChange))
  );

  return (
    <div className="space-y-6">
      {/* Page Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#F0F5FA]">
            PSX Market Overview
          </h1>
          <p className="text-sm text-[#8B9BAC] mt-1">
            Benchmark indices, session breadth, sector rotation, and liquidity leaders · Reference session {datasetDate}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('pulse-flow')}
            className="px-3.5 py-2 rounded-md bg-[#00D9FF]/12 border border-[#00D9FF]/40 text-xs font-semibold text-[#00D9FF] hover:bg-[#00D9FF]/20 transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            Open Pulse Flow Terminal
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 8 Market Summary Cards */}
      <section aria-label="Market Summary Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {indices.map((idx) => {
          const pos = idx.absoluteChange >= 0;
          return (
            <div key={idx.id} className="panel-surface rounded-lg p-4">
              <div className="flex items-center justify-between text-xs text-[#8B9BAC]">
                <span className="font-medium text-[#F0F5FA]">{idx.name}</span>
                <span className="font-mono">{idx.lastDate}</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F0F5FA]">
                {formatNumber(idx.value)}
              </div>
              <div
                className={`mt-1.5 font-mono text-xs tabular-nums flex items-center gap-1.5 ${
                  pos ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                }`}
              >
                <span>{pos ? '▲' : '▼'}</span>
                <span>
                  {pos ? '+' : ''}
                  {formatNumber(idx.absoluteChange)}
                </span>
                <span>({formatPct(idx.percentChange)})</span>
              </div>
            </div>
          );
        })}

        {/* Total Market Volume */}
        <div className="panel-surface rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-[#8B9BAC]">
            <span className="font-medium text-[#F0F5FA]">Total Market Volume</span>
            <span className="font-mono">{datasetDate}</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F0F5FA]">
            {formatCompact(breadth.totalVolume)} sh
          </div>
          <div
            className={`mt-1.5 font-mono text-xs tabular-nums flex items-center gap-1.5 ${
              breadth.volumeDelta >= 0 ? 'text-[#00FFA3]' : 'text-[#FF3158]'
            }`}
          >
            <span>{breadth.volumeDelta >= 0 ? '▲' : '▼'}</span>
            <span>
              {breadth.volumeDelta >= 0 ? '+' : ''}
              {formatCompact(breadth.volumeDelta)}
            </span>
            <span>({formatPct(breadth.volumeDeltaPct)})</span>
          </div>
        </div>

        {/* Total Traded Value */}
        <div className="panel-surface rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-[#8B9BAC]">
            <span className="font-medium text-[#F0F5FA]">Total Traded Value</span>
            <span className="font-mono">{datasetDate}</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F0F5FA]">
            PKR {formatCompact(breadth.totalValue)}
          </div>
          <div
            className={`mt-1.5 font-mono text-xs tabular-nums flex items-center gap-1.5 ${
              breadth.valueDelta >= 0 ? 'text-[#00FFA3]' : 'text-[#FF3158]'
            }`}
          >
            <span>{breadth.valueDelta >= 0 ? '▲' : '▼'}</span>
            <span>
              {breadth.valueDelta >= 0 ? '+' : ''}
              {formatCompact(breadth.valueDelta)}
            </span>
            <span>({formatPct(breadth.valueDeltaPct)})</span>
          </div>
        </div>

        {/* Advancing Stocks */}
        <div className="panel-surface rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-[#8B9BAC]">
            <span className="font-medium text-[#F0F5FA]">Advancing Stocks</span>
            <span className="font-mono">{datasetDate}</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#00FFA3]">
            {breadth.advancing}
          </div>
          <div className="mt-1.5 font-mono text-xs tabular-nums text-[#00FFA3]">
            ▲ +{breadth.advancing} issues ({breadth.advPct.toFixed(1)}% of tracked)
          </div>
        </div>

        {/* Declining Stocks */}
        <div className="panel-surface rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-[#8B9BAC]">
            <span className="font-medium text-[#F0F5FA]">Declining Stocks</span>
            <span className="font-mono">{datasetDate}</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#FF3158]">
            {breadth.declining}
          </div>
          <div className="mt-1.5 font-mono text-xs tabular-nums text-[#FF3158]">
            ▼ -{breadth.declining} issues ({breadth.decPct.toFixed(1)}% of tracked)
          </div>
        </div>

        {/* Unchanged Stocks */}
        <div className="panel-surface rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-[#8B9BAC]">
            <span className="font-medium text-[#F0F5FA]">Unchanged Stocks</span>
            <span className="font-mono">{datasetDate}</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#F0F5FA]">
            {breadth.unchanged}
          </div>
          <div className="mt-1.5 font-mono text-xs tabular-nums text-[#8B9BAC]">
            ● 0.00% flat ({breadth.unchPct.toFixed(1)}% of tracked)
          </div>
        </div>
      </section>

      {/* Interactive Index Performance Chart */}
      <IndexPerformanceChart indices={indices} />

      {/* Market Breadth & Sector Performance */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Sector Performance Horizontal Bar Chart */}
        <div className="lg:col-span-7 panel-surface rounded-lg p-4 lg:p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F0F5FA]">
                Sector Performance
              </h2>
              <p className="text-xs text-[#8B9BAC]">
                Average session percentage change across PSX sectors
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pulse-flow')}
              className="text-xs text-[#00D9FF] hover:underline whitespace-nowrap"
            >
              View Sector Heatmap
            </button>
          </div>

          <div className="space-y-2.5">
            {sortedSectors.map((sec) => {
              const pos = sec.averagePercentChange >= 0;
              const widthPct = Math.max(
                4,
                Math.round((Math.abs(sec.averagePercentChange) / maxSectorAbsPct) * 100)
              );
              return (
                <div key={sec.sector} className="grid grid-cols-12 items-center gap-3 text-xs">
                  <div className="col-span-5 sm:col-span-4 text-[#F0F5FA] truncate">
                    {sec.sector}
                  </div>
                  <div className="col-span-4 sm:col-span-5 h-2.5 rounded-sm bg-[#101820] overflow-hidden">
                    <div
                      className={`h-full rounded-sm ${
                        pos ? 'bg-[#00FFA3]' : 'bg-[#FF3158]'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <div
                    className={`col-span-3 text-right font-mono tabular-nums ${
                      pos ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                    }`}
                  >
                    {formatPct(sec.averagePercentChange)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Advancing vs Declining + Distribution Donut + Market Sentiment */}
        <div className="lg:col-span-5 panel-surface rounded-lg p-4 lg:p-5 flex flex-col justify-between gap-5">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F0F5FA]">
              Market Breadth &amp; Sentiment
            </h2>
            <p className="text-xs text-[#8B9BAC]">
              Advancing vs declining stock distribution ({stocks.length} tracked PSX equities)
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6">
            <svg width="112" height="112" viewBox="0 0 112 112" className="shrink-0">
              <circle
                cx="56"
                cy="56"
                r={donutSegments.r}
                fill="none"
                stroke="#101820"
                strokeWidth="12"
              />
              <circle
                cx="56"
                cy="56"
                r={donutSegments.r}
                fill="none"
                stroke="#00FFA3"
                strokeWidth="12"
                strokeDasharray={`${donutSegments.advLen} ${donutSegments.c}`}
                strokeDashoffset={0}
                transform="rotate(-90 56 56)"
              />
              <circle
                cx="56"
                cy="56"
                r={donutSegments.r}
                fill="none"
                stroke="#FF3158"
                strokeWidth="12"
                strokeDasharray={`${donutSegments.decLen} ${donutSegments.c}`}
                strokeDashoffset={-donutSegments.advLen}
                transform="rotate(-90 56 56)"
              />
              <circle
                cx="56"
                cy="56"
                r={donutSegments.r}
                fill="none"
                stroke="#8B9BAC"
                strokeWidth="12"
                strokeDasharray={`${donutSegments.unchLen} ${donutSegments.c}`}
                strokeDashoffset={-(donutSegments.advLen + donutSegments.decLen)}
                transform="rotate(-90 56 56)"
              />
              <text
                x="56"
                y="53"
                textAnchor="middle"
                className="fill-[#F0F5FA] font-mono text-sm font-semibold"
              >
                {sentiment.ratio.toFixed(2)}x
              </text>
              <text
                x="56"
                y="68"
                textAnchor="middle"
                className="fill-[#8B9BAC] text-[10px]"
              >
                A/D Ratio
              </text>
            </svg>

            <div className="w-full space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#00FFA3]">Advancing</span>
                <span className="font-mono tabular-nums text-[#F0F5FA]">
                  {breadth.advancing} ({breadth.advPct.toFixed(1)}%)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#FF3158]">Declining</span>
                <span className="font-mono tabular-nums text-[#F0F5FA]">
                  {breadth.declining} ({breadth.decPct.toFixed(1)}%)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#8B9BAC]">Unchanged</span>
                <span className="font-mono tabular-nums text-[#F0F5FA]">
                  {breadth.unchanged} ({breadth.unchPct.toFixed(1)}%)
                </span>
              </div>
              <div className="h-2 rounded-sm overflow-hidden flex bg-[#101820]">
                <div className="bg-[#00FFA3]" style={{ width: `${breadth.advPct}%` }} />
                <div className="bg-[#FF3158]" style={{ width: `${breadth.decPct}%` }} />
                <div className="bg-[#8B9BAC]" style={{ width: `${breadth.unchPct}%` }} />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.07]">
            <div className="text-xs text-[#8B9BAC]">
              Session Sentiment:{' '}
              <span className={`font-semibold ${sentiment.tone}`}>{sentiment.label}</span>
            </div>
            <p className="text-xs text-[#8B9BAC] mt-1 leading-relaxed">{sentiment.summary}</p>
          </div>
        </div>
      </section>

      {/* Market Movers: 4 Tables */}
      <section aria-label="Market Movers" className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {moverPanels.map((panel) => (
          <div key={panel.title} className="panel-surface rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#F0F5FA]">
                  {panel.title}
                </h2>
                <p className="text-[11px] text-[#8B9BAC]">{panel.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('screener')}
                className="text-xs text-[#00D9FF] hover:underline whitespace-nowrap"
              >
                Screen All
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.06] text-[11px] text-[#8B9BAC]">
                    <th className="py-2 px-4 font-medium">Ticker / Company</th>
                    <th className="py-2 px-3 font-medium text-right">Price</th>
                    <th className="py-2 px-3 font-medium text-right">Change</th>
                    <th className="py-2 px-3 font-medium text-right">Volume</th>
                    <th className="py-2 px-4 font-medium text-right">Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-xs">
                  {panel.rows.map((stock) => {
                    const pos = stock.percentChange >= 0;
                    return (
                      <tr
                        key={stock.company.symbol}
                        onClick={() => onSelectStock(stock.company.symbol)}
                        className="hover:bg-white/[0.03] cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-4">
                          <div className="font-mono font-semibold text-[#00D9FF]">
                            {stock.company.symbol}
                          </div>
                          <div className="text-[11px] text-[#8B9BAC] truncate max-w-[180px]">
                            {stock.company.company_name}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#F0F5FA]">
                          {formatPkr(stock.latestPrice)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                            pos ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                          }`}
                        >
                          {pos ? '▲' : '▼'} {formatPct(stock.percentChange)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#F0F5FA]">
                          {formatCompact(stock.volume)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#8B9BAC]">
                          {formatCompact(stock.tradedValue)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
};
