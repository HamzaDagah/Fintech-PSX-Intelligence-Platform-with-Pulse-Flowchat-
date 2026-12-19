import { PSX_COMPANIES } from '../data/psxCompanies';
import {
  generateHistoricalOhlcv,
  generateIndexHistory,
  generateTradingDates,
} from '../data/psxHistoricalGenerator';
import {
  CompanySeed,
  MarketIndexSummary,
  OhlcvBar,
  OrderBookLevel,
  OrderBookSnapshot,
  PsxSector,
  SectorActivity,
  SignalClassification,
  StockAnalytics,
} from '../types/market';
import {
  computeAllIndicators,
  computeTechnicalSignal,
  detectOrderBlocks,
  detectSupportResistance,
} from './indicators';

export const ALL_PSX_SECTORS: PsxSector[] = [
  'Commercial Banking',
  'Oil and Gas Exploration',
  'Oil and Gas Marketing',
  'Cement',
  'Fertilizer',
  'Technology',
  'Pharmaceuticals',
  'Automobile',
  'Power Generation',
  'Chemicals',
];

export function buildStockAnalytics(
  company: CompanySeed,
  bars: OhlcvBar[],
  isCustomImported = false
): StockAnalytics {
  const latest = bars[bars.length - 1];
  const prev = bars[bars.length - 2] ?? latest;
  const absoluteChange = Math.round((latest.close - prev.close) * 100) / 100;
  const percentChange = prev.close ? Math.round(((absoluteChange / prev.close) * 100) * 100) / 100 : 0;

  const yearSlice = bars.slice(-252);
  const high52W = Math.max(...yearSlice.map((b) => b.high));
  const low52W = Math.min(...yearSlice.map((b) => b.low));

  const vol20Slice = bars.slice(-21, -1);
  const avgVolume20 =
    vol20Slice.length > 0
      ? Math.round(vol20Slice.reduce((s, b) => s + b.volume, 0) / vol20Slice.length)
      : latest.volume;
  const volumeRatio = Math.round((latest.volume / Math.max(1, avgVolume20)) * 100) / 100;

  const indicators = computeAllIndicators(bars);
  const n = bars.length - 1;
  const signal = computeTechnicalSignal(bars, indicators);
  const supportResistance = detectSupportResistance(bars);
  const orderBlocks = detectOrderBlocks(bars, indicators.atr14);

  return {
    company,
    bars,
    latestPrice: latest.close,
    previousClose: prev.close,
    absoluteChange,
    percentChange,
    open: latest.open,
    high: latest.high,
    low: latest.low,
    volume: latest.volume,
    avgVolume20,
    volumeRatio,
    tradedValue: latest.traded_value,
    high52W,
    low52W,
    marketCapMillions: Math.round(latest.close * company.sharesOutstandingMillions),
    lastDate: latest.date,
    indicators,
    latestRsi14: indicators.rsi14[n],
    latestMacd: indicators.macdLine[n],
    latestMacdSignal: indicators.macdSignal[n],
    latestSma20: indicators.sma20[n],
    latestSma50: indicators.sma50[n],
    latestSma200: indicators.sma200[n],
    latestAtr14: indicators.atr14[n],
    latestObv: indicators.obv[n],
    latestVwap: indicators.vwap[n],
    signal,
    supportResistance,
    orderBlocks,
    isCustomImported,
  };
}

export function initializeMarketDataset(): {
  stocks: StockAnalytics[];
  indices: MarketIndexSummary[];
  datasetDate: string;
} {
  // 260 trading sessions (~1Y) for all 32 stocks, 1260 sessions (~5Y) for market indices
  const stockDates = generateTradingDates(260, '2026-12-18');
  const indexDates = generateTradingDates(1260, '2026-12-18');

  const stocks = PSX_COMPANIES.map((company) => {
    const bars = generateHistoricalOhlcv(company, stockDates);
    return buildStockAnalytics(company, bars, false);
  });

  const kse100 = generateIndexHistory('KSE100', 'KSE-100 Index', 45200, 0.21, 0.011, indexDates);
  const kse30 = generateIndexHistory('KSE30', 'KSE-30 Index', 17850, 0.19, 0.012, indexDates);
  const kseAll = generateIndexHistory('KSEALL', 'KSE All Share', 31100, 0.20, 0.010, indexDates);

  return {
    stocks,
    indices: [kse100, kse30, kseAll],
    datasetDate: stockDates[stockDates.length - 1],
  };
}

export function aggregateSectorActivity(stocks: StockAnalytics[]): SectorActivity[] {
  const totalVol = stocks.reduce((s, st) => s + st.volume, 0);
  const totalVal = stocks.reduce((s, st) => s + st.tradedValue, 0);

  return ALL_PSX_SECTORS.map((sector) => {
    const group = stocks.filter((st) => st.company.sector === sector);
    const sectorVol = group.reduce((s, st) => s + st.volume, 0);
    const sectorVal = group.reduce((s, st) => s + st.tradedValue, 0);
    const sectorMcap = group.reduce((s, st) => s + st.marketCapMillions, 0);
    const avgPct =
      group.length > 0
        ? Math.round((group.reduce((s, st) => s + st.percentChange, 0) / group.length) * 100) / 100
        : 0;
    const advancing = group.filter((st) => st.percentChange > 0.05).length;
    const declining = group.filter((st) => st.percentChange < -0.05).length;
    const unchanged = group.length - advancing - declining;

    return {
      sector,
      stockCount: group.length,
      totalVolume: sectorVol,
      totalTradedValue: sectorVal,
      totalMarketCapMillions: sectorMcap,
      averagePercentChange: avgPct,
      advancing,
      declining,
      unchanged,
      volumeSharePct: totalVol > 0 ? Math.round((sectorVol / totalVol) * 1000) / 10 : 0,
      valueSharePct: totalVal > 0 ? Math.round((sectorVal / totalVal) * 1000) / 10 : 0,
    };
  }).filter((s) => s.stockCount > 0);
}

export function generateOrderBookSnapshot(symbol: string, referencePrice: number): OrderBookSnapshot {
  const tickSize = referencePrice >= 500 ? 0.5 : referencePrice >= 100 ? 0.1 : 0.05;
  const baseBid = Math.round((referencePrice - tickSize * 0.5) / tickSize) * tickSize;
  const baseAsk = Math.round((baseBid + tickSize) * 100) / 100;

  const bids: OrderBookLevel[] = [];
  const asks: OrderBookLevel[] = [];
  let cumBid = 0;
  let cumAsk = 0;

  for (let i = 0; i < 8; i++) {
    const bidPrice = Math.round((baseBid - i * tickSize) * 100) / 100;
    const bidQty = Math.round((1800 + Math.random() * 14500) * (1 + i * 0.18));
    cumBid += bidQty;
    bids.push({
      price: bidPrice,
      quantity: bidQty,
      orders: Math.max(1, Math.round(2 + Math.random() * 24)),
      cumulativeQuantity: cumBid,
    });

    const askPrice = Math.round((baseAsk + i * tickSize) * 100) / 100;
    const askQty = Math.round((1600 + Math.random() * 14000) * (1 + i * 0.18));
    cumAsk += askQty;
    asks.push({
      price: askPrice,
      quantity: askQty,
      orders: Math.max(1, Math.round(2 + Math.random() * 24)),
      cumulativeQuantity: cumAsk,
    });
  }

  const spread = Math.round((asks[0].price - bids[0].price) * 100) / 100;
  const midPrice = Math.round(((asks[0].price + bids[0].price) / 2) * 100) / 100;

  return {
    symbol,
    midPrice,
    spread,
    spreadPct: midPrice > 0 ? Math.round((spread / midPrice) * 10000) / 100 : 0,
    bids,
    asks,
    timestamp: new Date().toLocaleTimeString('en-PK', { hour12: false }),
  };
}

export function tickOrderBook(prev: OrderBookSnapshot): OrderBookSnapshot {
  const tickSize = prev.midPrice >= 500 ? 0.5 : prev.midPrice >= 100 ? 0.1 : 0.05;
  const shiftRoll = Math.random();
  const priceShift = shiftRoll > 0.85 ? tickSize : shiftRoll < 0.15 ? -tickSize : 0;

  let cumBid = 0;
  let cumAsk = 0;

  const bids = prev.bids.map((lvl, idx) => {
    const delta = Math.round((Math.random() - 0.45) * 4200);
    const quantity = Math.max(500, lvl.quantity + delta);
    cumBid += quantity;
    return {
      price: Math.round((lvl.price + priceShift) * 100) / 100,
      quantity,
      orders: Math.max(1, lvl.orders + Math.round((Math.random() - 0.5) * 5)),
      cumulativeQuantity: cumBid,
    };
  });

  const asks = prev.asks.map((lvl, idx) => {
    const delta = Math.round((Math.random() - 0.45) * 4200);
    const quantity = Math.max(500, lvl.quantity + delta);
    cumAsk += quantity;
    return {
      price: Math.round((lvl.price + priceShift) * 100) / 100,
      quantity,
      orders: Math.max(1, lvl.orders + Math.round((Math.random() - 0.5) * 5)),
      cumulativeQuantity: cumAsk,
    };
  });

  const spread = Math.round((asks[0].price - bids[0].price) * 100) / 100;
  const midPrice = Math.round(((asks[0].price + bids[0].price) / 2) * 100) / 100;

  return {
    symbol: prev.symbol,
    midPrice,
    spread,
    spreadPct: midPrice > 0 ? Math.round((spread / midPrice) * 10000) / 100 : 0,
    bids,
    asks,
    timestamp: new Date().toLocaleTimeString('en-PK', { hour12: false }),
  };
}

export function formatPkr(val: number, decimals = 2): string {
  return `PKR ${val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatNumber(val: number, decimals = 2): string {
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCompact(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${abs.toFixed(0)}`;
}

export function formatPct(val: number): string {
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}%`;
}

export function getSignalTextColor(classification: SignalClassification): string {
  switch (classification) {
    case 'STRONG BULLISH':
    case 'BULLISH':
      return 'text-[#00FFA3]';
    case 'STRONG BEARISH':
    case 'BEARISH':
      return 'text-[#FF3158]';
    default:
      return 'text-[#00D9FF]';
  }
}
