import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getAppBaseUrl } from '@/lib/email';

// Loop probe 2026-11-30-1252 (new, from the 2026-11-30 Tier-1 scout queue):
// emailed platform links must always point at the canonical app origin.
// src/app/api/requests/route.ts and src/app/api/quotes/route.ts call
// getAppBaseUrl(process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin)
// — when the env var is unset, a request-derived origin flows into emailed
// links. getAppBaseUrl canonicalizes only vercel.app preview URLs in
// production; any other caller-influenced origin passes through verbatim.
// Invariant: in a non-development environment, getAppBaseUrl returns the
// canonical https://businto.com for every caller-influenced provided value
// and every non-canonical NEXT_PUBLIC_APP_URL value; the canonical value
// itself and the no-input default resolve exactly to https://businto.com.
describe('email base origin canonicalization', () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.NODE_ENV = 'production';
    delete process.env.VERCEL_ENV;
    delete process.env.NEXT_PUBLIC_APP_URL;
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it('control: canonical and default inputs resolve exactly', () => {
    expect(getAppBaseUrl()).toBe('https://businto.com');
    expect(getAppBaseUrl('https://businto.com')).toBe('https://businto.com');
    expect(getAppBaseUrl('https://businto.com/')).toBe('https://businto.com');
    // Pre-existing canonicalization: vercel.app previews are forced canonical.
    expect(getAppBaseUrl('https://businto-git-x.vercel.app')).toBe('https://businto.com');
  });

  it('hostile: caller-influenced provided origins never reach emailed links in production', () => {
    const hostile = [
      'https://evil.example',
      'http://attacker.test',
      'https://businto.com.evil.example',
      'https://evil.example/businto',
      '//evil.example',
    ];
    for (const value of hostile) {
      expect(getAppBaseUrl(value), `provided origin leaked: ${value}`).toBe('https://businto.com');
    }
  });

  it('hostile: non-canonical NEXT_PUBLIC_APP_URL never reaches emailed links in production', () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://evil.example';
    try {
      expect(getAppBaseUrl()).toBe('https://businto.com');
    } finally {
      delete process.env.NEXT_PUBLIC_APP_URL;
    }
  });
});
