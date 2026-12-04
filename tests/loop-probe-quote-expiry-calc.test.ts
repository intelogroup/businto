import { describe, it, expect } from 'vitest';
import { calculateQuoteExpiry, DEFAULT_QUOTE_EXPIRY_HOURS } from '@/lib/quote-expiry';

function approxHours(iso: string): number {
  const t = new Date(iso).getTime();
  expect(Number.isNaN(t)).toBe(false);
  return (t - Date.now()) / 3_600_000;
}

describe('loop probe: calculateQuoteExpiry hostile durations', () => {
  it('control: genuine durations produce the expected expiry', () => {
    expect(approxHours(calculateQuoteExpiry())).toBeCloseTo(DEFAULT_QUOTE_EXPIRY_HOURS, 0);
    expect(approxHours(calculateQuoteExpiry(2))).toBeCloseTo(2, 0);
    expect(approxHours(calculateQuoteExpiry(1))).toBeCloseTo(1, 0);
  });

  it('hostile: non-finite / shape-shifted durations fall back to the default, never throw', () => {
    const hostile: unknown[] = [NaN, Infinity, -Infinity, 'abc', null, {}, [], true];
    for (const h of hostile) {
      const iso = calculateQuoteExpiry(h as number);
      expect(typeof iso).toBe('string');
      expect(approxHours(iso)).toBeCloseTo(DEFAULT_QUOTE_EXPIRY_HOURS, 0);
    }
  });
});
