import { AreaSeries, ColorType, Time, createChart } from 'lightweight-charts';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PortfolioHolding, PsxSector, StockAnalytics } from '../types/market';
import { formatPct, formatPkr } from '../utils/marketProcessing';

interface PortfolioTrackerProps {
  stocks: StockAnalytics[];
  holdings: PortfolioHolding[];
  onAddHolding: (symbol: string, purchasePrice: number, quantity: number, purchaseDate: string) => void;
  onRemoveHolding: (id: string) => void;
  onResetDemoPortfolio: () => void;
  onOpenTechnical: (symbol: string) => void;
}

const ALLOC_COLORS = [
  '#00D9FF',
  '#00FFA3',
  '#A855F7',
  '#F59E0B',
  '#38BDF8',
  '#EC4899',
  '#22C55E',
  '#FB7185',
];

export const PortfolioTracker: React.FC<PortfolioTrackerProps> = ({
  stocks,
  holdings,
  onAddHolding,
  onRemoveHolding,
  onResetDemoPortfolio,
  onOpenTechnical,
}) => {
  const [symbol, setSymbol] = useState(stocks[0]?.company.symbol ?? 'HBL');
  const [purchasePrice, setPurchasePrice] = useState(
    (stocks[0]?.latestPrice ?? 150).toFixed(2)
  );
  const [quantity, setQuantity] = useState('200');
  const [purchaseDate, setPurchaseDate] = useState(stocks[0]?.lastDate ?? '2026-10-01');
  const [formError, setFormError] = useState<string | null>(null);

  const stockMap = useMemo(() => {
    const m = new Map<string, StockAnalytics>();
    stocks.forEach((s) => m.set(s.company.symbol, s));
    return m;
  }, [stocks]);

  const handleSymbolChange = (nextSym: string) => {
    setSymbol(nextSym);
    const st = stockMap.get(nextSym);
    if (st) {
      setPurchasePrice(st.latestPrice.toFixed(2));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(purchasePrice);
    const qty = Number(quantity);
    if (!Number.isFinite(price) || price <= 0) {
      setFormError('Purchase price must be greater than 0.');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError('Quantity must be greater than 0.');
      return;
    }
    if (!purchaseDate) {
      setFormError('Select a purchase date.');
      return;
    }
    setFormError(null);
    onAddHolding(symbol, price, Math.round(qty), purchaseDate);
  };

  // Enrich holdings with live valuation
  const enriched = useMemo(() => {
    const rows = holdings.map((h) => {
      const st = stockMap.get(h.symbol);
      const latestPrice = st?.latestPrice ?? h.purchasePrice;
      const invested = h.purchasePrice * h.quantity;
      const currentValue = latestPrice * h.quantity;
      const unrealizedPnl = currentValue - invested;
      const returnPct = invested > 0 ? (unrealizedPnl / invested) * 100 : 0;
      return {
        ...h,
        companyName: st?.company.company_name ?? h.symbol,
        sector: (st?.company.sector ?? 'Other') as PsxSector | 'Other',
        latestPrice,
        invested,
        currentValue,
        unrealizedPnl,
        returnPct,
      };
    });

    const totalInvested = rows.reduce((s, r) => s + r.invested, 0);
    const totalValue = rows.reduce((s, r) => s + r.currentValue, 0);
    const totalPnl = totalValue - totalInvested;
    const totalReturnPct = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;

    const withWeight = rows.map((r) => ({
      ...r,
      weightPct: totalValue > 0 ? (r.currentValue / totalValue) * 100 : 0,
    }));

    // Sector allocation
    const secMap = new Map<string, number>();
    withWeight.forEach((r) => {
      secMap.set(r.sector, (secMap.get(r.sector) ?? 0) + r.currentValue);
    });
    const sectorAlloc = Array.from(secMap.entries())
      .map(([sec, val], i) => ({
        sector: sec,
        value: val,
        pct: totalValue > 0 ? (val / totalValue) * 100 : 0,
        color: ALLOC_COLORS[i % ALLOC_COLORS.length],
      }))
      .sort((a, b) => b.value - a.value);

    return {
      rows: withWeight,
      totalInvested,
      totalValue,
      totalPnl,
      totalReturnPct,
      sectorAlloc,
    };
  }, [holdings, stockMap]);

  // Historical Portfolio Performance Series (last 90 sessions based on current holdings)
  const perfSeries = useMemo(() => {
    if (holdings.length === 0 || stocks.length === 0) return [];
    const baseDates = stocks[0].bars.slice(-90).map((b) => b.date);
    return baseDates.map((date) => {
      let dayValue = 0;
      holdings.forEach((h) => {
        const st = stockMap.get(h.symbol);
        if (!st) return;
        const bar = st.bars.find((b) => b.date === date) ?? st.bars[st.bars.length - 1];
        dayValue += (bar?.close ?? h.purchasePrice) * h.quantity;
      });
      return { time: date as Time, value: Math.round(dayValue * 100) / 100 };
    });
  }, [holdings, stocks, stockMap]);

  const perfChartRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = perfChartRef.current;
    if (!el || perfSeries.length === 0) return;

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
      rightPriceScale: { borderColor: 'rgba(255, 255, 255, 0.08)' },
      timeScale: { borderColor: 'rgba(255, 255, 255, 0.08)' },
      height: 230,
    });

    const pos = enriched.totalPnl >= 0;
    const area = chart.addSeries(AreaSeries, {
      lineColor: pos ? '#00FFA3' : '#FF3158',
      topColor: pos ? 'rgba(0, 255, 163, 0.28)' : 'rgba(255, 49, 88, 0.28)',
      bottomColor: pos ? 'rgba(0, 255, 163, 0.02)' : 'rgba(255, 49, 88, 0.02)',
      lineWidth: 2,
    });
    area.setData(perfSeries);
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
  }, [perfSeries, enriched.totalPnl]);

  // Donut arcs for sector allocation
  const donutArcs = useMemo(() => {
    const r = 48;
    const c = 2 * Math.PI * r;
    let offset = 0;
    return enriched.sectorAlloc.map((item) => {
      const len = (item.pct / 100) * c;
      const arc = { ...item, r, c, len, offset };
      offset += len;
      return arc;
    });
  }, [enriched.sectorAlloc]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#F0F5FA]">
            Simulated Portfolio Tracker
          </h1>
          <p className="text-sm text-[#8B9BAC] mt-1">
            Simulated paper portfolio persisted in browser local storage · Not a connected brokerage account
          </p>
        </div>
        <button
          type="button"
          onClick={onResetDemoPortfolio}
          className="px-3 py-2 rounded-md bg-[#101820] border border-white/[0.1] text-xs text-[#8B9BAC] hover:text-[#F0F5FA] flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Sample Holdings
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="panel-surface rounded-lg p-4">
          <div className="text-xs text-[#8B9BAC]">Total Invested</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-[#F0F5FA] mt-1.5">
            {formatPkr(enriched.totalInvested)}
          </div>
          <div className="text-xs text-[#8B9BAC] mt-1">{holdings.length} active positions</div>
        </div>

        <div className="panel-surface rounded-lg p-4">
          <div className="text-xs text-[#8B9BAC]">Latest Portfolio Value</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-[#00D9FF] mt-1.5">
            {formatPkr(enriched.totalValue)}
          </div>
          <div className="text-xs text-[#8B9BAC] mt-1">Valued at latest reference closes</div>
        </div>

        <div className="panel-surface rounded-lg p-4">
          <div className="text-xs text-[#8B9BAC]">Unrealized Profit / Loss</div>
          <div
            className={`font-mono text-2xl font-semibold tabular-nums mt-1.5 ${
              enriched.totalPnl >= 0 ? 'text-[#00FFA3]' : 'text-[#FF3158]'
            }`}
          >
            {enriched.totalPnl >= 0 ? '+' : ''}
            {formatPkr(enriched.totalPnl)}
          </div>
          <div className="text-xs text-[#8B9BAC] mt-1">Simulated paper P&amp;L</div>
        </div>

        <div className="panel-surface rounded-lg p-4">
          <div className="text-xs text-[#8B9BAC]">Portfolio Return</div>
          <div
            className={`font-mono text-2xl font-semibold tabular-nums mt-1.5 ${
              enriched.totalReturnPct >= 0 ? 'text-[#00FFA3]' : 'text-[#FF3158]'
            }`}
          >
            {enriched.totalReturnPct >= 0 ? '▲' : '▼'} {formatPct(enriched.totalReturnPct)}
          </div>
          <div className="text-xs text-[#8B9BAC] mt-1">Cost-weighted cumulative return</div>
        </div>
      </div>

      {/* Add Transaction Form + Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Manual Add Investment Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-4 panel-surface rounded-lg p-4 space-y-3.5"
        >
          <h2 className="font-display text-sm font-semibold text-[#F0F5FA]">
            Record Simulated Investment
          </h2>

          <label className="block text-xs text-[#8B9BAC]">
            Stock Symbol
            <select
              value={symbol}
              onChange={(e) => handleSymbolChange(e.target.value)}
              className="mt-1 w-full h-9 px-2.5 rounded bg-[#101820] border border-white/[0.1] font-mono text-xs text-[#F0F5FA]"
            >
              {stocks.map((s) => (
                <option key={s.company.symbol} value={s.company.symbol}>
                  {s.company.symbol} — {s.company.company_name}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-[#8B9BAC]">
              Purchase Price (PKR)
              <input
                type="number"
                step="0.01"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 rounded bg-[#101820] border border-white/[0.1] font-mono text-xs text-[#F0F5FA]"
              />
            </label>
            <label className="block text-xs text-[#8B9BAC]">
              Quantity (Shares)
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1 w-full h-9 px-2.5 rounded bg-[#101820] border border-white/[0.1] font-mono text-xs text-[#F0F5FA]"
              />
            </label>
          </div>

          <label className="block text-xs text-[#8B9BAC]">
            Purchase Date
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="mt-1 w-full h-9 px-2.5 rounded bg-[#101820] border border-white/[0.1] font-mono text-xs text-[#F0F5FA]"
            />
          </label>

          {formError && <div className="text-xs text-[#FF3158]">{formError}</div>}

          <button
            type="submit"
            className="w-full py-2.5 rounded-md bg-[#00FFA3] text-[#080D12] text-xs font-semibold hover:bg-[#00FFA3]/90 transition-colors flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add to Simulated Portfolio
          </button>
        </form>

        {/* Portfolio Performance Chart + Allocation Pie */}
        <div className="xl:col-span-8 grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 panel-surface rounded-lg p-4 space-y-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F0F5FA]">
                Portfolio Valuation Curve (90 Sessions)
              </h2>
              <p className="text-[11px] text-[#8B9BAC]">
                Historical market value of current holdings across reference sessions
              </p>
            </div>
            {holdings.length === 0 ? (
              <div className="h-[230px] flex items-center justify-center text-xs text-[#8B9BAC]">
                Add holdings to visualize historical portfolio performance.
              </div>
            ) : (
              <div
                ref={perfChartRef}
                className="w-full rounded overflow-hidden border border-white/[0.06]"
              />
            )}
          </div>

          <div className="lg:col-span-5 panel-surface rounded-lg p-4 space-y-3">
            <h2 className="font-display text-sm font-semibold text-[#F0F5FA]">
              Sector Allocation
            </h2>
            {enriched.sectorAlloc.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-xs text-[#8B9BAC]">
                No holdings to allocate.
              </div>
            ) : (
              <>
                <div className="flex justify-center">
                  <svg width="132" height="132" viewBox="0 0 124 124">
                    <circle cx="62" cy="62" r="48" fill="none" stroke="#101820" strokeWidth="14" />
                    {donutArcs.map((arc) => (
                      <circle
                        key={arc.sector}
                        cx="62"
                        cy="62"
                        r={arc.r}
                        fill="none"
                        stroke={arc.color}
                        strokeWidth="14"
                        strokeDasharray={`${arc.len} ${arc.c}`}
                        strokeDashoffset={-arc.offset}
                        transform="rotate(-90 62 62)"
                      />
                    ))}
                  </svg>
                </div>
                <div className="space-y-1.5 text-xs">
                  {enriched.sectorAlloc.map((sec) => (
                    <div key={sec.sector} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 truncate">
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: sec.color }}
                        />
                        <span className="text-[#F0F5FA] truncate">{sec.sector}</span>
                      </div>
                      <span className="font-mono tabular-nums text-[#8B9BAC]">
                        {sec.pct.toFixed(1)}%
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Holdings Table */}
      <div className="panel-surface rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-[#F0F5FA]">
            Simulated Holdings Breakdown
          </h2>
          <span className="text-xs text-[#8B9BAC]">Click ticker to inspect chart</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.06] text-[11px] text-[#8B9BAC]">
                <th className="py-2.5 px-4 font-medium">Stock</th>
                <th className="py-2.5 px-3 font-medium">Purchase Date</th>
                <th className="py-2.5 px-3 font-medium text-right">Qty</th>
                <th className="py-2.5 px-3 font-medium text-right">Avg Cost</th>
                <th className="py-2.5 px-3 font-medium text-right">Latest Price</th>
                <th className="py-2.5 px-3 font-medium text-right">Invested</th>
                <th className="py-2.5 px-3 font-medium text-right">Market Value</th>
                <th className="py-2.5 px-3 font-medium text-right">Unrealized P&amp;L</th>
                <th className="py-2.5 px-3 font-medium text-right">Weight</th>
                <th className="py-2.5 px-4 font-medium text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
              {enriched.rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 px-4 text-center text-[#8B9BAC] font-sans">
                    Your simulated portfolio is empty. Add a PSX position above to track valuation and sector exposure.
                  </td>
                </tr>
              ) : (
                enriched.rows.map((row) => {
                  const pos = row.unrealizedPnl >= 0;
                  return (
                    <tr key={row.id} className="hover:bg-white/[0.03]">
                      <td className="py-2.5 px-4 font-sans">
                        <button
                          type="button"
                          onClick={() => onOpenTechnical(row.symbol)}
                          className="font-mono font-bold text-[#00D9FF] hover:underline"
                        >
                          {row.symbol}
                        </button>
                        <div className="text-[11px] text-[#8B9BAC] truncate max-w-[160px]">
                          {row.sector}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[#8B9BAC]">{row.purchaseDate}</td>
                      <td className="py-2.5 px-3 text-right text-[#F0F5FA]">
                        {row.quantity.toLocaleString('en-US')}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#8B9BAC]">
                        {row.purchasePrice.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#F0F5FA]">
                        {row.latestPrice.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#8B9BAC]">
                        {formatPkr(row.invested, 0)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#F0F5FA]">
                        {formatPkr(row.currentValue, 0)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right ${
                          pos ? 'text-[#00FFA3]' : 'text-[#FF3158]'
                        }`}
                      >
                        {pos ? '+' : ''}
                        {formatPkr(row.unrealizedPnl, 0)} ({formatPct(row.returnPct)})
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#00D9FF]">
                        {row.weightPct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onRemoveHolding(row.id)}
                          aria-label={`Remove ${row.symbol} position`}
                          className="p-1.5 rounded text-[#8B9BAC] hover:text-[#FF3158] hover:bg-white/[0.05]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
