import { describe, it, expect } from 'vitest';
import { emailTemplates } from '@/lib/email';
import { smsTemplates } from '@/lib/sms';

// Cycle 2026-12-13-0452 probe: requestId shape totality at the notification
// template boundary. operatorNewRequest (email.ts) and smsTemplates.newMessage
// both call data.requestId.slice(0, 8) with no type guard, so a shape-shifted
// stored request id (number/boolean/array/object/null forwarded from a row)
// throws a bare TypeError and aborts the operator/rider notification.
// Invariant: the templates never throw a bare TypeError for a non-string
// requestId; a non-string id denotes no usable id (renders without a
// fabricated id), while genuine string ids behave exactly as before.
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

describe('requestId shape totality — notification templates', () => {
  it('control: genuine string requestId behaves exactly (email + sms)', () => {
    const out = emailTemplates.operatorNewRequest({ ...base });
    expect(out.html).toContain('Request ID: req-synt');
    const sms = smsTemplates.newMessage({ senderName: 'Rider', requestId: 'req-synthetic-1', appUrl: 'https://businto.com' });
    expect(sms.content).toContain('Trip #req-synt');
  });
  it('hostile: non-string requestId never throws a bare TypeError (email)', () => {
    const hostile: any[] = [12345, true, 1.5, ['req-1'], { id: 'req-1' }, null, undefined];
    for (const v of hostile) {
      expect(() => emailTemplates.operatorNewRequest({ ...base, requestId: v }), `threw for ${String(v)}`).not.toThrow();
    }
  });
  it('hostile: non-string requestId never throws a bare TypeError (sms)', () => {
    const hostile: any[] = [12345, true, 1.5, ['req-1'], { id: 'req-1' }, null, undefined];
    for (const v of hostile) {
      expect(() => smsTemplates.newMessage({ senderName: 'Rider', requestId: v, appUrl: 'https://businto.com' }), `threw for ${String(v)}`).not.toThrow();
    }
  });
});
