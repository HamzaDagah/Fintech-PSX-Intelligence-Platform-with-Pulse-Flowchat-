import { CompanySeed, IndexPoint, MarketIndexSummary, OhlcvBar } from '../types/market';

// Deterministic Mulberry32 PRNG so historical series are reproducible across sessions
function createRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalRandom(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

// Generate trading dates (Mon-Fri) ending at a fixed reference trading session
export function generateTradingDates(count: number, endDateStr = '2026-12-18'): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${endDateStr}T00:00:00Z`);
  while (dates.length < count) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      dates.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return dates.reverse();
}

function roundPrice(price: number): number {
  if (price >= 500) return Math.round(price * 100) / 100;
  if (price >= 50) return Math.round(price * 100) / 100;
  return Math.round(price * 100) / 100;
}

export function generateHistoricalOhlcv(company: CompanySeed, tradingDates: string[]): OhlcvBar[] {
  const rng = createRng(`PSX-${company.symbol}-2026`);
  const bars: OhlcvBar[] = [];
  let price = company.startPricePkr;

  const dailyDrift = company.annualDrift / 252;
  // Create regime waves so stocks show realistic swing rallies, pullbacks, breakouts, and order blocks
  const wavePhase = rng() * Math.PI * 2;
  const waveFreq = 0.045 + rng() * 0.03;

  for (let i = 0; i < tradingDates.length; i++) {
    const date = tradingDates[i];
    const regimeWave = Math.sin(i * waveFreq + wavePhase) * 0.0045;
    const endMomentum = i > tradingDates.length - 25 ? (company.trendBias * 0.0035) : 0;

    // Occasional news / earnings impulse candle for realistic order blocks & S/R swings
    const shockRoll = rng();
    let impulse = 0;
    let volumeMultiplier = 0.72 + rng() * 0.65;
    if (shockRoll > 0.965) {
      impulse = (rng() > 0.45 ? 1 : -1) * company.dailyVolatility * (2.2 + rng() * 1.4);
      volumeMultiplier = 1.9 + rng() * 1.4;
    }

    const ret = dailyDrift + regimeWave + endMomentum + normalRandom(rng) * company.dailyVolatility + impulse;
    const gap = normalRandom(rng) * (company.dailyVolatility * 0.32);

    const open = roundPrice(Math.max(1.5, price * (1 + gap)));
    const close = roundPrice(Math.max(1.5, price * (1 + ret)));

    const bodyMax = Math.max(open, close);
    const bodyMin = Math.min(open, close);
    const upperWick = Math.abs(normalRandom(rng)) * company.dailyVolatility * 0.55 * bodyMax;
    const lowerWick = Math.abs(normalRandom(rng)) * company.dailyVolatility * 0.55 * bodyMin;

    const high = roundPrice(bodyMax + upperWick);
    const low = roundPrice(Math.max(1.0, bodyMin - lowerWick));

    const moveFactor = 1 + Math.min(1.6, Math.abs(ret) / company.dailyVolatility) * 0.45;
    const volume = Math.max(15000, Math.round(company.avgDailyVolume * volumeMultiplier * moveFactor));
    const typicalPrice = (high + low + close) / 3;
    const traded_value = Math.round(volume * typicalPrice);

    bars.push({
      symbol: company.symbol,
      date,
      open,
      high,
      low,
      close,
      volume,
      traded_value,
    });

    price = close;
  }

  return bars;
}

export function generateIndexHistory(
  id: 'KSE100' | 'KSE30' | 'KSEALL',
  name: string,
  startValue: number,
  annualDrift: number,
  dailyVol: number,
  dates: string[]
): MarketIndexSummary {
  const rng = createRng(`INDEX-${id}-5Y`);
  const series: IndexPoint[] = [];
  let level = startValue;
  const drift = annualDrift / 252;

  for (let i = 0; i < dates.length; i++) {
    const cycle = Math.sin(i * 0.022) * 0.0018;
    const ret = drift + cycle + normalRandom(rng) * dailyVol;
    const open = Math.round((level * (1 + normalRandom(rng) * dailyVol * 0.2)) * 100) / 100;
    const close = Math.round((level * (1 + ret)) * 100) / 100;
    const high = Math.round((Math.max(open, close) * (1 + Math.abs(normalRandom(rng)) * dailyVol * 0.5)) * 100) / 100;
    const low = Math.round((Math.min(open, close) * (1 - Math.abs(normalRandom(rng)) * dailyVol * 0.5)) * 100) / 100;
    const volume = Math.round((160000000 + rng() * 140000000) * (1 + Math.abs(ret) * 20));

    series.push({
      date: dates[i],
      open,
      high,
      low,
      close,
      volume,
    });

    level = close;
  }

  const latest = series[series.length - 1];
  const prev = series[series.length - 2] ?? latest;
  const absoluteChange = Math.round((latest.close - prev.close) * 100) / 100;
  const percentChange = prev.close ? Math.round(((absoluteChange / prev.close) * 100) * 100) / 100 : 0;

  return {
    id,
    name,
    value: latest.close,
    absoluteChange,
    percentChange,
    lastDate: latest.date,
    series,
  };
}

export interface CsvParseResult {
  bars: OhlcvBar[];
  rejectedRows: number;
  error?: string;
}

/**
 * Cleans and validates user-uploaded PSX historical CSV data.
 * Expected header columns (flexible order/casing): Date, Open, High, Low, Close, Volume
 */
export function parsePsxCsvDataset(symbol: string, csvText: string): CsvParseResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { bars: [], rejectedRows: 0, error: 'CSV must include a header row and at least one OHLCV row.' };
  }

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const dateIdx = headers.findIndex((h) => h.includes('date') || h === 'time');
  const openIdx = headers.findIndex((h) => h.includes('open'));
  const highIdx = headers.findIndex((h) => h.includes('high'));
  const lowIdx = headers.findIndex((h) => h.includes('low'));
  const closeIdx = headers.findIndex((h) => h.includes('close') || h === 'ldcp');
  const volIdx = headers.findIndex((h) => h.includes('vol'));

  if ([dateIdx, openIdx, highIdx, lowIdx, closeIdx, volIdx].some((idx) => idx === -1)) {
    return {
      bars: [],
      rejectedRows: 0,
      error: 'Missing required columns. Expected headers: Date, Open, High, Low, Close, Volume.',
    };
  }

  const cleaned: OhlcvBar[] = [];
  let rejectedRows = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const rawDate = cols[dateIdx];
    const parsedDate = new Date(rawDate);
    const open = Number(cols[openIdx]?.replace(/,/g, ''));
    const high = Number(cols[highIdx]?.replace(/,/g, ''));
    const low = Number(cols[lowIdx]?.replace(/,/g, ''));
    const close = Number(cols[closeIdx]?.replace(/,/g, ''));
    const volume = Number(cols[volIdx]?.replace(/,/g, ''));

    if (
      !rawDate ||
      Number.isNaN(parsedDate.getTime()) ||
      [open, high, low, close, volume].some((n) => !Number.isFinite(n) || n <= 0)
    ) {
      rejectedRows++;
      continue;
    }

    const safeHigh = Math.max(high, open, close);
    const safeLow = Math.min(low, open, close);
    const isoDate = parsedDate.toISOString().slice(0, 10);

    cleaned.push({
      symbol: symbol.toUpperCase(),
      date: isoDate,
      open: roundPrice(open),
      high: roundPrice(safeHigh),
      low: roundPrice(safeLow),
      close: roundPrice(close),
      volume: Math.round(volume),
      traded_value: Math.round(volume * ((safeHigh + safeLow + close) / 3)),
    });
  }

  if (cleaned.length < 15) {
    return {
      bars: [],
      rejectedRows,
      error: `Only ${cleaned.length} valid rows found (${rejectedRows} rejected). Provide at least 15 valid sessions for indicator calculations.`,
    };
  }

  // Deduplicate by date and sort ascending
  const byDate = new Map<string, OhlcvBar>();
  for (const bar of cleaned) {
    byDate.set(bar.date, bar);
  }
  const sorted = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

  return { bars: sorted, rejectedRows };
}
