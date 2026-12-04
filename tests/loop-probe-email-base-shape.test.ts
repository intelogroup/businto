import { describe, it, expect } from 'vitest';
import { getAppBaseUrl } from '@/lib/email';

// BUS probe (cycle 2026-12-04-1252): getAppBaseUrl hostile shapes.
// Cousin of BUS-EMAIL-BASE-ORIGIN-001 (same function): a shape-shifted
// provided URL (array/object/number/boolean from a caller or env-shaped
// value) is truthy, so it becomes `url` and reaches url.replace unguarded.
// Invariant: getAppBaseUrl never throws; a non-string provided value
// denotes no provided URL and falls back to the env/default exactly as
// an absent value does, while genuine string inputs behave as before.
describe('getAppBaseUrl — shape totality', () => {
  it('controls: genuine strings and absence behave exactly', () => {
    expect(getAppBaseUrl('https://example.com/')).toBe('https://example.com');
    expect(getAppBaseUrl('https://example.com')).toBe('https://example.com');
    expect(getAppBaseUrl()).toBe('https://businto.com');
    expect(getAppBaseUrl('')).toBe('https://businto.com');
  });
  it('hostile: non-string provided values fall back, never throw', () => {
    const hostile: any[] = [
      ['https://evil.example'],
      { url: 'https://evil.example' },
      12345,
      true,
      1.5,
    ];
    for (const v of hostile) {
      let result: string | undefined;
      expect(() => { result = getAppBaseUrl(v); }, `threw for ${String(v)}`).not.toThrow();
      expect(result, `fabricated for ${String(v)}`).toBe('https://businto.com');
    }
  });
});
