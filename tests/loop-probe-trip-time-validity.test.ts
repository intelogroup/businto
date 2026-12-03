/**
 * LOOP PROBE — cycle 2026-12-03-1252 (Businto) — NEW
 * src/lib/utils.ts formatTripTime validates only typeof/falsiness, never
 * that the string parses to a real time: '25:00' -> '1:00 PM',
 * 'abc' -> 'NaN:undefined AM', '14' -> '2:undefined PM'. Its sibling
 * formatTripDate validates (isNaN -> 'Not set').
 * Invariant: formatTripTime returns 'Not set' for any string that does
 * not denote a valid HH:MM[:SS] time; genuine strings format exactly.
 */
import { describe, it, expect } from 'vitest';
import { formatTripTime } from '@/lib/utils';

const invalid: string[] = ['25:00', '99:99', 'abc', ':', '14', '-1:30', '14:75', '  '];

describe('formatTripTime — validity totality', () => {
  it('control: genuine times behave exactly as before', () => {
    expect(formatTripTime('14:30:00')).toBe('2:30 PM');
    expect(formatTripTime('08:05')).toBe('8:05 AM');
    expect(formatTripTime('00:00')).toBe('12:00 AM');
    expect(formatTripTime('12:00')).toBe('12:00 PM');
    expect(formatTripTime('')).toBe('Not set');
    expect(formatTripTime(null as any)).toBe('Not set');
  });
  it('returns Not set for invalid time strings, never fabricates', () => {
    for (const v of invalid) {
      expect(formatTripTime(v)).toBe('Not set');
    }
  });
});
