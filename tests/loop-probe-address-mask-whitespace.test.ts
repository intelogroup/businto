import { describe, it, expect } from 'vitest';
import { maskStreetNumber, obfuscateAddress } from '@/lib/location-utils';

// Loop probe 2026-12-02-0452 (new): address-mask whitespace canonicalization.
// maskStreetNumber is used in operator-facing email (src/lib/email.ts:766,770,775)
// to hide the rider's house number as 'xxx'; obfuscateAddress strips it entirely.
// Both anchor the house-number regex at ^\d+ without trimming first, so an
// address stored with leading whitespace keeps its house number verbatim.
// Invariant: a masked/obfuscated address never contains the original house
// number, regardless of leading whitespace; genuine addresses mask exactly.
describe('address mask whitespace canonicalization', () => {
  it('control: genuine addresses mask exactly as before', () => {
    expect(maskStreetNumber('456 Maple St, Boston, MA')).toBe('xxx Maple St, Boston, MA');
    expect(obfuscateAddress('456 Maple St, Boston, MA')).toBe('Maple St, Boston, MA');
  });
  it('hostile: leading-whitespace addresses do not leak the house number', () => {
    for (const v of [' 456 Maple St, Boston, MA', '\t456 Maple St, Boston, MA', '  456 Maple St, Boston, MA']) {
      expect(maskStreetNumber(v), `mask leaked for ${JSON.stringify(v)}: ${maskStreetNumber(v)}`).not.toContain('456');
      expect(obfuscateAddress(v), `obfuscate leaked for ${JSON.stringify(v)}: ${obfuscateAddress(v)}`).not.toContain('456');
    }
  });
});
