import React, { useMemo } from 'react';
import { OrderBookSnapshot } from '../types/market';
import { formatCompact } from '../utils/marketProcessing';

interface OrderBookPanelProps {
  orderBook: OrderBookSnapshot;
  isSimActive: boolean;
}

export const OrderBookPanel: React.FC<OrderBookPanelProps> = ({ orderBook, isSimActive }) => {
  const maxLevelQty = useMemo(() => {
    const bidMax = Math.max(1, ...orderBook.bids.map((b) => b.quantity));
    const askMax = Math.max(1, ...orderBook.asks.map((a) => a.quantity));
    return Math.max(bidMax, askMax);
  }, [orderBook]);

  // Build SVG Cumulative Market Depth Chart
  const depthSvg = useMemo(() => {
    const w = 440;
    const h = 150;
    const padX = 8;
    const padTop = 14;
    const padBottom = 22;
    const chartH = h - padTop - padBottom;
    const midX = w / 2;

    const bidsAsc = [...orderBook.bids].reverse(); // lowest to highest bid
    const asksAsc = [...orderBook.asks]; // lowest to highest ask

    const maxCum = Math.max(
      1,
      bidsAsc[0]?.cumulativeQuantity ?? 0,
      asksAsc[asksAsc.length - 1]?.cumulativeQuantity ?? 0
    );

    const halfW = midX - padX - 8;

    // Bid step polygon (from midX - 8 outward to left)
    const bidPts: string[] = [];
    bidsAsc.forEach((b, i) => {
      // bidsAsc is lowest price (index 0) -> highest bid price (index n-1, closest to mid)
      const xPos = padX + (i / Math.max(1, bidsAsc.length - 1)) * halfW;
      const yPos = padTop + chartH - (b.cumulativeQuantity / maxCum) * chartH;
      bidPts.push(`${xPos.toFixed(1)},${yPos.toFixed(1)}`);
    });
    const bidLinePath = bidPts.length > 0 ? `M ${bidPts.join(' L ')}` : '';
    const bidAreaPath =
      bidPts.length > 0
        ? `M ${padX},${padTop + chartH} L ${bidPts.join(' L ')} L ${(padX + halfW).toFixed(1)},${padTop + chartH} Z`
        : '';

    // Ask step polygon (from midX + 8 outward to right)
    const askStart = midX + 8;
    const askPts: string[] = [];
    asksAsc.forEach((a, i) => {
      const xPos = askStart + (i / Math.max(1, asksAsc.length - 1)) * halfW;
      const yPos = padTop + chartH - (a.cumulativeQuantity / maxCum) * chartH;
      askPts.push(`${xPos.toFixed(1)},${yPos.toFixed(1)}`);
    });
    const askLinePath = askPts.length > 0 ? `M ${askPts.join(' L ')}` : '';
    const askAreaPath =
      askPts.length > 0
        ? `M ${askStart.toFixed(1)},${padTop + chartH} L ${askPts.join(' L ')} L ${(askStart + halfW).toFixed(1)},${padTop + chartH} Z`
        : '';

    const lowBidPrice = bidsAsc[0]?.price.toFixed(2) ?? '';
    const bestBidPrice = bidsAsc[bidsAsc.length - 1]?.price.toFixed(2) ?? '';
    const bestAskPrice = asksAsc[0]?.price.toFixed(2) ?? '';
    const highAskPrice = asksAsc[asksAsc.length - 1]?.price.toFixed(2) ?? '';

    return {
      w,
      h,
      padTop,
      chartH,
      midX,
      maxCum,
      bidLinePath,
      bidAreaPath,
      askLinePath,
      askAreaPath,
      lowBidPrice,
      bestBidPrice,
      bestAskPrice,
      highAskPrice,
    };
  }, [orderBook]);

  return (
    <div className="panel-surface rounded-lg p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm font-semibold text-[#F0F5FA]">
              Order Book &amp; Market Depth · {orderBook.symbol}
            </h2>
          </div>
          <p className="text-[11px] text-[#8B9BAC] mt-0.5">
            DEMO / SIMULATED DATA · {isSimActive ? 'Live tick simulation active' : 'Simulation paused'} · Updated {orderBook.timestamp}
          </p>
        </div>

        <div className="text-right font-mono tabular-nums text-xs">
          <div className="text-[#F0F5FA]">
            Mid <span className="text-[#00D9FF] font-semibold">{orderBook.midPrice.toFixed(2)}</span>
          </div>
          <div className="text-[11px] text-[#8B9BAC]">
            Spread {orderBook.spread.toFixed(2)} ({orderBook.spreadPct.toFixed(2)}%)
          </div>
        </div>
      </div>

      {/* Market Depth Cumulative Visualization */}
      <div className="secondary-surface rounded-md p-2.5">
        <div className="flex items-center justify-between text-[11px] text-[#8B9BAC] mb-1 px-1">
          <span className="text-[#00FFA3]">Cumulative Buy Depth</span>
          <span>Max Wall: {formatCompact(depthSvg.maxCum)} sh</span>
          <span className="text-[#FF3158]">Cumulative Sell Depth</span>
        </div>
        <svg
          viewBox={`0 0 ${depthSvg.w} ${depthSvg.h}`}
          className="w-full h-36 overflow-visible"
          role="img"
          aria-label={`Simulated market depth chart for ${orderBook.symbol}`}
        >
          <defs>
            <linearGradient id="bidDepthGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#00FFA3" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#00FFA3" stopOpacity="0.04" />
            </linearGradient>
            <linearGradient id="askDepthGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FF3158" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#FF3158" stopOpacity="0.04" />
            </linearGradient>
          </defs>

          {/* Horizontal baseline */}
          <line
            x1="8"
            y1={depthSvg.padTop + depthSvg.chartH}
            x2={depthSvg.w - 8}
            y2={depthSvg.padTop + depthSvg.chartH}
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1"
          />

          {/* Mid-spread vertical line */}
          <line
            x1={depthSvg.midX}
            y1={depthSvg.padTop}
            x2={depthSvg.midX}
            y2={depthSvg.padTop + depthSvg.chartH}
            stroke="rgba(0,217,255,0.4)"
            strokeDasharray="3 3"
            strokeWidth="1"
          />

          {depthSvg.bidAreaPath && <path d={depthSvg.bidAreaPath} fill="url(#bidDepthGrad)" />}
          {depthSvg.bidLinePath && (
            <path d={depthSvg.bidLinePath} fill="none" stroke="#00FFA3" strokeWidth="2" />
          )}

          {depthSvg.askAreaPath && <path d={depthSvg.askAreaPath} fill="url(#askDepthGrad)" />}
          {depthSvg.askLinePath && (
            <path d={depthSvg.askLinePath} fill="none" stroke="#FF3158" strokeWidth="2" />
          )}

          <text x="10" y={depthSvg.h - 5} className="fill-[#8B9BAC] font-mono text-[10px]">
            {depthSvg.lowBidPrice}
          </text>
          <text
            x={depthSvg.midX - 10}
            y={depthSvg.h - 5}
            textAnchor="end"
            className="fill-[#00FFA3] font-mono text-[10px]"
          >
            {depthSvg.bestBidPrice}
          </text>
          <text
            x={depthSvg.midX + 10}
            y={depthSvg.h - 5}
            textAnchor="start"
            className="fill-[#FF3158] font-mono text-[10px]"
          >
            {depthSvg.bestAskPrice}
          </text>
          <text
            x={depthSvg.w - 10}
            y={depthSvg.h - 5}
            textAnchor="end"
            className="fill-[#8B9BAC] font-mono text-[10px]"
          >
            {depthSvg.highAskPrice}
          </text>
        </svg>
      </div>

      {/* Buy Side & Sell Side Order Book Columns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* BUY SIDE */}
        <div className="secondary-surface rounded-md overflow-hidden">
          <div className="px-3 py-2 border-b border-white/[0.06] flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[#00FFA3]">BUY SIDE (BIDS)</span>
            <span className="text-[#8B9BAC]">Orders / Qty / Price</span>
          </div>
          <div className="divide-y divide-white/[0.04] font-mono tabular-nums text-[11px]">
            {orderBook.bids.map((lvl, idx) => {
              const barPct = Math.round((lvl.quantity / maxLevelQty) * 100);
              return (
                <div
                  key={`bid-${idx}`}
                  className="relative px-3 py-1.5 flex items-center justify-between"
                >
                  <div
                    className="absolute right-0 top-0 bottom-0 bg-[#00FFA3]/12 transition-all duration-300"
                    style={{ width: `${barPct}%` }}
                  />
                  <span className="relative z-10 text-[#8B9BAC]">{lvl.orders}</span>
                  <span className="relative z-10 text-[#F0F5FA]">
                    {lvl.quantity.toLocaleString('en-US')}
                  </span>
                  <span className="relative z-10 text-[#00FFA3] font-semibold">
                    {lvl.price.toFixed(2)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* SELL SIDE */}
        <div className="secondary-surface rounded-md overflow-hidden">
          <div className="px-3 py-2 border-b border-white/[0.06] flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[#FF3158]">SELL SIDE (ASKS)</span>
            <span className="text-[#8B9BAC]">Price / Qty / Orders</span>
          </div>
          <div className="divide-y divide-white/[0.04] font-mono tabular-nums text-[11px]">
            {orderBook.asks.map((lvl, idx) => {
              const barPct = Math.round((lvl.quantity / maxLevelQty) * 100);
              return (
                <div
                  key={`ask-${idx}`}
                  className="relative px-3 py-1.5 flex items-center justify-between"
                >
                  <div
                    className="absolute left-0 top-0 bottom-0 bg-[#FF3158]/12 transition-all duration-300"
                    style={{ width: `${barPct}%` }}
                  />
                  <span className="relative z-10 text-[#FF3158] font-semibold">
                    {lvl.price.toFixed(2)}
                  </span>
                  <span className="relative z-10 text-[#F0F5FA]">
                    {lvl.quantity.toLocaleString('en-US')}
                  </span>
                  <span className="relative z-10 text-[#8B9BAC]">{lvl.orders}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
