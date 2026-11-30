import { describe, it, expect } from 'vitest';
import { operatorQuoteEligibility, requestMatchesOperatorSpecialties } from '@/lib/policy';

// Loop probe 2026-11-29-2052 (new): policy-layer specialty/eligibility shape totality.
// Invariant: the policy helpers never throw on shape-shifted stored values;
// they return their declared boolean / eligibility verdict for every input shape.
describe('policy specialty shape totality', () => {
  it('control: eligibility verdicts exact for genuine boolean rows', () => {
    expect(operatorQuoteEligibility({ is_active: true, is_accepting_requests: true })).toEqual({ eligible: true });
    expect(operatorQuoteEligibility({ is_active: false })?.eligible).toBe(false);
    expect((operatorQuoteEligibility({ is_active: false }) as any).reason).toBe('inactive');
    expect(operatorQuoteEligibility({ is_accepting_requests: false })?.eligible).toBe(false);
    expect((operatorQuoteEligibility({ is_accepting_requests: false }) as any).reason).toBe('not_accepting_requests');
    expect(operatorQuoteEligibility(null)).toEqual({ eligible: true });
    expect(operatorQuoteEligibility(undefined)).toEqual({ eligible: true });
  });

  it('control: specialty matching exact for genuine array rows', () => {
    expect(requestMatchesOperatorSpecialties(['medical', 'school'], 'medical')).toBe(true);
    expect(requestMatchesOperatorSpecialties(['school'], 'medical')).toBe(false);
    expect(requestMatchesOperatorSpecialties([], 'medical')).toBe(true);
    expect(requestMatchesOperatorSpecialties(null, 'medical')).toBe(true);
    expect(requestMatchesOperatorSpecialties(undefined, 'medical')).toBe(true);
    expect(requestMatchesOperatorSpecialties(['medical'], null)).toBe(false);
  });

  it('hostile: non-array stored specialties never throw and return a boolean', () => {
    const hostile: any[] = [{}, 12345, true, 1.5, { 0: 'medical', length: 1 }];
    for (const specialties of hostile) {
      let result: unknown;
      expect(() => { result = requestMatchesOperatorSpecialties(specialties, 'medical'); }).not.toThrow();
      expect(typeof result).toBe('boolean');
    }
  });
});
