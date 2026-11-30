import { describe, it, expect } from 'vitest';
import { formatTripDate } from '@/lib/utils';

// Loop probe 2026-11-30-0452 (new): trip-date presentation shape totality.
// Sibling of BUS-TRIP-TIME-SHAPE-001 (formatTripTime, fixed bad458b8-era):
// formatTripTime now refuses non-strings with 'Not set', but formatTripDate
// passes its argument straight into new Date(...) unchecked.
// Invariant: formatTripDate never fabricates a real-looking calendar date
// from a shape-shifted stored value and never renders the literal
// 'Invalid Date'; every hostile shape yields a deliberate non-date result
// (or throws nothing). Controls: genuine date strings format exactly.
describe('trip date shape totality', () => {
  it('control: genuine stored date strings format exactly', () => {
    expect(formatTripDate('2026-12-25T12:00:00Z')).toBe('Dec 25, 2026');
    expect(formatTripDate('2026-01-05T12:00:00Z')).toBe('Jan 5, 2026');
  });

  it('hostile: shape-shifted stored values never fabricate a date or render Invalid Date', () => {
    const hostile: any[] = [null, undefined, 0, 1767225600000, true, {}, [], 'not-a-date', ''];
    for (const value of hostile) {
      let result: unknown;
      expect(() => { result = formatTripDate(value); }, `threw for ${String(value)}`).not.toThrow();
      expect(typeof result).toBe('string');
      expect(result).not.toBe('Invalid Date');
      // A fabricated real-looking date (e.g. 'Jan 1, 1970' from null/0/true,
      // or a genuine-looking date coerced from a numeric timestamp) fails.
      expect(result, `fabricated date for ${String(value)}: ${String(result)}`).not.toMatch(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}, \d{4}$/);
    }
  });
});
