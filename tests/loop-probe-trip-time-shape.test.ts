/**
 * LOOP PROBE — cycle 2026-11-28-1252 (Businto) — NEW
 * src/lib/utils.ts formatTripTime(timeString) calls timeString.split(':')
 * after only a falsiness check; a truthy non-string stored trip time
 * (number, boolean, array, object, float) throws a bare TypeError instead
 * of degrading to the helper's own 'Not set' fallback.
 * Invariant: formatTripTime never throws; non-string values return
 * 'Not set'; genuine strings format exactly as before.
 */
import { describe, it, expect } from 'vitest';
import { formatTripTime } from '@/lib/utils';

const hostile: any[] = [12345, true, ['08:00'], { t: '08:00' }, 1.5];

describe('formatTripTime — shape totality', () => {
  it('control: genuine times behave exactly as before', () => {
    expect(formatTripTime('14:30:00')).toBe('2:30 PM');
    expect(formatTripTime('08:05')).toBe('8:05 AM');
    expect(formatTripTime('')).toBe('Not set');
    expect(formatTripTime(null as any)).toBe('Not set');
    expect(formatTripTime(undefined as any)).toBe('Not set');
  });
  it('never throws on shape-shifted times', () => {
    for (const v of hostile) {
      expect(() => formatTripTime(v)).not.toThrow();
    }
  });
  it('returns Not set for non-string times', () => {
    for (const v of hostile) {
      expect(formatTripTime(v)).toBe('Not set');
    }
  });
});
