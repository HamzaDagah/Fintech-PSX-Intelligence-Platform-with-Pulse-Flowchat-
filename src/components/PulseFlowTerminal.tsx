import {
  CandlestickSeries,
  ColorType,
  LineStyle,
  Time,
  createChart,
} from 'lightweight-charts';
import { ArrowUpRight, Pause, Play, Zap } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  OrderBookSnapshot,
  PsxSector,
  SectorActivity,
  StockAnalytics,
} from '../types/market';
import {
  ALL_PSX_SECTORS,
  formatCompact,
  formatPct,
  formatPkr,
  getSignalTextColor,
} from '../utils/marketProcessing';
import { computeSquarifiedTreemap } from '../utils/treemapLayout';
import { OrderBookPanel } from './OrderBookPanel';

interface PulseFlowTerminalProps {
  stocks: StockAnalytics[];
  sectors: SectorActivity[];
  selectedSymbol: string;
  orderBook: OrderBookSnapshot;
  isSimRunning: boolean;
  simTickPulseMap: Record<string, { deltaPct: number; unusual: boolean }>;
  onToggleSimulation: () => void;
  onSelectSymbol: (symbol: string) => void;
  onOpenTechnical: (symbol: string) => void;
}

type TreemapMetric = 'tradedValue' | 'volume' | 'marketCap';
type TerminalCanvasTab = 'treemap' | 'network' | 'sectors';
type NetworkPeriod = '1D' | '1W' | '1M';
type MovementFilter = 'all' | 'bullish' | 'bearish';
type SectorSortKey = 'volume' | 'value' | 'change' | 'share';

const SECTOR_PALETTE: Record<PsxSector, string> = {
  'Commercial Banking': '#00D9FF',
  'Oil and Gas Exploration': '#00FFA3',
  'Oil and Gas Marketing': '#38BDF8',
  Cement: '#A855F7',
  Fertilizer: '#22C55E',
  Technology: '#818CF8',
  Pharmaceuticals: '#EC4899',
  Automobile: '#F59E0B',
  'Power Generation': '#FB7185',
  Chemicals: '#94A3B8',
};

export const PulseFlowTerminal: React.FC<PulseFlowTerminalProps> = ({
  stocks,
  sectors,
  selectedSymbol,
  orderBook,
  isSimRunning,
  simTickPulseMap,
  onToggleSimulation,
  onSelectSymbol,
  onOpenTechnical,
}) => {
  const [canvasTab, setCanvasTab] = useState<TerminalCanvasTab>('treemap');
  const [treemapMetric, setTreemapMetric] = useState<TreemapMetric>('tradedValue');
  const [hoveredStock, setHoveredStock] = useState<{
    stock: StockAnalytics;
    x: number;
    y: number;
  } | null>(null);

  // Market Flow Network filters
  const [netSectorFilter, setNetSectorFilter] = useState<'ALL' | PsxSector>('ALL');
  const [netMetric, setNetMetric] = useState<'tradedValue' | 'volume'>('tradedValue');
  const [netMovement, setNetMovement] = useState<MovementFilter>('all');
  const [netPeriod, setNetPeriod] = useState<NetworkPeriod>('1D');

  // Sector table sort
  const [sectorSort, setSectorSort] = useState<SectorSortKey>('value');

  const selectedStock = useMemo(
    () => stocks.find((s) => s.company.symbol === selectedSymbol) ?? stocks[0],
    [stocks, selectedSymbol]
  );

  // Compute simulated display price/change for tiles when simulation ticks are active
  const getLiveAdjusted = (st: StockAnalytics) => {
    const pulse = simTickPulseMap[st.company.symbol];
    if (!pulse) {
      return {
        price: st.latestPrice,
        pct: st.percentChange,
        unusual: st.volumeRatio >= 1.45,
        flashed: false,
      };
    }
    const price = Math.round(st.latestPrice * (1 + pulse.deltaPct / 100) * 100) / 100;
    const pct = Math.round((st.percentChange + pulse.deltaPct) * 100) / 100;
    return {
      price,
      pct,
      unusual: pulse.unusual || st.volumeRatio >= 1.45,
      flashed: true,
    };
  };

  // Treemap Layout (960 x 520 virtual coordinate space)
  const treemapLayout = useMemo(() => {
    const W = 960;
    const H = 520;

    const getStockVal = (st: StockAnalytics) => {
      if (treemapMetric === 'volume') return st.volume;
      if (treemapMetric === 'marketCap') return st.marketCapMillions;
      return st.tradedValue;
    };

    const sectorItems = ALL_PSX_SECTORS.map((sector) => {
      const group = stocks.filter((s) => s.company.sector === sector);
      const total = group.reduce((sum, s) => sum + getStockVal(s), 0);
      return {
        id: sector,
        value: total,
        data: { sector, stocks: group },
      };
    }).filter((s) => s.value > 0);

    const sectorRects = computeSquarifiedTreemap(sectorItems, 0, 0, W, H);

    return {
      W,
      H,
      sectors: sectorRects.map((secRect) => {
        const headerH = secRect.height > 44 ? 18 : 0;
        const innerTiles = computeSquarifiedTreemap(
          secRect.data.stocks.map((st) => ({
            id: st.company.symbol,
            value: getStockVal(st),
            data: st,
          })),
          secRect.x + 2,
          secRect.y + headerH + 2,
          Math.max(0, secRect.width - 4),
          Math.max(0, secRect.height - headerH - 4)
        );
        return {
          ...secRect,
          headerH,
          tiles: innerTiles,
        };
      }),
    };
  }, [stocks, treemapMetric]);

  // Period-adjusted data for Market Flow Network
  const networkGraph = useMemo(() => {
    const sessionCount = netPeriod === '1D' ? 1 : netPeriod === '1W' ? 5 : 22;

    const enriched = stocks.map((st) => {
      const slice = st.bars.slice(-sessionCount);
      const prevBar = st.bars[Math.max(0, st.bars.length - sessionCount - 1)] ?? slice[0];
      const latestClose = slice[slice.length - 1]?.close ?? st.latestPrice;
      const baseClose = prevBar?.close ?? st.previousClose;
      const pct = baseClose ? ((latestClose - baseClose) / baseClose) * 100 : st.percentChange;
      const metricSum = slice.reduce(
        (acc, b) => acc + (netMetric === 'volume' ? b.volume : b.traded_value),
        0
      );
      return {
        stock: st,
        periodPct: Math.round(pct * 100) / 100,
        metricSum,
      };
    });

    const filteredStocks = enriched
      .filter((item) => {
        const matchSec =
          netSectorFilter === 'ALL' || item.stock.company.sector === netSectorFilter;
        const matchMove =
          netMovement === 'all' ||
          (netMovement === 'bullish' ? item.periodPct >= 0 : item.periodPct < 0);
        return matchSec && matchMove;
      })
      .sort((a, b) => b.metricSum - a.metricSum)
      .slice(0, netSectorFilter === 'ALL' ? 14 : 10);

    const activeSectorNames = Array.from(
      new Set(filteredStocks.map((f) => f.stock.company.sector))
    );

    const sectorNodes = activeSectorNames.map((secName) => {
      const items = filteredStocks.filter((f) => f.stock.company.sector === secName);
      const sumMetric = items.reduce((s, it) => s + it.metricSum, 0);
      const avgPct =
        items.length > 0
          ? items.reduce((s, it) => s + it.periodPct, 0) / items.length
          : 0;
      return {
        sector: secName,
        sumMetric,
        avgPct,
        count: items.length,
      };
    });

    const maxSectorMetric = Math.max(1, ...sectorNodes.map((s) => s.sumMetric));
    const maxStockMetric = Math.max(1, ...filteredStocks.map((s) => s.metricSum));

    return {
      filteredStocks,
      sectorNodes,
      maxSectorMetric,
      maxStockMetric,
    };
  }, [stocks, netSectorFilter, netMetric, netMovement, netPeriod]);

  // Mini Candlestick + Order Block preview inside Stock Intelligence Panel
  const intelChartRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = intelChartRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: '#080D12' },
        textColor: '#8B9BAC',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 10,
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.03)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.03)' },
      },
      rightPriceScale: { borderColor: 'rgba(255, 255, 255, 0.08)' },
      timeScale: { borderColor: 'rgba(255, 255, 255, 0.08)' },
      height: 185,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#00FFA3',
      downColor: '#FF3158',
      borderUpColor: '#00FFA3',
      borderDownColor: '#FF3158',
      wickUpColor: '#00FFA3',
      wickDownColor: '#FF3158',
    });

    const recentBars = selectedStock.bars.slice(-55);
    candleSeries.setData(
      recentBars.map((b) => ({
        time: b.date as Time,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      }))
    );

    // Show top 2 order block boundaries in preview
    selectedStock.orderBlocks.slice(0, 2).forEach((ob) => {
      const col = ob.type === 'bullish' ? 'rgba(0, 255, 163, 0.65)' : 'rgba(255, 49, 88, 0.65)';
      candleSeries.createPriceLine({
        price: ob.zoneHigh,
        color: col,
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: false,
        title: ob.type === 'bullish' ? 'OB+' : 'OB-',
      });
      candleSeries.createPriceLine({
        price: ob.zoneLow,
        color: col,
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: false,
      });
    });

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
  }, [selectedStock]);

  // Sorted sectors for Volume Distribution & Activity view
  const sortedSectors = useMemo(() => {
    const copy = [...sectors];
    copy.sort((a, b) => {
      if (sectorSort === 'volume') return b.totalVolume - a.totalVolume;
      if (sectorSort === 'change') return b.averagePercentChange - a.averagePercentChange;
      if (sectorSort === 'share') return b.volumeSharePct - a.volumeSharePct;
      return b.totalTradedValue - a.totalTradedValue;
    });
    return copy;
  }, [sectors, sectorSort]);

  // Donut arcs for sector volume distribution
  const sectorDonutArcs = useMemo(() => {
    const r = 54;
    const c = 2 * Math.PI * r;
    let offset = 0;
    return sortedSectors.map((sec) => {
      const len = (sec.volumeSharePct / 100) * c;
      const arc = {
        sector: sec.sector,
        color: SECTOR_PALETTE[sec.sector],
        len,
        offset,
        c,
        share: sec.volumeSharePct,
      };
      offset += len;
      return arc;
    });
  }, [sortedSectors]);

  const liveSelected = getLiveAdjusted(selectedStock);

  return (
    <div className="space-y-4">
      {/* Terminal Command Bar */}
      <div className="panel-surface rounded-lg px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-xl font-bold tracking-tight text-[#F0F5FA]">
              Pulse Flow Terminal
            </h1>
            <span className="text-xs text-[#8B9BAC]">
              LIVE SIMULATION · DEMO MARKET FLOW &amp; ORDER BOOK
            </span>
          </div>
          <p className="text-xs text-[#8B9BAC] mt-0.5">
            Interactive sector heatmap, trading activity network, simulated L2 depth, and stock intelligence
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Terminal Canvas View Switcher */}
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#101820] border border-white/[0.08]">
            {(
              [
                { id: 'treemap', label: 'Market Treemap' },
                { id: 'network', label: 'Flow Network' },
                { id: 'sectors', label: 'Sector Volume' },
              ] as { id: TerminalCanvasTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCanvasTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  canvasTab === tab.id
                    ? 'bg-[#151D29] text-[#00D9FF] border border-[#00D9FF]/35'
                    : 'text-[#8B9BAC] hover:text-[#F0F5FA]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleSimulation}
            className={`px-3 py-2 rounded-md text-xs font-semibold border flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              isSimRunning
                ? 'bg-[#00FFA3]/12 border-[#00FFA3]/40 text-[#00FFA3]'
                : 'bg-[#101820] border-white/[0.12] text-[#F0F5FA] hover:border-[#00D9FF]/50'
            }`}
          >
            {isSimRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isSimRunning ? 'Pause Simulation' : 'Resume Simulation'}
          </button>
        </div>
      </div>

      {/* Main Split Terminal Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left 8 Columns: Active Terminal Visualization */}
        <div className="xl:col-span-8 space-y-4">
          {canvasTab === 'treemap' && (
            <div className="panel-surface rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[#8B9BAC]">
                  <span>Size by:</span>
                  <div className="flex items-center gap-1 p-1 rounded bg-[#101820] border border-white/[0.08]">
                    {(
                      [
                        { id: 'tradedValue', label: 'Traded Value' },
                        { id: 'volume', label: 'Volume' },
                        { id: 'marketCap', label: 'Market Cap' },
                      ] as { id: TreemapMetric; label: string }[]
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setTreemapMetric(m.id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                          treemapMetric === m.id
                            ? 'bg-[#151D29] text-[#00D9FF] border border-[#00D9FF]/30'
                            : 'text-[#8B9BAC] hover:text-[#F0F5FA]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-[#8B9BAC]">
                  <span className="text-[#00FFA3]">■ Gain</span>
                  <span className="text-[#FF3158]">■ Loss</span>
                  <span className="text-[#00D9FF]">■ Selected</span>
                  <span className="flex items-center gap-1 text-[#F0F5FA]">
                    <Zap className="w-3 h-3 text-[#00D9FF]" /> Unusual Activity
                  </span>
                </div>
              </div>

              {/* Interactive Treemap Canvas */}
              <div className="relative w-full aspect-[960/520] min-h-[340px] bg-[#080D12] rounded-md border border-white/[0.08] overflow-hidden">
                <svg
                  viewBox={`0 0 ${treemapLayout.W} ${treemapLayout.H}`}
                  className="w-full h-full select-none"
                  preserveAspectRatio="none"
                >
                  {treemapLayout.sectors.map((sec) => (
                    <g key={sec.id}>
                      <rect
                        x={sec.x + 1}
                        y={sec.y + 1}
                        width={Math.max(0, sec.width - 2)}
                        height={Math.max(0, sec.height - 2)}
                        fill="#101820"
                        stroke="rgba(255,255,255,0.12)"
                        strokeWidth="1"
                        rx="3"
                      />
                      {sec.headerH > 0 && sec.width > 75 && (
                        <text
                          x={sec.x + 7}
                          y={sec.y + 13}
                          className="fill-[#8B9BAC] text-[10px] font-semibold"
                        >
                          {sec.data.sector.toUpperCase()}
                        </text>
                      )}

                      {sec.tiles.map((tile) => {
                        const st = tile.data;
                        const live = getLiveAdjusted(st);
                        const isSelected = st.company.symbol === selectedSymbol;
                        const isFlat = Math.abs(live.pct) <= 0.05;
                        const intensity = Math.min(0.46, 0.14 + Math.abs(live.pct) * 0.065);

                        let fillColor = `rgba(139, 155, 172, 0.18)`;
                        let strokeColor = 'rgba(255,255,255,0.12)';
                        if (!isFlat) {
                          fillColor =
                            live.pct > 0
                              ? `rgba(0, 255, 163, ${intensity.toFixed(2)})`
                              : `rgba(255, 49, 88, ${intensity.toFixed(2)})`;
                          strokeColor =
                            live.pct > 0
                              ? 'rgba(0, 255, 163, 0.35)'
                              : 'rgba(255, 49, 88, 0.35)';
                        }
                        if (isSelected) {
                          strokeColor = '#00D9FF';
                        }

                        const showTicker = tile.width > 38 && tile.height > 24;
                        const showPct = tile.width > 54 && tile.height > 38;
                        const showPrice = tile.width > 76 && tile.height > 56;

                        return (
                          <g
                            key={st.company.symbol}
                            className="cursor-pointer"
                            onClick={() => onSelectSymbol(st.company.symbol)}
                            onMouseMove={(e) => {
                              const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                              if (!rect) return;
                              setHoveredStock({
                                stock: st,
                                x: e.clientX - rect.left,
                                y: e.clientY - rect.top,
                              });
                            }}
                            onMouseLeave={() => setHoveredStock(null)}
                          >
                            <rect
                              x={tile.x + 1.5}
                              y={tile.y + 1.5}
                              width={Math.max(0, tile.width - 3)}
                              height={Math.max(0, tile.height - 3)}
                              fill={fillColor}
                              stroke={strokeColor}
                              strokeWidth={isSelected ? 2 : live.flashed ? 1.5 : 0.8}
                              rx="2"
                            />
                            {live.unusual && tile.width > 24 && tile.height > 20 && (
                              <circle
                                cx={tile.x + tile.width - 8}
                                cy={tile.y + 8}
                                r="2.5"
                                fill="#00D9FF"
                              />
                            )}
                            {showTicker && (
                              <text
                                x={tile.x + tile.width / 2}
                                y={tile.y + tile.height / 2 - (showPct ? 4 : -4)}
                                textAnchor="middle"
                                className={`font-mono font-bold ${
                                  isSelected ? 'fill-[#00D9FF]' : 'fill-[#F0F5FA]'
                                }`}
                                style={{
                                  fontSize: tile.width > 100 ? '13px' : '10px',
                                }}
                              >
                                {st.company.symbol}
                              </text>
                            )}
                            {showPct && (
                              <text
                                x={tile.x + tile.width / 2}
                                y={tile.y + tile.height / 2 + 11}
                                textAnchor="middle"
                                className={`font-mono tabular-nums ${
                                  isFlat
                                    ? 'fill-[#8B9BAC]'
                                    : live.pct > 0
                                      ? 'fill-[#00FFA3]'
                                      : 'fill-[#FF3158]'
                                }`}
                                style={{ fontSize: tile.width > 95 ? '11px' : '9px' }}
                              >
                                {formatPct(live.pct)}
                              </text>
                            )}
                            {showPrice && (
                              <text
                                x={tile.x + tile.width / 2}
                                y={tile.y + tile.height / 2 + 25}
                                textAnchor="middle"
                                className="fill-[#8B9BAC] font-mono tabular-nums"
                                style={{ fontSize: '9px' }}
                              >
                                {live.price.toFixed(1)}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </g>
                  ))}
                </svg>

                {/* Hover Tooltip */}
                {hoveredStock && (
                  <div
                    className="pointer-events-none absolute z-20 w-56 rounded-md bg-[#151D29]/95 border border-[#00D9FF]/40 p-2.5 shadow-xl text-xs"
                    style={{
                      left: Math.min(hoveredStock.x + 12, 520),
                      top: Math.max(8, hoveredStock.y - 60),
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[#00D9FF]">
                        {hoveredStock.stock.company.symbol}
                      </span>
                      <span
                        className={`font-mono tabular-nums ${
                          getLiveAdjusted(hoveredStock.stock).pct >= 0
                            ? 'text-[#00FFA3]'
                            : 'text-[#FF3158]'
                        }`}
                      >
                        {formatPct(getLiveAdjusted(hoveredStock.stock).pct)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#F0F5FA] truncate mt-0.5">
                      {hoveredStock.stock.company.company_name}
                    </div>
                    <div className="text-[10px] text-[#8B9BAC] mb-1.5">
                      {hoveredStock.stock.company.sector}
                    </div>
                    <div className="grid grid-cols-2 gap-1 font-mono text-[10px] tabular-nums border-t border-white/[0.07] pt-1.5">
                      <span className="text-[#8B9BAC]">Price:</span>
                      <span className="text-right text-[#F0F5FA]">
                        {formatPkr(getLiveAdjusted(hoveredStock.stock).price)}
                      </span>
                      <span className="text-[#8B9BAC]">Volume:</span>
                      <span className="text-right text-[#F0F5FA]">
                        {formatCompact(hoveredStock.stock.volume)}
                      </span>
                      <span className="text-[#8B9BAC]">Value:</span>
                      <span className="text-right text-[#F0F5FA]">
                        PKR {formatCompact(hoveredStock.stock.tradedValue)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {canvasTab === 'network' && (
            <div className="panel-surface rounded-lg p-4 space-y-3">
              {/* Network Filters */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={netSectorFilter}
                    onChange={(e) => setNetSectorFilter(e.target.value as 'ALL' | PsxSector)}
                    aria-label="Filter network by sector"
                    className="h-8 px-2.5 rounded bg-[#101820] border border-white/[0.1] text-xs text-[#F0F5FA]"
                  >
                    <option value="ALL">All Sectors</option>
                    {ALL_PSX_SECTORS.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1 p-1 rounded bg-[#101820] border border-white/[0.08]">
                    {(['tradedValue', 'volume'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setNetMetric(m)}
                        className={`px-2 py-0.5 rounded text-[11px] whitespace-nowrap ${
                          netMetric === m
                            ? 'bg-[#151D29] text-[#00D9FF]'
                            : 'text-[#8B9BAC] hover:text-[#F0F5FA]'
                        }`}
                      >
                        {m === 'tradedValue' ? 'Traded Value' : 'Volume'}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 p-1 rounded bg-[#101820] border border-white/[0.08]">
                    {(['all', 'bullish', 'bearish'] as MovementFilter[]).map((mv) => (
                      <button
                        key={mv}
                        type="button"
                        onClick={() => setNetMovement(mv)}
                        className={`px-2 py-0.5 rounded text-[11px] capitalize whitespace-nowrap ${
                          netMovement === mv
                            ? 'bg-[#151D29] text-[#00D9FF]'
                            : 'text-[#8B9BAC] hover:text-[#F0F5FA]'
                        }`}
                      >
                        {mv}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1 p-1 rounded bg-[#101820] border border-white/[0.08]">
                  {(['1D', '1W', '1M'] as NetworkPeriod[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setNetPeriod(p)}
                      className={`px-2 py-0.5 rounded font-mono text-[11px] ${
                        netPeriod === p
                          ? 'bg-[#00D9FF]/15 text-[#00D9FF]'
                          : 'text-[#8B9BAC] hover:text-[#F0F5FA]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Animated SVG Flow Network: PSX MARKET -> SECTORS -> STOCKS */}
              <div className="w-full bg-[#080D12] rounded-md border border-white/[0.08] overflow-hidden">
                {networkGraph.filteredStocks.length === 0 ? (
                  <div className="h-[440px] flex items-center justify-center text-xs text-[#8B9BAC]">
                    No stocks matched this network filter combination.
                  </div>
                ) : (
                  <svg viewBox="0 0 920 500" className="w-full h-auto min-h-[380px]">
                    <defs>
                      <filter id="neonGlow">
                        <feGaussianBlur stdDeviation="2.5" result="blur" />
                        <feMerge>
                          <feMergeNode in="blur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                    </defs>

                    {/* Column Labels */}
                    <text x="85" y="24" textAnchor="middle" className="fill-[#8B9BAC] text-[10px] font-semibold">
                      EXCHANGE HUB
                    </text>
                    <text x="410" y="24" textAnchor="middle" className="fill-[#8B9BAC] text-[10px] font-semibold">
                      PSX SECTORS
                    </text>
                    <text x="770" y="24" textAnchor="middle" className="fill-[#8B9BAC] text-[10px] font-semibold">
                      EQUITY ACTIVITY ({netPeriod})
                    </text>

                    {/* Links: Root -> Sectors & Sectors -> Stocks */}
                    {(() => {
                      const rootX = 115;
                      const rootY = 255;
                      const secX = 410;
                      const stockX = 720;

                      const secYMap = new Map<string, number>();
                      const secCount = networkGraph.sectorNodes.length;
                      networkGraph.sectorNodes.forEach((sec, idx) => {
                        const y = 55 + ((idx + 0.5) / Math.max(1, secCount)) * 415;
                        secYMap.set(sec.sector, y);
                      });

                      const stCount = networkGraph.filteredStocks.length;
                      const stockYMap = new Map<string, number>();
                      networkGraph.filteredStocks.forEach((item, idx) => {
                        const y = 45 + ((idx + 0.5) / Math.max(1, stCount)) * 435;
                        stockYMap.set(item.stock.company.symbol, y);
                      });

                      return (
                        <>
                          {/* Root -> Sector paths */}
                          {networkGraph.sectorNodes.map((sec) => {
                            const sy = secYMap.get(sec.sector) ?? 250;
                            const strokeW =
                              1.4 + (sec.sumMetric / networkGraph.maxSectorMetric) * 5.2;
                            const color = sec.avgPct >= 0 ? '#00FFA3' : '#FF3158';
                            const d = `M ${rootX},${rootY} C 240,${rootY} 280,${sy} ${secX - 80},${sy}`;
                            return (
                              <g key={`link-root-${sec.sector}`}>
                                <path
                                  d={d}
                                  fill="none"
                                  stroke={color}
                                  strokeOpacity="0.25"
                                  strokeWidth={strokeW}
                                />
                                {isSimRunning && (
                                  <path
                                    d={d}
                                    fill="none"
                                    stroke={color}
                                    strokeOpacity="0.85"
                                    strokeWidth={Math.max(1, strokeW * 0.45)}
                                    className="animate-flow-dash"
                                  />
                                )}
                              </g>
                            );
                          })}

                          {/* Sector -> Stock paths */}
                          {networkGraph.filteredStocks.map((item) => {
                            const sy = secYMap.get(item.stock.company.sector) ?? 250;
                            const ty = stockYMap.get(item.stock.company.symbol) ?? 250;
                            const strokeW =
                              1 + (item.metricSum / networkGraph.maxStockMetric) * 4.5;
                            const isSelected = item.stock.company.symbol === selectedSymbol;
                            const color = isSelected
                              ? '#00D9FF'
                              : item.periodPct >= 0
                                ? '#00FFA3'
                                : '#FF3158';
                            const d = `M ${secX + 80},${sy} C 560,${sy} 600,${ty} ${stockX - 45},${ty}`;
                            return (
                              <g key={`link-st-${item.stock.company.symbol}`}>
                                <path
                                  d={d}
                                  fill="none"
                                  stroke={color}
                                  strokeOpacity={isSelected ? 0.6 : 0.25}
                                  strokeWidth={strokeW}
                                />
                                {isSimRunning && (
                                  <path
                                    d={d}
                                    fill="none"
                                    stroke={color}
                                    strokeOpacity="0.9"
                                    strokeWidth={Math.max(1, strokeW * 0.45)}
                                    className="animate-flow-dash"
                                  />
                                )}
                              </g>
                            );
                          })}

                          {/* Root Node */}
                          <g filter="url(#neonGlow)">
                            <rect
                              x="22"
                              y={rootY - 26}
                              width="108"
                              height="52"
                              rx="6"
                              fill="#151D29"
                              stroke="#00D9FF"
                              strokeWidth="1.5"
                            />
                            <text
                              x="76"
                              y={rootY - 3}
                              textAnchor="middle"
                              className="fill-[#00D9FF] font-display text-xs font-bold"
                            >
                              PSX MARKET
                            </text>
                            <text
                              x="76"
                              y={rootY + 13}
                              textAnchor="middle"
                              className="fill-[#8B9BAC] font-mono text-[10px]"
                            >
                              {networkGraph.filteredStocks.length} Active
                            </text>
                          </g>

                          {/* Sector Nodes */}
                          {networkGraph.sectorNodes.map((sec) => {
                            const sy = secYMap.get(sec.sector) ?? 250;
                            const pos = sec.avgPct >= 0;
                            return (
                              <g
                                key={`node-sec-${sec.sector}`}
                                className="cursor-pointer"
                                onClick={() =>
                                  setNetSectorFilter(
                                    netSectorFilter === sec.sector ? 'ALL' : sec.sector
                                  )
                                }
                              >
                                <rect
                                  x={secX - 80}
                                  y={sy - 17}
                                  width="160"
                                  height="34"
                                  rx="4"
                                  fill="#151D29"
                                  stroke={pos ? 'rgba(0,255,163,0.45)' : 'rgba(255,49,88,0.45)'}
                                  strokeWidth="1"
                                />
                                <text
                                  x={secX}
                                  y={sy - 2}
                                  textAnchor="middle"
                                  className="fill-[#F0F5FA] text-[10px] font-medium"
                                >
                                  {sec.sector.length > 22
                                    ? `${sec.sector.slice(0, 20)}…`
                                    : sec.sector}
                                </text>
                                <text
                                  x={secX}
                                  y={sy + 11}
                                  textAnchor="middle"
                                  className={`font-mono text-[9px] tabular-nums ${
                                    pos ? 'fill-[#00FFA3]' : 'fill-[#FF3158]'
                                  }`}
                                >
                                  {formatPct(sec.avgPct)} · {formatCompact(sec.sumMetric)}
                                </text>
                              </g>
                            );
                          })}

                          {/* Stock Nodes */}
                          {networkGraph.filteredStocks.map((item) => {
                            const ty = stockYMap.get(item.stock.company.symbol) ?? 250;
                            const isSelected = item.stock.company.symbol === selectedSymbol;
                            const pos = item.periodPct >= 0;
                            return (
                              <g
                                key={`node-st-${item.stock.company.symbol}`}
                                className="cursor-pointer"
                                onClick={() => onSelectSymbol(item.stock.company.symbol)}
                              >
                                <rect
                                  x={stockX - 45}
                                  y={ty - 13}
                                  width="225"
                                  height="26"
                                  rx="4"
                                  fill={isSelected ? 'rgba(0,217,255,0.14)' : '#101820'}
                                  stroke={
                                    isSelected
                                      ? '#00D9FF'
                                      : pos
                                        ? 'rgba(0,255,163,0.35)'
                                        : 'rgba(255,49,88,0.35)'
                                  }
                                  strokeWidth={isSelected ? 1.5 : 1}
                                />
                                <text
                                  x={stockX - 35}
                                  y={ty + 3}
                                  className={`font-mono text-[11px] font-bold ${
                                    isSelected ? 'fill-[#00D9FF]' : 'fill-[#F0F5FA]'
                                  }`}
                                >
                                  {item.stock.company.symbol}
                                </text>
                                <text
                                  x={stockX + 55}
                                  y={ty + 3}
                                  textAnchor="end"
                                  className="fill-[#8B9BAC] font-mono text-[10px] tabular-nums"
                                >
                                  {formatCompact(item.metricSum)}
                                </text>
                                <text
                                  x={stockX + 170}
                                  y={ty + 3}
                                  textAnchor="end"
                                  className={`font-mono text-[10px] font-semibold tabular-nums ${
                                    pos ? 'fill-[#00FFA3]' : 'fill-[#FF3158]'
                                  }`}
                                >
                                  {formatPct(item.periodPct)}
                                </text>
                              </g>
                            );
                          })}
                        </>
                      );
                    })()}
                  </svg>
                )}
              </div>

              <p className="text-[11px] text-[#8B9BAC]">
                Observed trading activity hierarchy (connection thickness scales with relative {netMetric === 'volume' ? 'share volume' : 'PKR traded value'}). Does not represent fund transfers between investors or sectors.
              </p>
            </div>
          )}

          {canvasTab === 'sectors' && (
            <div className="panel-surface rounded-lg p-4 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#F0F5FA]">
                    Sector Volume Distribution &amp; Rotation
                  </h2>
                  <p className="text-xs text-[#8B9BAC]">
                    Market share of trading volume, PKR turnover, and sector breadth
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 rounded bg-[#101820] border border-white/[0.08]">
                  {(
                    [
                      { id: 'value', label: 'By Value' },
                      { id: 'volume', label: 'By Volume' },
                      { id: 'change', label: 'By % Chg' },
                    ] as { id: SectorSortKey; label: string }[]
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSectorSort(s.id)}
                      className={`px-2.5 py-1 rounded text-[11px] whitespace-nowrap ${
                        sectorSort === s.id
                          ? 'bg-[#151D29] text-[#00D9FF]'
                          : 'text-[#8B9BAC] hover:text-[#F0F5FA]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Donut + Share Bars */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                <div className="md:col-span-4 flex justify-center">
                  <svg width="160" height="160" viewBox="0 0 140 140">
                    <circle cx="70" cy="70" r="54" fill="none" stroke="#101820" strokeWidth="16" />
                    {sectorDonutArcs.map((arc) => (
                      <circle
                        key={arc.sector}
                        cx="70"
                        cy="70"
                        r="54"
                        fill="none"
                        stroke={arc.color}
                        strokeWidth="16"
                        strokeDasharray={`${arc.len} ${arc.c}`}
                        strokeDashoffset={-arc.offset}
                        transform="rotate(-90 70 70)"
                      />
                    ))}
                    <text
                      x="70"
                      y="67"
                      textAnchor="middle"
                      className="fill-[#F0F5FA] font-mono text-xs font-bold"
                    >
                      10 Sectors
                    </text>
                    <text
                      x="70"
                      y="82"
                      textAnchor="middle"
                      className="fill-[#8B9BAC] text-[10px]"
                    >
                      Vol Share
                    </text>
                  </svg>
                </div>

                <div className="md:col-span-8 space-y-2">
                  {sortedSectors.map((sec) => (
                    <div key={sec.sector} className="grid grid-cols-12 items-center gap-2 text-xs">
                      <div className="col-span-5 flex items-center gap-2 truncate">
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: SECTOR_PALETTE[sec.sector] }}
                        />
                        <span className="text-[#F0F5FA] truncate">{sec.sector}</span>
                      </div>
                      <div className="col-span-4 h-2 rounded-sm bg-[#101820] overflow-hidden">
                        <div
                          className="h-full"
                          style={{
                            width: `${Math.max(4, sec.volumeSharePct * 2.5)}%`,
                            backgroundColor: SECTOR_PALETTE[sec.sector],
                          }}
                        />
                      </div>
                      <div className="col-span-3 text-right font-mono tabular-nums text-[#8B9BAC]">
                        {sec.volumeSharePct.toFixed(1)}%
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sortable Sector Table */}
              <div className="overflow-x-auto border-t border-white/[0.07] pt-3">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-[11px] text-[#8B9BAC]">
                      <th className="py-2 pr-3 font-medium">Sector</th>
                      <th className="py-2 px-2 font-medium text-right">Volume</th>
                      <th className="py-2 px-2 font-medium text-right">Traded Value</th>
                      <th className="py-2 px-2 font-medium text-right">Avg %</th>
                      <th className="py-2 px-2 font-medium text-right">Adv / Dec</th>
                      <th className="py-2 pl-2 font-medium text-right">Vol Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                    {sortedSectors.map((sec) => (
                      <tr key={sec.sector} className="hover:bg-white/[0.03]">
                        <td className="py-2 pr-3 font-sans text-[#F0F5FA]">{sec.sector}</td>
                        <td className="py-2 px-2 text-right text-[#F0F5FA]">
                          {formatCompact(sec.totalVolume)}
                        </td>
                        <td className="py-2 px-2 text-right text-[#8B9BAC]">
                          PKR {formatCompact(sec.totalTradedValue)}
                        </td>
                        <td
                          className={`py-2 px-2 text-right ${
                            sec.averagePercentChange >= 0 ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                          }`}
                        >
                          {formatPct(sec.averagePercentChange)}
                        </td>
                        <td className="py-2 px-2 text-right">
                          <span className="text-[#00FFA3]">{sec.advancing}</span>
                          <span className="text-[#8B9BAC]"> / </span>
                          <span className="text-[#FF3158]">{sec.declining}</span>
                        </td>
                        <td className="py-2 pl-2 text-right text-[#00D9FF]">
                          {sec.volumeSharePct.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Simulated Order Book & Market Depth Panel */}
          <OrderBookPanel orderBook={orderBook} isSimActive={isSimRunning} />
        </div>

        {/* Right 4 Columns: Floating/Docked Stock Intelligence Panel */}
        <div className="xl:col-span-4 space-y-4">
          <div className="panel-surface rounded-lg p-4 space-y-4 border-[#00D9FF]/25">
            <div className="flex items-start justify-between gap-2 border-b border-white/[0.07] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-base font-bold text-[#00D9FF]">
                    {selectedStock.company.symbol}
                  </span>
                  <span className="text-[11px] text-[#8B9BAC]">
                    {selectedStock.company.sector}
                  </span>
                </div>
                <div className="text-xs text-[#F0F5FA] mt-0.5">
                  {selectedStock.company.company_name}
                </div>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-base font-bold text-[#F0F5FA]">
                  {formatPkr(liveSelected.price)}
                </div>
                <div
                  className={`text-xs ${
                    liveSelected.pct >= 0 ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                  }`}
                >
                  {liveSelected.pct >= 0 ? '▲' : '▼'} {formatPct(liveSelected.pct)}
                </div>
              </div>
            </div>

            {/* Mini Candlestick + Order Blocks Chart */}
            <div>
              <div className="flex items-center justify-between text-[11px] text-[#8B9BAC] mb-1.5">
                <span>Price Action &amp; Est. Order Blocks (55d)</span>
                <span className="font-mono">Vol {formatCompact(selectedStock.volume)}</span>
              </div>
              <div
                ref={intelChartRef}
                className="w-full rounded overflow-hidden border border-white/[0.06]"
              />
            </div>

            {/* Technical Signal Summary */}
            <div className="secondary-surface rounded-md p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#8B9BAC]">Technical Classification</span>
                <span
                  className={`font-mono text-xs font-bold ${getSignalTextColor(
                    selectedStock.signal.classification
                  )}`}
                >
                  {selectedStock.signal.classification} ({selectedStock.signal.score}/100)
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-mono tabular-nums">
                <div>
                  <div className="text-[#8B9BAC] font-sans">RSI 14</div>
                  <div className="text-[#F0F5FA]">
                    {selectedStock.latestRsi14?.toFixed(1) ?? '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[#8B9BAC] font-sans">Vol Ratio</div>
                  <div className="text-[#00D9FF]">{selectedStock.volumeRatio.toFixed(2)}x</div>
                </div>
                <div>
                  <div className="text-[#8B9BAC] font-sans">ATR 14</div>
                  <div className="text-[#F0F5FA]">
                    {selectedStock.latestAtr14?.toFixed(2) ?? '—'}
                  </div>
                </div>
              </div>
            </div>

            {/* Key Levels & Order Blocks Quick List */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#F0F5FA]">
                Key Levels &amp; Estimated Order Blocks
              </div>
              <div className="space-y-1.5 text-[11px] font-mono tabular-nums">
                {selectedStock.supportResistance.slice(0, 3).map((sr) => (
                  <div
                    key={sr.id}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#101820] border border-white/[0.06]"
                  >
                    <span
                      className={
                        sr.type === 'support' ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                      }
                    >
                      {sr.type === 'support' ? 'Support' : 'Resistance'} ({sr.touches}x)
                    </span>
                    <span className="text-[#F0F5FA]">{formatPkr(sr.price)}</span>
                  </div>
                ))}
                {selectedStock.orderBlocks.slice(0, 2).map((ob) => (
                  <div
                    key={ob.id}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#101820] border border-white/[0.06]"
                  >
                    <span className={ob.type === 'bullish' ? 'text-[#00FFA3]' : 'text-[#FF3158]'}>
                      {ob.type === 'bullish' ? 'Bullish OB' : 'Bearish OB'} ({ob.mitigated ? 'Mit' : 'Open'})
                    </span>
                    <span className="text-[#F0F5FA]">
                      {ob.zoneLow.toFixed(1)}–{ob.zoneHigh.toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenTechnical(selectedStock.company.symbol)}
              className="w-full py-2.5 px-4 rounded-md bg-[#00D9FF] text-[#080D12] text-xs font-semibold hover:bg-[#00D9FF]/90 transition-colors flex items-center justify-center gap-1.5"
            >
              Open Full Technical Analysis
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
