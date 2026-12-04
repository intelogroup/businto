/**
 * LOOP PROBE — cycle 2026-12-04-0452 (Businto) — NEW
 * src/lib/sms.ts formatPhoneNumber calls phone.replace(/\D/g,'') after
 * no type guard at all: a shape-shifted stored phone value (a JSON
 * number from a numeric form field, null, boolean, array, object)
 * throws a bare TypeError instead of degrading, aborting the SMS
 * notification path (sendSMS formats the recipient before its
 * rate-limit / fallback handling can run).
 * Invariant: formatPhoneNumber never throws; a non-string value
 * denotes no usable number and returns '' (no digits to send to),
 * while genuine string inputs format exactly as before.
 */
import { describe, it, expect } from 'vitest';
import { formatPhoneNumber } from '@/lib/sms';

describe('formatPhoneNumber — shape totality', () => {
  it('control: genuine phone strings behave exactly as before', () => {
    expect(formatPhoneNumber('(617) 555-1234')).toBe('16175551234');
    expect(formatPhoneNumber('6175551234')).toBe('16175551234');
    expect(formatPhoneNumber('+1 617-555-1234')).toBe('16175551234');
    expect(formatPhoneNumber('16175551234')).toBe('16175551234');
    expect(formatPhoneNumber('')).toBe('');
    expect(formatPhoneNumber('no digits')).toBe('no digits');
  });
  it('hostile: shape-shifted values return a string, never throw', () => {
    const hostile: unknown[] = [6175551234, null, undefined, true, ['6175551234'], { phone: '6175551234' }, 1.5, NaN];
    for (const v of hostile) {
      const out = formatPhoneNumber(v as string);
      expect(typeof out).toBe('string');
      expect(out).toBe('');
    }
  });
});
