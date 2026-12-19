import {
  OhlcvBar,
  OrderBlockZone,
  SignalClassification,
  SignalFactor,
  SupportResistanceLevel,
  TechnicalIndicatorsSeries,
  TechnicalSignal,
} from '../types/market';

export function calculateSma(values: number[], period: number): (number | null)[] {
  const result: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period) return result;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) {
      sum -= values[i - period];
    }
    if (i >= period - 1) {
      result[i] = Math.round((sum / period) * 1000) / 1000;
    }
  }
  return result;
}

export function calculateEma(values: number[], period: number): (number | null)[] {
  const result: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period) return result;

  let seedSum = 0;
  for (let i = 0; i < period; i++) {
    seedSum += values[i];
  }
  let ema = seedSum / period;
  result[period - 1] = Math.round(ema * 1000) / 1000;

  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    result[i] = Math.round(ema * 1000) / 1000;
  }
  return result;
}

export function calculateRsi14(closes: number[], period = 14): (number | null)[] {
  const result: (number | null)[] = new Array(closes.length).fill(null);
  if (closes.length <= period) return result;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;

  const firstRs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  result[period] = avgLoss === 0 ? 100 : Math.round((100 - 100 / (1 + firstRs)) * 100) / 100;

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    if (avgLoss === 0) {
      result[i] = 100;
    } else {
      const rs = avgGain / avgLoss;
      result[i] = Math.round((100 - 100 / (1 + rs)) * 100) / 100;
    }
  }
  return result;
}

export function calculateMacd(
  closes: number[],
  fast = 12,
  slow = 26,
  signalPeriod = 9
): {
  macdLine: (number | null)[];
  macdSignal: (number | null)[];
  macdHistogram: (number | null)[];
} {
  const emaFast = calculateEma(closes, fast);
  const emaSlow = calculateEma(closes, slow);

  const macdLine: (number | null)[] = closes.map((_, i) => {
    const f = emaFast[i];
    const s = emaSlow[i];
    return f !== null && s !== null ? Math.round((f - s) * 1000) / 1000 : null;
  });

  const validMacdValues: number[] = [];
  const validIndices: number[] = [];
  macdLine.forEach((v, idx) => {
    if (v !== null) {
      validMacdValues.push(v);
      validIndices.push(idx);
    }
  });

  const signalEma = calculateEma(validMacdValues, signalPeriod);
  const macdSignal: (number | null)[] = new Array(closes.length).fill(null);
  const macdHistogram: (number | null)[] = new Array(closes.length).fill(null);

  signalEma.forEach((sigVal, j) => {
    const originalIdx = validIndices[j];
    const macdVal = macdLine[originalIdx];
    if (sigVal !== null && macdVal !== null) {
      macdSignal[originalIdx] = sigVal;
      macdHistogram[originalIdx] = Math.round((macdVal - sigVal) * 1000) / 1000;
    }
  });

  return { macdLine, macdSignal, macdHistogram };
}

export function calculateBollingerBands(
  closes: number[],
  period = 20,
  stdDevMult = 2
): {
  bbUpper: (number | null)[];
  bbMiddle: (number | null)[];
  bbLower: (number | null)[];
} {
  const middle = calculateSma(closes, period);
  const bbUpper: (number | null)[] = new Array(closes.length).fill(null);
  const bbLower: (number | null)[] = new Array(closes.length).fill(null);

  for (let i = period - 1; i < closes.length; i++) {
    const mean = middle[i];
    if (mean === null) continue;
    let sqDiffSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = closes[j] - mean;
      sqDiffSum += diff * diff;
    }
    const stdDev = Math.sqrt(sqDiffSum / period);
    bbUpper[i] = Math.round((mean + stdDevMult * stdDev) * 100) / 100;
    bbLower[i] = Math.round((mean - stdDevMult * stdDev) * 100) / 100;
  }

  return { bbUpper, bbMiddle: middle, bbLower };
}

export function calculateAtr14(bars: OhlcvBar[], period = 14): (number | null)[] {
  const result: (number | null)[] = new Array(bars.length).fill(null);
  if (bars.length <= period) return result;

  const trueRanges: number[] = [bars[0].high - bars[0].low];
  for (let i = 1; i < bars.length; i++) {
    const prevClose = bars[i - 1].close;
    const tr = Math.max(
      bars[i].high - bars[i].low,
      Math.abs(bars[i].high - prevClose),
      Math.abs(bars[i].low - prevClose)
    );
    trueRanges.push(tr);
  }

  let atr = 0;
  for (let i = 1; i <= period; i++) {
    atr += trueRanges[i];
  }
  atr /= period;
  result[period] = Math.round(atr * 1000) / 1000;

  for (let i = period + 1; i < bars.length; i++) {
    atr = (atr * (period - 1) + trueRanges[i]) / period;
    result[i] = Math.round(atr * 1000) / 1000;
  }
  return result;
}

export function calculateObv(bars: OhlcvBar[]): number[] {
  const obv: number[] = [0];
  for (let i = 1; i < bars.length; i++) {
    if (bars[i].close > bars[i - 1].close) {
      obv.push(obv[i - 1] + bars[i].volume);
    } else if (bars[i].close < bars[i - 1].close) {
      obv.push(obv[i - 1] - bars[i].volume);
    } else {
      obv.push(obv[i - 1]);
    }
  }
  return obv;
}

/**
 * Rolling 20-session VWAP on daily OHLCV bars (monthly institutional anchor proxy).
 */
export function calculateRollingVwap(bars: OhlcvBar[], window = 20): (number | null)[] {
  const vwap: (number | null)[] = new Array(bars.length).fill(null);
  for (let i = 0; i < bars.length; i++) {
    const start = Math.max(0, i - window + 1);
    let pvSum = 0;
    let vSum = 0;
    for (let j = start; j <= i; j++) {
      const typical = (bars[j].high + bars[j].low + bars[j].close) / 3;
      pvSum += typical * bars[j].volume;
      vSum += bars[j].volume;
    }
    if (vSum > 0) {
      vwap[i] = Math.round((pvSum / vSum) * 100) / 100;
    }
  }
  return vwap;
}

export function computeAllIndicators(bars: OhlcvBar[]): TechnicalIndicatorsSeries {
  const closes = bars.map((b) => b.close);
  const dates = bars.map((b) => b.date);
  const sma20 = calculateSma(closes, 20);
  const sma50 = calculateSma(closes, 50);
  const sma200 = calculateSma(closes, 200);
  const ema12 = calculateEma(closes, 12);
  const ema26 = calculateEma(closes, 26);
  const rsi14 = calculateRsi14(closes, 14);
  const { macdLine, macdSignal, macdHistogram } = calculateMacd(closes, 12, 26, 9);
  const { bbUpper, bbMiddle, bbLower } = calculateBollingerBands(closes, 20, 2);
  const atr14 = calculateAtr14(bars, 14);
  const obv = calculateObv(bars);
  const vwap = calculateRollingVwap(bars, 20);

  return {
    dates,
    sma20,
    sma50,
    sma200,
    ema12,
    ema26,
    rsi14,
    macdLine,
    macdSignal,
    macdHistogram,
    bbUpper,
    bbMiddle,
    bbLower,
    atr14,
    obv,
    vwap,
  };
}

/**
 * Rule-based Support and Resistance detection using swing-high/swing-low pivots
 * clustered within 1.4% tolerance bands.
 */
export function detectSupportResistance(bars: OhlcvBar[]): SupportResistanceLevel[] {
  if (bars.length < 25) return [];
  const lookbackBars = bars.slice(-140);
  const currentPrice = lookbackBars[lookbackBars.length - 1].close;
  const pivotWindow = 4;

  interface RawPivot {
    price: number;
    date: string;
    kind: 'high' | 'low';
  }
  const pivots: RawPivot[] = [];

  for (let i = pivotWindow; i < lookbackBars.length - pivotWindow; i++) {
    const bar = lookbackBars[i];
    let isSwingHigh = true;
    let isSwingLow = true;
    for (let j = i - pivotWindow; j <= i + pivotWindow; j++) {
      if (j === i) continue;
      if (lookbackBars[j].high >= bar.high) isSwingHigh = false;
      if (lookbackBars[j].low <= bar.low) isSwingLow = false;
    }
    if (isSwingHigh) pivots.push({ price: bar.high, date: bar.date, kind: 'high' });
    if (isSwingLow) pivots.push({ price: bar.low, date: bar.date, kind: 'low' });
  }

  // Cluster pivots within 1.5%
  const clusters: { prices: number[]; dates: string[]; avg: number }[] = [];
  for (const p of pivots) {
    const existing = clusters.find((c) => Math.abs(c.avg - p.price) / c.avg <= 0.015);
    if (existing) {
      existing.prices.push(p.price);
      existing.dates.push(p.date);
      existing.avg = existing.prices.reduce((a, b) => a + b, 0) / existing.prices.length;
    } else {
      clusters.push({ prices: [p.price], dates: [p.date], avg: p.price });
    }
  }

  const levels: SupportResistanceLevel[] = clusters
    .map((c, idx) => {
      const avgPrice = Math.round(c.avg * 100) / 100;
      const zoneHalf = Math.max(avgPrice * 0.006, 0.25);
      const touches = c.prices.length;
      const type: 'support' | 'resistance' = avgPrice <= currentPrice ? 'support' : 'resistance';
      const strength: 'Strong' | 'Moderate' | 'Minor' =
        touches >= 3 ? 'Strong' : touches === 2 ? 'Moderate' : 'Minor';
      return {
        id: `sr-${idx}-${avgPrice}`,
        type,
        price: avgPrice,
        zoneLow: Math.round((avgPrice - zoneHalf) * 100) / 100,
        zoneHigh: Math.round((avgPrice + zoneHalf) * 100) / 100,
        touches,
        lastTouchedDate: c.dates[c.dates.length - 1],
        strength,
      };
    })
    .sort((a, b) => b.touches - a.touches || Math.abs(a.price - currentPrice) - Math.abs(b.price - currentPrice));

  const supports = levels.filter((l) => l.type === 'support').slice(0, 3);
  const resistances = levels.filter((l) => l.type === 'resistance').slice(0, 3);

  return [...resistances, ...supports].sort((a, b) => b.price - a.price);
}

/**
 * Rule-based Algorithmic Order Block Detection:
 * - Bullish OB: Last bearish candle preceding an upward displacement >= 1.35 * ATR14
 *   that closes above the prior 3-bar high.
 * - Bearish OB: Last bullish candle preceding a downward displacement >= 1.35 * ATR14
 *   that closes below the prior 3-bar low.
 * Tracks whether subsequent price action has mitigated (re-entered) the zone.
 */
export function detectOrderBlocks(bars: OhlcvBar[], atr14: (number | null)[]): OrderBlockZone[] {
  if (bars.length < 30) return [];
  const zones: OrderBlockZone[] = [];
  const startIdx = Math.max(20, bars.length - 120);

  for (let i = startIdx; i < bars.length - 3; i++) {
    const obBar = bars[i];
    const nextBar = bars[i + 1];
    const nextBar2 = bars[i + 2];
    const atr = atr14[i] ?? (obBar.high - obBar.low);
    if (atr <= 0) continue;

    const prior3High = Math.max(bars[i - 1].high, bars[i - 2].high, bars[i - 3].high);
    const prior3Low = Math.min(bars[i - 1].low, bars[i - 2].low, bars[i - 3].low);

    // Bullish Order Block check
    const isObBearish = obBar.close < obBar.open;
    const bullishImpulse = nextBar.close - obBar.low;
    const strongBullishMove =
      isObBearish &&
      bullishImpulse >= atr * 1.45 &&
      (nextBar.close > prior3High || nextBar2.close > prior3High);

    if (strongBullishMove) {
      let mitigated = false;
      let mitigationDate: string | undefined;
      for (let k = i + 2; k < bars.length; k++) {
        if (bars[k].low <= obBar.high) {
          mitigated = true;
          mitigationDate = bars[k].date;
          break;
        }
      }
      zones.push({
        id: `ob-bull-${obBar.date}`,
        type: 'bullish',
        zoneHigh: Math.round(obBar.high * 100) / 100,
        zoneLow: Math.round(obBar.low * 100) / 100,
        formationDate: obBar.date,
        displacementPct: Math.round(((nextBar.close - obBar.close) / obBar.close) * 10000) / 100,
        mitigated,
        mitigationDate,
      });
      continue;
    }

    // Bearish Order Block check
    const isObBullish = obBar.close > obBar.open;
    const bearishImpulse = obBar.high - nextBar.close;
    const strongBearishMove =
      isObBullish &&
      bearishImpulse >= atr * 1.45 &&
      (nextBar.close < prior3Low || nextBar2.close < prior3Low);

    if (strongBearishMove) {
      let mitigated = false;
      let mitigationDate: string | undefined;
      for (let k = i + 2; k < bars.length; k++) {
        if (bars[k].high >= obBar.low) {
          mitigated = true;
          mitigationDate = bars[k].date;
          break;
        }
      }
      zones.push({
        id: `ob-bear-${obBar.date}`,
        type: 'bearish',
        zoneHigh: Math.round(obBar.high * 100) / 100,
        zoneLow: Math.round(obBar.low * 100) / 100,
        formationDate: obBar.date,
        displacementPct: Math.round(((nextBar.close - obBar.close) / obBar.close) * 10000) / 100,
        mitigated,
        mitigationDate,
      });
    }
  }

  // Return up to 6 most recent order blocks (preferring unmitigated + recent)
  return zones.slice(-6).reverse();
}

/**
 * Deterministic rule-based technical signal scoring engine (0–100).
 * Base score starts at 50 (Neutral) and adjusts strictly based on calculated indicators.
 */
export function computeTechnicalSignal(
  bars: OhlcvBar[],
  indicators: TechnicalIndicatorsSeries
): TechnicalSignal {
  const n = bars.length - 1;
  if (n < 20) {
    return {
      score: 50,
      classification: 'NEUTRAL',
      factors: [],
      explanation: 'Insufficient historical sessions to generate a multi-factor technical signal.',
    };
  }

  const close = bars[n].close;
  const sma20 = indicators.sma20[n];
  const sma50 = indicators.sma50[n];
  const sma200 = indicators.sma200[n];
  const rsi14 = indicators.rsi14[n];
  const macd = indicators.macdLine[n];
  const macdSig = indicators.macdSignal[n];
  const macdHist = indicators.macdHistogram[n];
  const prevMacdHist = indicators.macdHistogram[n - 1];
  const bbUpper = indicators.bbUpper[n];
  const bbLower = indicators.bbLower[n];

  const factors: SignalFactor[] = [];
  let score = 50;

  // 1. Moving Average Alignment & Crossovers (up to +/- 18)
  if (sma20 !== null && sma50 !== null) {
    const maBull = close > sma20 && sma20 > sma50;
    const maBear = close < sma20 && sma20 < sma50;
    if (maBull) {
      score += 12;
      factors.push({
        name: 'MA Trend Alignment',
        value: `Price > SMA20 > SMA50`,
        impact: 12,
        bias: 'bullish',
        detail: `Close (PKR ${close.toFixed(2)}) trades above both SMA20 (${sma20.toFixed(2)}) and SMA50 (${sma50.toFixed(2)}).`,
      });
    } else if (maBear) {
      score -= 12;
      factors.push({
        name: 'MA Trend Alignment',
        value: `Price < SMA20 < SMA50`,
        impact: -12,
        bias: 'bearish',
        detail: `Close (PKR ${close.toFixed(2)}) remains suppressed below SMA20 (${sma20.toFixed(2)}) and SMA50 (${sma50.toFixed(2)}).`,
      });
    } else if (close > sma50) {
      score += 5;
      factors.push({
        name: 'MA Trend Alignment',
        value: `Above SMA50`,
        impact: 5,
        bias: 'bullish',
        detail: `Price holds above the 50-day average (${sma50.toFixed(2)}), indicating medium-term support.`,
      });
    } else {
      score -= 5;
      factors.push({
        name: 'MA Trend Alignment',
        value: `Below SMA50`,
        impact: -5,
        bias: 'bearish',
        detail: `Price sits beneath the 50-day average (${sma50.toFixed(2)}).`,
      });
    }
  }

  if (sma200 !== null && sma50 !== null) {
    if (sma50 > sma200 && close > sma200) {
      score += 8;
      factors.push({
        name: 'Long-Term Regime (SMA200)',
        value: `Golden Structure`,
        impact: 8,
        bias: 'bullish',
        detail: `SMA50 exceeds SMA200 (${sma200.toFixed(2)}) with price above long-term trendline.`,
      });
    } else if (sma50 < sma200 && close < sma200) {
      score -= 8;
      factors.push({
        name: 'Long-Term Regime (SMA200)',
        value: `Death Structure`,
        impact: -8,
        bias: 'bearish',
        detail: `SMA50 sits below SMA200 (${sma200.toFixed(2)}) with price under secular resistance.`,
      });
    } else {
      factors.push({
        name: 'Long-Term Regime (SMA200)',
        value: close >= sma200 ? 'Above SMA200' : 'Below SMA200',
        impact: close >= sma200 ? 3 : -3,
        bias: close >= sma200 ? 'bullish' : 'bearish',
        detail: `Price is ${close >= sma200 ? 'above' : 'below'} the 200-day baseline (${sma200.toFixed(2)}).`,
      });
      score += close >= sma200 ? 3 : -3;
    }
  }

  // 2. RSI 14 Momentum Condition (up to +/- 12)
  if (rsi14 !== null) {
    if (rsi14 >= 55 && rsi14 <= 70) {
      score += 10;
      factors.push({
        name: 'RSI (14) Momentum',
        value: `${rsi14.toFixed(1)}`,
        impact: 10,
        bias: 'bullish',
        detail: 'Healthy bullish momentum zone (55–70) without extreme overbought exhaustion.',
      });
    } else if (rsi14 > 70) {
      score += 4;
      factors.push({
        name: 'RSI (14) Overbought',
        value: `${rsi14.toFixed(1)}`,
        impact: 4,
        bias: 'neutral',
        detail: 'Strong trend strength, though RSI > 70 flags potential short-term pullback risk.',
      });
    } else if (rsi14 < 30) {
      score -= 6;
      factors.push({
        name: 'RSI (14) Oversold',
        value: `${rsi14.toFixed(1)}`,
        impact: -6,
        bias: 'bearish',
        detail: 'Heavy selling pressure (RSI < 30); oversold bounce watch active.',
      });
    } else if (rsi14 >= 30 && rsi14 < 45) {
      score -= 9;
      factors.push({
        name: 'RSI (14) Momentum',
        value: `${rsi14.toFixed(1)}`,
        impact: -9,
        bias: 'bearish',
        detail: 'Weak momentum below midline (30–45) reflecting persistent supply.',
      });
    } else {
      factors.push({
        name: 'RSI (14) Momentum',
        value: `${rsi14.toFixed(1)}`,
        impact: 0,
        bias: 'neutral',
        detail: 'Balanced RSI reading near 50 midline.',
      });
    }
  }

  // 3. MACD Crossover & Histogram Slope (up to +/- 11)
  if (macd !== null && macdSig !== null && macdHist !== null) {
    const expanding = prevMacdHist !== null ? macdHist > prevMacdHist : macdHist > 0;
    if (macd > macdSig && expanding) {
      score += 11;
      factors.push({
        name: 'MACD (12,26,9)',
        value: `+${macdHist.toFixed(2)} Hist`,
        impact: 11,
        bias: 'bullish',
        detail: 'MACD line trades above Signal with expanding positive histogram.',
      });
    } else if (macd < macdSig && !expanding) {
      score -= 11;
      factors.push({
        name: 'MACD (12,26,9)',
        value: `${macdHist.toFixed(2)} Hist`,
        impact: -11,
        bias: 'bearish',
        detail: 'MACD remains below Signal line with weakening negative histogram.',
      });
    } else {
      const delta = macd > macdSig ? 4 : -4;
      score += delta;
      factors.push({
        name: 'MACD (12,26,9)',
        value: `${macdHist >= 0 ? '+' : ''}${macdHist.toFixed(2)} Hist`,
        impact: delta,
        bias: delta > 0 ? 'bullish' : 'bearish',
        detail: `MACD is ${macd > macdSig ? 'above' : 'below'} Signal, momentum moderating.`,
      });
    }
  }

  // 4. Bollinger Band Interaction (up to +/- 6)
  if (bbUpper !== null && bbLower !== null && bbUpper > bbLower) {
    const pctB = (close - bbLower) / (bbUpper - bbLower);
    if (pctB > 0.65 && pctB <= 1.0) {
      score += 5;
      factors.push({
        name: 'Bollinger Band Position',
        value: `${Math.round(pctB * 100)}%B`,
        impact: 5,
        bias: 'bullish',
        detail: 'Price riding upper Bollinger Band expansion.',
      });
    } else if (pctB < 0.35 && pctB >= 0) {
      score -= 5;
      factors.push({
        name: 'Bollinger Band Position',
        value: `${Math.round(pctB * 100)}%B`,
        impact: -5,
        bias: 'bearish',
        detail: 'Price hugging lower Bollinger Band support.',
      });
    } else {
      factors.push({
        name: 'Bollinger Band Position',
        value: `${Math.round(pctB * 100)}%B`,
        impact: 0,
        bias: 'neutral',
        detail: 'Price consolidating near Bollinger 20-day midline.',
      });
    }
  }

  // 5. 10-Day Price Momentum & Volume Confirmation (up to +/- 10)
  const lookback10 = bars[Math.max(0, n - 10)].close;
  const mom10 = ((close - lookback10) / lookback10) * 100;
  const recentVolSlice = bars.slice(Math.max(0, n - 20), n);
  const avgVol = recentVolSlice.reduce((s, b) => s + b.volume, 0) / Math.max(1, recentVolSlice.length);
  const volRatio = bars[n].volume / Math.max(1, avgVol);
  const dayChg = close - bars[n - 1].close;

  if (mom10 > 3 && volRatio >= 1.15 && dayChg >= 0) {
    score += 8;
    factors.push({
      name: 'Momentum & Volume',
      value: `+${mom10.toFixed(1)}% · ${volRatio.toFixed(2)}x Vol`,
      impact: 8,
      bias: 'bullish',
      detail: '10-day price appreciation backed by above-average participation.',
    });
  } else if (mom10 < -3 && volRatio >= 1.15 && dayChg <= 0) {
    score -= 8;
    factors.push({
      name: 'Momentum & Volume',
      value: `${mom10.toFixed(1)}% · ${volRatio.toFixed(2)}x Vol`,
      impact: -8,
      bias: 'bearish',
      detail: '10-day drawdown reinforced by elevated distribution volume.',
    });
  } else {
    const momImpact = mom10 > 1 ? 3 : mom10 < -1 ? -3 : 0;
    score += momImpact;
    factors.push({
      name: 'Momentum & Volume',
      value: `${mom10 >= 0 ? '+' : ''}${mom10.toFixed(1)}% · ${volRatio.toFixed(2)}x Vol`,
      impact: momImpact,
      bias: momImpact > 0 ? 'bullish' : momImpact < 0 ? 'bearish' : 'neutral',
      detail: 'Moderate 10-day price velocity with standard turnover.',
    });
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  let classification: SignalClassification = 'NEUTRAL';
  if (clampedScore >= 75) classification = 'STRONG BULLISH';
  else if (clampedScore >= 60) classification = 'BULLISH';
  else if (clampedScore <= 25) classification = 'STRONG BEARISH';
  else if (clampedScore <= 40) classification = 'BEARISH';

  const topDrivers = [...factors]
    .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact))
    .slice(0, 2)
    .map((f) => f.name.toLowerCase())
    .join(' and ');

  const explanation = `Score ${clampedScore}/100 (${classification}) driven primarily by ${topDrivers || 'multi-factor technical alignment'}. ${
    clampedScore >= 60
      ? 'Trend and momentum readings currently favor buyers.'
      : clampedScore <= 40
        ? 'Trend and momentum readings reflect sustained selling pressure.'
        : 'Indicators show mixed signals with range-bound price action.'
  }`;

  return {
    score: clampedScore,
    classification,
    factors,
    explanation,
  };
}
