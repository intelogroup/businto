import { describe, it, expect } from 'vitest';
import { maskStreetNumber, obfuscateAddress } from '@/lib/location-utils';

// Loop probe 2026-12-13-2052 (new, privacy): address-mask prefix bypass.
// maskStreetNumber is used in operator-facing email (src/lib/email.ts
// operatorNewRequest) to hide the rider's house number as 'xxx';
// obfuscateAddress strips it entirely. Both anchor the house-number regex
// at the start of the (trimStart'ed) string. trimStart removes ASCII and
// Unicode White_Space but NOT zero-width characters (U+200B/U+200D/U+2060),
// and a leading unit line ("Apt 4, ...") also moves the house number off
// the anchor. Invariant: a masked/obfuscated address never contains the
// original house number, whatever harmless prefix the stored address
// carries; genuine addresses mask exactly.
describe('loop probe: address mask prefix bypass', () => {
  it('control: genuine addresses mask exactly as before', () => {
    expect(maskStreetNumber('456 Maple St, Boston, MA')).toBe('xxx Maple St, Boston, MA');
    expect(obfuscateAddress('456 Maple St, Boston, MA')).toBe('Maple St, Boston, MA');
    expect(maskStreetNumber('456 Maple St, Apt 4, Boston, MA')).not.toContain('456');
  });

  it('hostile: invisible-character prefixes do not leak the house number', () => {
    for (const v of ['\u200B456 Maple St, Boston, MA', '\u200D456 Maple St, Boston, MA', '\u2060456 Maple St, Boston, MA']) {
      expect(maskStreetNumber(v), `mask leaked for ${JSON.stringify(v)}: ${maskStreetNumber(v)}`).not.toContain('456');
      expect(obfuscateAddress(v), `obfuscate leaked for ${JSON.stringify(v)}: ${obfuscateAddress(v)}`).not.toContain('456');
    }
  });

  it('hostile: a leading unit line does not leak the house number', () => {
    for (const v of ['Apt 4, 456 Maple St, Boston, MA', 'Unit 2, 456 Maple St, Boston, MA']) {
      expect(maskStreetNumber(v), `mask leaked for ${JSON.stringify(v)}: ${maskStreetNumber(v)}`).not.toContain('456');
      expect(obfuscateAddress(v), `obfuscate leaked for ${JSON.stringify(v)}: ${obfuscateAddress(v)}`).not.toContain('456');
    }
  });
});
