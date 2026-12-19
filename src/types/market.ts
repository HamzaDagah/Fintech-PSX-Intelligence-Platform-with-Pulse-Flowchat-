export type PsxSector =
  | 'Commercial Banking'
  | 'Oil and Gas Exploration'
  | 'Oil and Gas Marketing'
  | 'Cement'
  | 'Fertilizer'
  | 'Technology'
  | 'Pharmaceuticals'
  | 'Automobile'
  | 'Power Generation'
  | 'Chemicals';

export type NavigationSection =
  | 'overview'
  | 'explorer'
  | 'technical'
  | 'pulse-flow'
  | 'screener'
  | 'portfolio'
  | 'watchlist';

export interface CompanySeed {
  company_id: string;
  symbol: string;
  company_name: string;
  sector: PsxSector;
  sharesOutstandingMillions: number;
  startPricePkr: number;
  annualDrift: number;
  dailyVolatility: number;
  avgDailyVolume: number;
  trendBias: number;
  summary: string;
}

export interface OhlcvBar {
  symbol: string;
  date: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  traded_value: number;
}

export type SignalClassification =
  | 'STRONG BULLISH'
  | 'BULLISH'
  | 'NEUTRAL'
  | 'BEARISH'
  | 'STRONG BEARISH';

export interface SignalFactor {
  name: string;
  value: string;
  impact: number; // positive or negative points
  bias: 'bullish' | 'bearish' | 'neutral';
  detail: string;
}

export interface TechnicalSignal {
  score: number; // 0 - 100
  classification: SignalClassification;
  factors: SignalFactor[];
  explanation: string;
}

export interface SupportResistanceLevel {
  id: string;
  type: 'support' | 'resistance';
  price: number;
  zoneLow: number;
  zoneHigh: number;
  touches: number;
  lastTouchedDate: string;
  strength: 'Strong' | 'Moderate' | 'Minor';
}

export interface OrderBlockZone {
  id: string;
  type: 'bullish' | 'bearish';
  zoneHigh: number;
  zoneLow: number;
  formationDate: string;
  displacementPct: number;
  mitigated: boolean;
  mitigationDate?: string;
}

export interface TechnicalIndicatorsSeries {
  dates: string[];
  sma20: (number | null)[];
  sma50: (number | null)[];
  sma200: (number | null)[];
  ema12: (number | null)[];
  ema26: (number | null)[];
  rsi14: (number | null)[];
  macdLine: (number | null)[];
  macdSignal: (number | null)[];
  macdHistogram: (number | null)[];
  bbUpper: (number | null)[];
  bbMiddle: (number | null)[];
  bbLower: (number | null)[];
  atr14: (number | null)[];
  obv: number[];
  vwap: (number | null)[];
}

export interface StockAnalytics {
  company: CompanySeed;
  bars: OhlcvBar[];
  latestPrice: number;
  previousClose: number;
  absoluteChange: number;
  percentChange: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  avgVolume20: number;
  volumeRatio: number;
  tradedValue: number;
  high52W: number;
  low52W: number;
  marketCapMillions: number;
  lastDate: string;
  indicators: TechnicalIndicatorsSeries;
  latestRsi14: number | null;
  latestMacd: number | null;
  latestMacdSignal: number | null;
  latestSma20: number | null;
  latestSma50: number | null;
  latestSma200: number | null;
  latestAtr14: number | null;
  latestObv: number;
  latestVwap: number | null;
  signal: TechnicalSignal;
  supportResistance: SupportResistanceLevel[];
  orderBlocks: OrderBlockZone[];
  isCustomImported?: boolean;
}

export interface IndexPoint {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketIndexSummary {
  id: 'KSE100' | 'KSE30' | 'KSEALL';
  name: string;
  value: number;
  absoluteChange: number;
  percentChange: number;
  lastDate: string;
  series: IndexPoint[];
}

export interface SectorActivity {
  sector: PsxSector;
  stockCount: number;
  totalVolume: number;
  totalTradedValue: number;
  totalMarketCapMillions: number;
  averagePercentChange: number;
  advancing: number;
  declining: number;
  unchanged: number;
  volumeSharePct: number;
  valueSharePct: number;
}

export interface OrderBookLevel {
  price: number;
  quantity: number;
  orders: number;
  cumulativeQuantity: number;
}

export interface OrderBookSnapshot {
  symbol: string;
  midPrice: number;
  spread: number;
  spreadPct: number;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  timestamp: string;
}

export interface PortfolioHolding {
  id: string;
  symbol: string;
  purchasePrice: number;
  quantity: number;
  purchaseDate: string;
}
