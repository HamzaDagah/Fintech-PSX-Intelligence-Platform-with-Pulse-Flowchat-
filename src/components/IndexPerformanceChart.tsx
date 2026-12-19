import {
  AreaSeries,
  ColorType,
  CrosshairMode,
  IChartApi,
  ISeriesApi,
  LineSeries,
  Time,
  createChart,
} from 'lightweight-charts';
import { RotateCcw } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MarketIndexSummary } from '../types/market';
import { formatNumber, formatPct } from '../utils/marketProcessing';

interface IndexPerformanceChartProps {
  indices: MarketIndexSummary[];
}

type PeriodKey = '1D' | '1W' | '1M' | '3M' | '6M' | '1Y' | '5Y';

export const IndexPerformanceChart: React.FC<IndexPerformanceChartProps> = ({ indices }) => {
  const [selectedId, setSelectedId] = useState<'KSE100' | 'KSE30' | 'KSEALL'>('KSE100');
  const [chartMode, setChartMode] = useState<'area' | 'line'>('area');
  const [period, setPeriod] = useState<PeriodKey>('1Y');
  const [hoverInfo, setHoverInfo] = useState<{ label: string; value: number } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const activeIndex = useMemo(
    () => indices.find((idx) => idx.id === selectedId) ?? indices[0],
    [indices, selectedId]
  );

  // Build period-filtered data points
  const chartPoints = useMemo(() => {
    const series = activeIndex.series;
    if (period === '1D') {
      // Deterministic intraday curve bounded by latest session OHLC
      const latest = series[series.length - 1];
      const steps = 48; // 09:30 to 15:30 PKT
      const pts: { time: Time; value: number; displayDate: string }[] = [];
      const baseTs = Math.floor(new Date(`${latest.date}T09:30:00Z`).getTime() / 1000);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const wave = Math.sin(t * Math.PI * 2.4) * 0.35 + Math.cos(t * Math.PI * 5) * 0.15;
        const raw = latest.open + (latest.close - latest.open) * t + wave * (latest.high - latest.low) * 0.35;
        const clamped = Math.max(latest.low, Math.min(latest.high, raw));
        const val = i === 0 ? latest.open : i === steps ? latest.close : Math.round(clamped * 100) / 100;
        const ts = (baseTs + i * 450) as Time;
        const d = new Date(Number(ts) * 1000);
        pts.push({
          time: ts,
          value: val,
          displayDate: `${latest.date} ${String(d.getUTCHours()).padStart(2, '0')}:${String(
            d.getUTCMinutes()
          ).padStart(2, '0')} PKT (Sim Intraday)`,
        });
      }
      return pts;
    }

    const sliceCounts: Record<Exclude<PeriodKey, '1D'>, number> = {
      '1W': 6,
      '1M': 22,
      '3M': 65,
      '6M': 130,
      '1Y': 252,
      '5Y': series.length,
    };
    const sliced = series.slice(-sliceCounts[period]);
    return sliced.map((p) => ({
      time: p.date as Time,
      value: p.close,
      displayDate: p.date,
    }));
  }, [activeIndex, period]);

  const periodReturn = useMemo(() => {
    if (chartPoints.length < 2) return { abs: 0, pct: 0 };
    const first = chartPoints[0].value;
    const last = chartPoints[chartPoints.length - 1].value;
    const abs = last - first;
    const pct = first ? (abs / first) * 100 : 0;
    return { abs, pct };
  }, [chartPoints]);

  useEffect(() => {
    const el = containerRef.current;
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
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(0, 217, 255, 0.45)', width: 1, style: 2 },
        horzLine: { color: 'rgba(0, 217, 255, 0.45)', width: 1, style: 2 },
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.08)',
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.08)',
        timeVisible: period === '1D',
      },
      height: 310,
    });

    chartRef.current = chart;

    const isPositive = periodReturn.abs >= 0;
    const strokeColor = isPositive ? '#00FFA3' : '#FF3158';

    let seriesApi: ISeriesApi<'Area'> | ISeriesApi<'Line'>;
    if (chartMode === 'area') {
      seriesApi = chart.addSeries(AreaSeries, {
        lineColor: strokeColor,
        topColor: isPositive ? 'rgba(0, 255, 163, 0.28)' : 'rgba(255, 49, 88, 0.28)',
        bottomColor: isPositive ? 'rgba(0, 255, 163, 0.01)' : 'rgba(255, 49, 88, 0.01)',
        lineWidth: 2,
      });
    } else {
      seriesApi = chart.addSeries(LineSeries, {
        color: strokeColor,
        lineWidth: 2,
      });
    }

    seriesApi.setData(chartPoints.map((pt) => ({ time: pt.time, value: pt.value })));
    chart.timeScale().fitContent();

    const lookup = new Map<string, string>();
    chartPoints.forEach((pt) => lookup.set(String(pt.time), pt.displayDate));

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || !param.seriesData) {
        setHoverInfo(null);
        return;
      }
      const dataPoint = param.seriesData.get(seriesApi) as { value?: number } | undefined;
      if (dataPoint && typeof dataPoint.value === 'number') {
        setHoverInfo({
          label: lookup.get(String(param.time)) ?? String(param.time),
          value: dataPoint.value,
        });
      }
    });

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        chart.applyOptions({ width: Math.floor(entry.contentRect.width) });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [chartPoints, chartMode, period, periodReturn.abs]);

  return (
    <div className="panel-surface rounded-lg p-4 lg:p-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 rounded-md bg-[#101820] border border-white/[0.07]">
              {indices.map((idx) => (
                <button
                  key={idx.id}
                  type="button"
                  onClick={() => setSelectedId(idx.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    selectedId === idx.id
                      ? 'bg-[#151D29] text-[#00D9FF] border border-[#00D9FF]/30'
                      : 'text-[#8B9BAC] hover:text-[#F0F5FA]'
                  }`}
                >
                  {idx.name}
                </button>
              ))}
            </div>

            <div className="font-mono tabular-nums text-sm">
              <span className="text-[#F0F5FA] font-semibold">
                {formatNumber(hoverInfo ? hoverInfo.value : activeIndex.value)}
              </span>
              <span
                className={`ml-2 text-xs ${
                  periodReturn.abs >= 0 ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                }`}
              >
                {periodReturn.abs >= 0 ? '▲' : '▼'} {periodReturn.abs >= 0 ? '+' : ''}
                {formatNumber(periodReturn.abs)} ({formatPct(periodReturn.pct)}) · {period}
              </span>
            </div>
          </div>

          <div className="text-xs text-[#8B9BAC] mt-1.5 font-mono tabular-nums">
            {hoverInfo
              ? `Crosshair: ${hoverInfo.label}`
              : `Latest Session: ${activeIndex.lastDate} · Drag to pan, scroll to zoom`}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#101820] border border-white/[0.07]">
            {(['area', 'line'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setChartMode(m)}
                className={`px-2.5 py-1 text-xs font-medium rounded capitalize transition-colors whitespace-nowrap ${
                  chartMode === m
                    ? 'bg-[#151D29] text-[#F0F5FA] border border-white/[0.12]'
                    : 'text-[#8B9BAC] hover:text-[#F0F5FA]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-md bg-[#101820] border border-white/[0.07]">
            {(['1D', '1W', '1M', '3M', '6M', '1Y', '5Y'] as PeriodKey[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-2 py-1 text-xs font-mono rounded transition-colors whitespace-nowrap ${
                  period === p
                    ? 'bg-[#00D9FF]/15 text-[#00D9FF] border border-[#00D9FF]/40'
                    : 'text-[#8B9BAC] hover:text-[#F0F5FA]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => chartRef.current?.timeScale().fitContent()}
            title="Reset chart zoom"
            className="p-2 rounded-md bg-[#101820] border border-white/[0.07] text-[#8B9BAC] hover:text-[#F0F5FA] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="w-full rounded-md overflow-hidden border border-white/[0.06]"
      />
    </div>
  );
};
