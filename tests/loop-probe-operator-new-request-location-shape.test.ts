import { describe, it, expect } from 'vitest';
import { emailTemplates } from '@/lib/email';

// BUS probe (cycle 2026-12-05-0452): operatorNewRequest pickupFuzzy hostile shapes.
// The template builds its subject's short location with
// data.pickupFuzzy.split(',')[0] and no type guard, so a shape-shifted
// stored fuzzy location (number/boolean/array/object/null from the
// transport_requests row a caller forwards) throws a bare TypeError and
// aborts the operator notification email entirely.
// Invariant: the template never throws a bare TypeError for a non-string
// pickupFuzzy; a non-string value denotes no usable short location (the
// sibling location helpers maskStreetNumber/obfuscateAddress return ''
// for non-strings), so the subject carries an empty short location,
// while genuine string inputs behave exactly as before.
const base: any = {
  operatorName: 'Synthetic Operator',
  serviceType: 'medical',
  serviceTypeDisplay: 'Medical',
  pickupAddress: '456 Maple St, Boston, MA',
  dropoffAddress: '789 Oak St, Cambridge, MA',
  pickupFuzzy: 'Boston, MA',
  dropoffFuzzy: 'Cambridge, MA',
  date: '2026-03-01',
  requirements: [],
  requestId: 'req-synthetic-1',
  claimLink: 'https://businto.com/claim/ABC123XYZ456',
};

describe('operatorNewRequest — pickupFuzzy shape totality', () => {
  it('control: genuine string pickupFuzzy behaves exactly', () => {
    const out = emailTemplates.operatorNewRequest({ ...base });
    expect(out.subject).toBe('Medical inquiry - Boston');
    expect(out.html).toContain('https://businto.com/claim/ABC123XYZ456');
  });
  it('hostile: non-string pickupFuzzy denotes no short location, never throws', () => {
    const hostile: any[] = [12345, true, 1.5, ['Boston, MA'], { city: 'Boston' }, null, undefined];
    for (const v of hostile) {
      let out: any;
      expect(() => { out = emailTemplates.operatorNewRequest({ ...base, pickupFuzzy: v }); }, `threw for ${String(v)}`).not.toThrow();
      expect(out.subject, `fabricated for ${String(v)}`).toBe('Medical inquiry - ');
      expect(out.html).toContain('https://businto.com/claim/ABC123XYZ456');
    }
  });
});
