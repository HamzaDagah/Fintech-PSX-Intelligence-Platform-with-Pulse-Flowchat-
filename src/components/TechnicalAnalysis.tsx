import {
  BarSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  IChartApi,
  ISeriesApi,
  LineSeries,
  LineStyle,
  SeriesMarker,
  Time,
  createChart,
  createSeriesMarkers,
} from 'lightweight-charts';
import { RotateCcw, Star } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StockAnalytics } from '../types/market';
import {
  formatCompact,
  formatPct,
  formatPkr,
  getSignalTextColor,
} from '../utils/marketProcessing';

interface TechnicalAnalysisProps {
  stocks: StockAnalytics[];
  selectedSymbol: string;
  watchlist: string[];
  onSelectSymbol: (symbol: string) => void;
  onToggleWatchlist: (symbol: string) => void;
}

type ChartStyleMode = 'candlestick' | 'line' | 'ohlc';
type TimeframeKey = '1M' | '3M' | '6M' | '1Y' | 'ALL';

interface IndicatorToggles {
  sma20: boolean;
  sma50: boolean;
  sma200: boolean;
  ema12: boolean;
  ema26: boolean;
  bollinger: boolean;
  vwap: boolean;
  rsi14: boolean;
  macd: boolean;
  atr14: boolean;
  obv: boolean;
  supportResistance: boolean;
  orderBlocks: boolean;
}

interface CrosshairReadout {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export const TechnicalAnalysis: React.FC<TechnicalAnalysisProps> = ({
  stocks,
  selectedSymbol,
  watchlist,
  onSelectSymbol,
  onToggleWatchlist,
}) => {
  const stock = useMemo(
    () => stocks.find((s) => s.company.symbol === selectedSymbol) ?? stocks[0],
    [stocks, selectedSymbol]
  );

  const [chartType, setChartType] = useState<ChartStyleMode>('candlestick');
  const [timeframe, setTimeframe] = useState<TimeframeKey>('6M');
  const [toggles, setToggles] = useState<IndicatorToggles>({
    sma20: true,
    sma50: true,
    sma200: false,
    ema12: false,
    ema26: false,
    bollinger: false,
    vwap: false,
    rsi14: true,
    macd: true,
    atr14: false,
    obv: false,
    supportResistance: true,
    orderBlocks: true,
  });

  const [hoverBar, setHoverBar] = useState<CrosshairReadout | null>(null);

  const mainContainerRef = useRef<HTMLDivElement>(null);
  const rsiContainerRef = useRef<HTMLDivElement>(null);
  const macdContainerRef = useRef<HTMLDivElement>(null);
  const atrContainerRef = useRef<HTMLDivElement>(null);
  const obvContainerRef = useRef<HTMLDivElement>(null);
  const mainChartRef = useRef<IChartApi | null>(null);

  const sliceStartIndex = useMemo(() => {
    const counts: Record<TimeframeKey, number> = {
      '1M': 22,
      '3M': 65,
      '6M': 130,
      '1Y': 252,
      ALL: stock.bars.length,
    };
    return Math.max(0, stock.bars.length - counts[timeframe]);
  }, [stock.bars.length, timeframe]);

  const visibleBars = useMemo(
    () => stock.bars.slice(sliceStartIndex),
    [stock.bars, sliceStartIndex]
  );

  const toggleKey = (key: keyof IndicatorToggles) => {
    setToggles((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    const mainEl = mainContainerRef.current;
    if (!mainEl) return;

    const baseChartOptions = (height: number, showTime: boolean) => ({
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
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(0, 217, 255, 0.45)', width: 1 as const, style: 2 as const },
        horzLine: { color: 'rgba(0, 217, 255, 0.45)', width: 1 as const, style: 2 as const },
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.08)',
        minimumWidth: 72,
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.08)',
        visible: showTime,
      },
      height,
    });

    const hasSubPanels = toggles.rsi14 || toggles.macd || toggles.atr14 || toggles.obv;
    const mainChart = createChart(mainEl, baseChartOptions(390, !hasSubPanels));
    mainChartRef.current = mainChart;

    // Main price series
    let priceSeries:
      | ISeriesApi<'Candlestick'>
      | ISeriesApi<'Line'>
      | ISeriesApi<'Bar'>;

    if (chartType === 'candlestick') {
      priceSeries = mainChart.addSeries(CandlestickSeries, {
        upColor: '#00FFA3',
        downColor: '#FF3158',
        borderUpColor: '#00FFA3',
        borderDownColor: '#FF3158',
        wickUpColor: '#00FFA3',
        wickDownColor: '#FF3158',
      });
      priceSeries.setData(
        visibleBars.map((b) => ({
          time: b.date as Time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        }))
      );
    } else if (chartType === 'ohlc') {
      priceSeries = mainChart.addSeries(BarSeries, {
        upColor: '#00FFA3',
        downColor: '#FF3158',
      });
      priceSeries.setData(
        visibleBars.map((b) => ({
          time: b.date as Time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        }))
      );
    } else {
      priceSeries = mainChart.addSeries(LineSeries, {
        color: '#00D9FF',
        lineWidth: 2,
      });
      priceSeries.setData(
        visibleBars.map((b) => ({
          time: b.date as Time,
          value: b.close,
        }))
      );
    }

    // Volume histogram at bottom of main pane
    const volSeries = mainChart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    });
    mainChart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    volSeries.setData(
      visibleBars.map((b) => ({
        time: b.date as Time,
        value: b.volume,
        color: b.close >= b.open ? 'rgba(0, 255, 163, 0.25)' : 'rgba(255, 49, 88, 0.25)',
      }))
    );

    const addOverlayLine = (
      values: (number | null)[],
      color: string,
      title: string,
      lineStyle: LineStyle = LineStyle.Solid
    ) => {
      const data = visibleBars
        .map((b, i) => {
          const val = values[sliceStartIndex + i];
          return val !== null ? { time: b.date as Time, value: val } : null;
        })
        .filter((d): d is { time: Time; value: number } => d !== null);

      if (data.length === 0) return;
      const s = mainChart.addSeries(LineSeries, {
        color,
        lineWidth: 1,
        lineStyle,
        title,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      s.setData(data);
    };

    if (toggles.sma20) addOverlayLine(stock.indicators.sma20, '#00D9FF', 'SMA20');
    if (toggles.sma50) addOverlayLine(stock.indicators.sma50, '#F59E0B', 'SMA50');
    if (toggles.sma200) addOverlayLine(stock.indicators.sma200, '#A855F7', 'SMA200');
    if (toggles.ema12) addOverlayLine(stock.indicators.ema12, '#38BDF8', 'EMA12', LineStyle.Dashed);
    if (toggles.ema26) addOverlayLine(stock.indicators.ema26, '#FB7185', 'EMA26', LineStyle.Dashed);
    if (toggles.vwap) addOverlayLine(stock.indicators.vwap, '#EC4899', 'VWAP20', LineStyle.Dotted);

    if (toggles.bollinger) {
      addOverlayLine(stock.indicators.bbUpper, 'rgba(168, 85, 247, 0.85)', 'BB Upper', LineStyle.Dashed);
      addOverlayLine(stock.indicators.bbMiddle, 'rgba(168, 85, 247, 0.45)', 'BB Mid', LineStyle.Dotted);
      addOverlayLine(stock.indicators.bbLower, 'rgba(168, 85, 247, 0.85)', 'BB Lower', LineStyle.Dashed);
    }

    // Draw Support & Resistance Levels
    if (toggles.supportResistance) {
      stock.supportResistance.forEach((lvl) => {
        priceSeries.createPriceLine({
          price: lvl.price,
          color: lvl.type === 'support' ? 'rgba(0, 255, 163, 0.65)' : 'rgba(255, 49, 88, 0.65)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: `${lvl.type === 'support' ? 'SUP' : 'RES'} (${lvl.touches}x)`,
        });
      });
    }

    // Draw Algorithmic Order Block Zones + Markers
    if (toggles.orderBlocks) {
      const visibleDateSet = new Set(visibleBars.map((b) => b.date));
      const obMarkers: SeriesMarker<Time>[] = [];

      stock.orderBlocks.slice(0, 4).forEach((ob) => {
        const baseColor =
          ob.type === 'bullish'
            ? ob.mitigated
              ? 'rgba(0, 255, 163, 0.25)'
              : 'rgba(0, 255, 163, 0.8)'
            : ob.mitigated
              ? 'rgba(255, 49, 88, 0.25)'
              : 'rgba(255, 49, 88, 0.8)';

        priceSeries.createPriceLine({
          price: ob.zoneHigh,
          color: baseColor,
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: false,
          title: `${ob.type === 'bullish' ? 'Bull OB' : 'Bear OB'} ${ob.mitigated ? '(Mit)' : '(Open)'}`,
        });
        priceSeries.createPriceLine({
          price: ob.zoneLow,
          color: baseColor,
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: false,
        });

        if (visibleDateSet.has(ob.formationDate)) {
          obMarkers.push({
            time: ob.formationDate as Time,
            position: ob.type === 'bullish' ? 'belowBar' : 'aboveBar',
            color: ob.type === 'bullish' ? '#00FFA3' : '#FF3158',
            shape: ob.type === 'bullish' ? 'arrowUp' : 'arrowDown',
            text: ob.type === 'bullish' ? 'OB+' : 'OB-',
          });
        }
      });

      if (obMarkers.length > 0) {
        obMarkers.sort((a, b) => String(a.time).localeCompare(String(b.time)));
        createSeriesMarkers(priceSeries, obMarkers);
      }
    }

    mainChart.timeScale().fitContent();

    // Crosshair hover OHLCV readout
    const barByDate = new Map(visibleBars.map((b) => [b.date, b]));
    mainChart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoverBar(null);
        return;
      }
      const match = barByDate.get(String(param.time));
      if (match) {
        setHoverBar({
          date: match.date,
          open: match.open,
          high: match.high,
          low: match.low,
          close: match.close,
          volume: match.volume,
        });
      }
    });

    // Sub-charts
    const subCharts: IChartApi[] = [];
    const activeSubKeys = (['rsi14', 'macd', 'atr14', 'obv'] as const).filter((k) => toggles[k]);
    const lastSubKey = activeSubKeys[activeSubKeys.length - 1];

    if (toggles.rsi14 && rsiContainerRef.current) {
      const rsiChart = createChart(
        rsiContainerRef.current,
        baseChartOptions(125, lastSubKey === 'rsi14')
      );
      const rsiSeries = rsiChart.addSeries(LineSeries, {
        color: '#00D9FF',
        lineWidth: 2,
      });
      const data = visibleBars
        .map((b, i) => {
          const val = stock.indicators.rsi14[sliceStartIndex + i];
          return val !== null ? { time: b.date as Time, value: val } : null;
        })
        .filter((d): d is { time: Time; value: number } => d !== null);
      rsiSeries.setData(data);
      rsiSeries.createPriceLine({
        price: 70,
        color: 'rgba(255, 49, 88, 0.5)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
      });
      rsiSeries.createPriceLine({
        price: 30,
        color: 'rgba(0, 255, 163, 0.5)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
      });
      rsiChart.timeScale().fitContent();
      subCharts.push(rsiChart);
    }

    if (toggles.macd && macdContainerRef.current) {
      const macdChart = createChart(
        macdContainerRef.current,
        baseChartOptions(130, lastSubKey === 'macd')
      );
      const histSeries = macdChart.addSeries(HistogramSeries, {});
      histSeries.setData(
        visibleBars
          .map((b, i) => {
            const val = stock.indicators.macdHistogram[sliceStartIndex + i];
            return val !== null
              ? {
                  time: b.date as Time,
                  value: val,
                  color: val >= 0 ? 'rgba(0, 255, 163, 0.45)' : 'rgba(255, 49, 88, 0.45)',
                }
              : null;
          })
          .filter((d): d is { time: Time; value: number; color: string } => d !== null)
      );
      const macdLine = macdChart.addSeries(LineSeries, { color: '#00D9FF', lineWidth: 1 });
      macdLine.setData(
        visibleBars
          .map((b, i) => {
            const val = stock.indicators.macdLine[sliceStartIndex + i];
            return val !== null ? { time: b.date as Time, value: val } : null;
          })
          .filter((d): d is { time: Time; value: number } => d !== null)
      );
      const sigLine = macdChart.addSeries(LineSeries, { color: '#F59E0B', lineWidth: 1 });
      sigLine.setData(
        visibleBars
          .map((b, i) => {
            const val = stock.indicators.macdSignal[sliceStartIndex + i];
            return val !== null ? { time: b.date as Time, value: val } : null;
          })
          .filter((d): d is { time: Time; value: number } => d !== null)
      );
      macdChart.timeScale().fitContent();
      subCharts.push(macdChart);
    }

    if (toggles.atr14 && atrContainerRef.current) {
      const atrChart = createChart(
        atrContainerRef.current,
        baseChartOptions(115, lastSubKey === 'atr14')
      );
      const atrSeries = atrChart.addSeries(LineSeries, { color: '#A855F7', lineWidth: 2 });
      atrSeries.setData(
        visibleBars
          .map((b, i) => {
            const val = stock.indicators.atr14[sliceStartIndex + i];
            return val !== null ? { time: b.date as Time, value: val } : null;
          })
          .filter((d): d is { time: Time; value: number } => d !== null)
      );
      atrChart.timeScale().fitContent();
      subCharts.push(atrChart);
    }

    if (toggles.obv && obvContainerRef.current) {
      const obvChart = createChart(
        obvContainerRef.current,
        baseChartOptions(115, lastSubKey === 'obv')
      );
      const obvSeries = obvChart.addSeries(LineSeries, {
        color: '#00FFA3',
        lineWidth: 2,
        priceFormat: { type: 'volume' },
      });
      obvSeries.setData(
        visibleBars.map((b, i) => ({
          time: b.date as Time,
          value: stock.indicators.obv[sliceStartIndex + i],
        }))
      );
      obvChart.timeScale().fitContent();
      subCharts.push(obvChart);
    }

    // Sync time scales across main chart and sub-charts
    let isSyncing = false;
    const allCharts = [mainChart, ...subCharts];
    allCharts.forEach((src) => {
      src.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (isSyncing || !range) return;
        isSyncing = true;
        allCharts.forEach((dst) => {
          if (dst !== src) {
            dst.timeScale().setVisibleLogicalRange(range);
          }
        });
        isSyncing = false;
      });
    });

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        allCharts.forEach((c) => c.applyOptions({ width: w }));
      }
    });
    ro.observe(mainEl);

    return () => {
      ro.disconnect();
      allCharts.forEach((c) => c.remove());
      mainChartRef.current = null;
    };
  }, [stock, visibleBars, sliceStartIndex, chartType, toggles]);

  const latestBar = stock.bars[stock.bars.length - 1];
  const displayBar = hoverBar ?? {
    date: latestBar.date,
    open: latestBar.open,
    high: latestBar.high,
    low: latestBar.low,
    close: latestBar.close,
    volume: latestBar.volume,
  };
  const inWatchlist = watchlist.includes(stock.company.symbol);

  const overlayChips: { key: keyof IndicatorToggles; label: string; color: string }[] = [
    { key: 'sma20', label: 'SMA 20', color: '#00D9FF' },
    { key: 'sma50', label: 'SMA 50', color: '#F59E0B' },
    { key: 'sma200', label: 'SMA 200', color: '#A855F7' },
    { key: 'ema12', label: 'EMA 12', color: '#38BDF8' },
    { key: 'ema26', label: 'EMA 26', color: '#FB7185' },
    { key: 'bollinger', label: 'Bollinger (20,2)', color: '#A855F7' },
    { key: 'vwap', label: 'VWAP (20)', color: '#EC4899' },
    { key: 'supportResistance', label: 'Support / Resistance', color: '#00FFA3' },
    { key: 'orderBlocks', label: 'Order Blocks', color: '#00FFA3' },
    { key: 'rsi14', label: 'RSI 14', color: '#00D9FF' },
    { key: 'macd', label: 'MACD', color: '#F59E0B' },
    { key: 'atr14', label: 'ATR 14', color: '#A855F7' },
    { key: 'obv', label: 'OBV', color: '#00FFA3' },
  ];

  return (
    <div className="space-y-5">
      {/* Header & Stock Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={stock.company.symbol}
            onChange={(e) => onSelectSymbol(e.target.value)}
            aria-label="Select PSX stock for technical analysis"
            className="h-10 px-3 rounded-md bg-[#151D29] border border-white/[0.12] font-mono text-sm font-semibold text-[#00D9FF] focus:outline-none focus:border-[#00D9FF]"
          >
            {stocks.map((s) => (
              <option key={s.company.symbol} value={s.company.symbol}>
                {s.company.symbol} — {s.company.company_name}
              </option>
            ))}
          </select>

          <div className="font-mono tabular-nums">
            <span className="text-xl font-bold text-[#F0F5FA]">
              {formatPkr(stock.latestPrice)}
            </span>
            <span
              className={`ml-2.5 text-sm font-medium ${
                stock.percentChange >= 0 ? 'text-[#00FFA3]' : 'text-[#FF3158]'
              }`}
            >
              {stock.percentChange >= 0 ? '▲' : '▼'} {formatPct(stock.percentChange)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onToggleWatchlist(stock.company.symbol)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium border flex items-center gap-1.5 transition-colors ${
              inWatchlist
                ? 'bg-[#00FFA3]/12 border-[#00FFA3]/40 text-[#00FFA3]'
                : 'bg-[#101820] border-white/[0.1] text-[#8B9BAC] hover:text-[#F0F5FA]'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            {inWatchlist ? 'Watched' : 'Watchlist'}
          </button>
        </div>

        {/* Chart Style & Timeframe Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#101820] border border-white/[0.08]">
            {(
              [
                { id: 'candlestick', label: 'Candles' },
                { id: 'ohlc', label: 'OHLC' },
                { id: 'line', label: 'Line' },
              ] as { id: ChartStyleMode; label: string }[]
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setChartType(mode.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  chartType === mode.id
                    ? 'bg-[#151D29] text-[#00D9FF] border border-[#00D9FF]/30'
                    : 'text-[#8B9BAC] hover:text-[#F0F5FA]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-md bg-[#101820] border border-white/[0.08]">
            {(['1M', '3M', '6M', '1Y', 'ALL'] as TimeframeKey[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-2.5 py-1 text-xs font-mono rounded transition-colors ${
                  timeframe === tf
                    ? 'bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/40'
                    : 'text-[#8B9BAC] hover:text-[#F0F5FA]'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => mainChartRef.current?.timeScale().fitContent()}
            title="Reset chart zoom"
            className="p-2 rounded-md bg-[#101820] border border-white/[0.08] text-[#8B9BAC] hover:text-[#F0F5FA]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Indicator Toggle Toolbar */}
      <div className="panel-surface rounded-lg p-3 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-[#8B9BAC] mr-2 font-medium">Indicators &amp; Zones:</span>
        {overlayChips.map((chip) => {
          const active = toggles[chip.key];
          return (
            <button
              key={chip.key}
              type="button"
              onClick={() => toggleKey(chip.key)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                active
                  ? 'bg-[#101820] text-[#F0F5FA] border-white/[0.22]'
                  : 'bg-transparent text-[#8B9BAC] border-white/[0.06] hover:text-[#F0F5FA]'
              }`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: active ? chip.color : '#475569' }}
              />
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Main Chart + Technical Signal Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Candlestick & Synchronized Indicator Panels */}
        <div className="xl:col-span-8 panel-surface rounded-lg p-3.5 space-y-2">
          {/* Live Crosshair OHLCV Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1 text-xs font-mono tabular-nums">
            <div className="flex flex-wrap items-center gap-3 text-[#8B9BAC]">
              <span className="text-[#F0F5FA] font-semibold">{displayBar.date}</span>
              <span>
                O <strong className="text-[#F0F5FA]">{displayBar.open.toFixed(2)}</strong>
              </span>
              <span>
                H <strong className="text-[#00FFA3]">{displayBar.high.toFixed(2)}</strong>
              </span>
              <span>
                L <strong className="text-[#FF3158]">{displayBar.low.toFixed(2)}</strong>
              </span>
              <span>
                C <strong className="text-[#F0F5FA]">{displayBar.close.toFixed(2)}</strong>
              </span>
              <span>
                Vol <strong className="text-[#00D9FF]">{formatCompact(displayBar.volume)}</strong>
              </span>
            </div>
            <div className="text-[11px] text-[#8B9BAC]">
              {stock.company.sector}
            </div>
          </div>

          <div
            ref={mainContainerRef}
            className="w-full rounded overflow-hidden border border-white/[0.06]"
          />

          {toggles.rsi14 && (
            <div className="pt-1">
              <div className="text-[11px] font-mono text-[#8B9BAC] px-1 mb-1 flex justify-between">
                <span>RSI (14) Wilder</span>
                <span className="text-[#00D9FF]">
                  Latest: {stock.latestRsi14 !== null ? stock.latestRsi14.toFixed(2) : '—'}
                </span>
              </div>
              <div
                ref={rsiContainerRef}
                className="w-full rounded overflow-hidden border border-white/[0.06]"
              />
            </div>
          )}

          {toggles.macd && (
            <div className="pt-1">
              <div className="text-[11px] font-mono text-[#8B9BAC] px-1 mb-1 flex justify-between">
                <span>MACD (12, 26, 9)</span>
                <span className="text-[#F59E0B]">
                  MACD {stock.latestMacd?.toFixed(2) ?? '—'} · Sig{' '}
                  {stock.latestMacdSignal?.toFixed(2) ?? '—'}
                </span>
              </div>
              <div
                ref={macdContainerRef}
                className="w-full rounded overflow-hidden border border-white/[0.06]"
              />
            </div>
          )}

          {toggles.atr14 && (
            <div className="pt-1">
              <div className="text-[11px] font-mono text-[#8B9BAC] px-1 mb-1 flex justify-between">
                <span>ATR (14) Volatility</span>
                <span className="text-[#A855F7]">
                  Latest: {stock.latestAtr14 !== null ? stock.latestAtr14.toFixed(2) : '—'}
                </span>
              </div>
              <div
                ref={atrContainerRef}
                className="w-full rounded overflow-hidden border border-white/[0.06]"
              />
            </div>
          )}

          {toggles.obv && (
            <div className="pt-1">
              <div className="text-[11px] font-mono text-[#8B9BAC] px-1 mb-1 flex justify-between">
                <span>On-Balance Volume (OBV)</span>
                <span className="text-[#00FFA3]">
                  Latest: {formatCompact(stock.latestObv)}
                </span>
              </div>
              <div
                ref={obvContainerRef}
                className="w-full rounded overflow-hidden border border-white/[0.06]"
              />
            </div>
          )}
        </div>

        {/* Right: Rule-Based Technical Signal Engine & Indicator Values */}
        <div className="xl:col-span-4 space-y-4">
          <div className="panel-surface rounded-lg p-4 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs text-[#8B9BAC]">Rule-Based Technical Score</div>
                <div
                  className={`font-display text-lg font-bold mt-0.5 ${getSignalTextColor(
                    stock.signal.classification
                  )}`}
                >
                  {stock.signal.classification}
                </div>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-2xl font-bold text-[#F0F5FA]">{stock.signal.score}</div>
                <div className="text-[11px] text-[#8B9BAC]">out of 100</div>
              </div>
            </div>

            {/* Score gauge bar */}
            <div className="h-2 rounded-full bg-[#101820] overflow-hidden border border-white/[0.06]">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${stock.signal.score}%`,
                  backgroundColor:
                    stock.signal.score >= 60
                      ? '#00FFA3'
                      : stock.signal.score <= 40
                        ? '#FF3158'
                        : '#00D9FF',
                }}
              />
            </div>

            <p className="text-xs text-[#8B9BAC] leading-relaxed">{stock.signal.explanation}</p>

            {/* Factor Breakdown */}
            <div className="space-y-2 pt-2 border-t border-white/[0.07]">
              <div className="text-xs font-semibold text-[#F0F5FA]">Contributing Factors</div>
              {stock.signal.factors.map((f) => (
                <div
                  key={f.name}
                  className="secondary-surface rounded-md p-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#F0F5FA]">{f.name}</span>
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        f.bias === 'bullish'
                          ? 'text-[#00FFA3]'
                          : f.bias === 'bearish'
                            ? 'text-[#FF3158]'
                            : 'text-[#00D9FF]'
                      }`}
                    >
                      {f.impact > 0 ? `+${f.impact}` : f.impact} pts
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[#00D9FF]">{f.value}</div>
                  <div className="text-[11px] text-[#8B9BAC] leading-snug">{f.detail}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Snapshot Table of All 11 Calculated Indicators */}
          <div className="panel-surface rounded-lg p-4">
            <h2 className="font-display text-sm font-semibold text-[#F0F5FA] mb-3">
              Calculated Indicator Values
            </h2>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
              {[
                { label: 'SMA 20', val: stock.latestSma20?.toFixed(2) ?? '—' },
                { label: 'SMA 50', val: stock.latestSma50?.toFixed(2) ?? '—' },
                { label: 'SMA 200', val: stock.latestSma200?.toFixed(2) ?? '—' },
                {
                  label: 'EMA 12 / 26',
                  val: `${stock.indicators.ema12[stock.bars.length - 1]?.toFixed(1) ?? '—'} / ${
                    stock.indicators.ema26[stock.bars.length - 1]?.toFixed(1) ?? '—'
                  }`,
                },
                { label: 'RSI (14)', val: stock.latestRsi14?.toFixed(2) ?? '—' },
                { label: 'ATR (14)', val: stock.latestAtr14?.toFixed(2) ?? '—' },
                { label: 'VWAP (20)', val: stock.latestVwap?.toFixed(2) ?? '—' },
                { label: 'OBV', val: formatCompact(stock.latestObv) },
              ].map((row) => (
                <div key={row.label} className="secondary-surface rounded p-2">
                  <div className="text-[10px] text-[#8B9BAC] font-sans">{row.label}</div>
                  <div className="text-[#F0F5FA] mt-0.5">{row.val}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Support/Resistance & Algorithmic Order Blocks Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Support & Resistance */}
        <div className="panel-surface rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-white/[0.07]">
            <h2 className="font-display text-sm font-semibold text-[#F0F5FA]">
              Support &amp; Resistance Pivot Zones
            </h2>
            <p className="text-[11px] text-[#8B9BAC]">
              Derived from 4-bar swing high/low clusters within 1.5% tolerance bands
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-[11px] text-[#8B9BAC]">
                  <th className="py-2 px-4 font-medium">Type</th>
                  <th className="py-2 px-3 font-medium text-right">Pivot Price</th>
                  <th className="py-2 px-3 font-medium text-right">Zone Band</th>
                  <th className="py-2 px-3 font-medium text-right">Touches</th>
                  <th className="py-2 px-4 font-medium text-right">Last Test</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                {stock.supportResistance.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 px-4 text-center text-[#8B9BAC] font-sans">
                      No significant swing clusters identified.
                    </td>
                  </tr>
                ) : (
                  stock.supportResistance.map((lvl) => (
                    <tr key={lvl.id} className="hover:bg-white/[0.03]">
                      <td
                        className={`py-2.5 px-4 font-sans font-medium capitalize ${
                          lvl.type === 'support' ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                        }`}
                      >
                        {lvl.type} ({lvl.strength})
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#F0F5FA]">
                        {lvl.price.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#8B9BAC]">
                        {lvl.zoneLow.toFixed(2)}–{lvl.zoneHigh.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#F0F5FA]">{lvl.touches}</td>
                      <td className="py-2.5 px-4 text-right text-[#8B9BAC]">
                        {lvl.lastTouchedDate}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Algorithmic Order Blocks */}
        <div className="panel-surface rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-white/[0.07]">
            <h2 className="font-display text-sm font-semibold text-[#F0F5FA]">
              Algorithmically Estimated Order Blocks
            </h2>
            <p className="text-[11px] text-[#8B9BAC]">
              Opposing candles preceding ≥1.45× ATR14 breakout displacement (educational heuristic, not verified institutional orders)
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-[11px] text-[#8B9BAC]">
                  <th className="py-2 px-4 font-medium">Zone Type</th>
                  <th className="py-2 px-3 font-medium text-right">Boundaries</th>
                  <th className="py-2 px-3 font-medium text-right">Formation</th>
                  <th className="py-2 px-3 font-medium text-right">Impulse</th>
                  <th className="py-2 px-4 font-medium text-right">Mitigation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                {stock.orderBlocks.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 px-4 text-center text-[#8B9BAC] font-sans">
                      No recent order block formations detected in lookback window.
                    </td>
                  </tr>
                ) : (
                  stock.orderBlocks.map((ob) => (
                    <tr key={ob.id} className="hover:bg-white/[0.03]">
                      <td
                        className={`py-2.5 px-4 font-sans font-medium capitalize ${
                          ob.type === 'bullish' ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                        }`}
                      >
                        {ob.type} OB
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#F0F5FA]">
                        {ob.zoneLow.toFixed(2)} – {ob.zoneHigh.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#8B9BAC]">
                        {ob.formationDate}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right ${
                          ob.displacementPct >= 0 ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                        }`}
                      >
                        {ob.displacementPct >= 0 ? '+' : ''}
                        {ob.displacementPct.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-4 text-right font-sans">
                        <span
                          className={
                            ob.mitigated ? 'text-[#8B9BAC]' : 'text-[#00D9FF] font-medium'
                          }
                        >
                          {ob.mitigated ? `Mitigated (${ob.mitigationDate})` : 'Unmitigated'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
