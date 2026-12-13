import { describe, it, expect } from 'vitest';
import { emailTemplates } from '@/lib/email';

// Probe cycle 2026-12-12-2052: operatorOrderDetails payout amount hostile shapes.
// Invariant: template never throws a bare TypeError; a non-number/non-finite
// quoteAmount denotes no usable payout (renders 'TBD', as this template does
// for quoteAmount 0) and never a fabricated $ amount; genuine values exact.
const base: any = {
  operatorName: 'Synthetic Operator',
  parentName: 'Synthetic Parent',
  parentEmail: 'parent@example.test',
  parentPhone: '555-0100',
  quoteAmount: 150,
  pickup: '1 Main St, Everett, MA',
  dropoff: '2 School St, Somerville, MA',
  date: '2026-06-01',
  time: '07:30',
  vehicleType: 'mini_bus',
  confirmationCode: 'SYNTH-1',
  bookingId: 'booking-synthetic-1',
};
describe('operatorOrderDetails payout shape totality', () => {
  it('control: genuine values exact', () => {
    const out = emailTemplates.operatorOrderDetails({ ...base });
    expect(out.subject).toBe('Order Details - Booking SYNTH-1 Confirmed');
    expect(out.html).toContain('$150.00');
    const zero = emailTemplates.operatorOrderDetails({ ...base, quoteAmount: 0 });
    expect(zero.html).toContain('TBD');
    expect(zero.html).not.toContain('$0.00');
  });
  it('hostile: non-number/non-finite payout never throws, no fabricated payout', () => {
    const hostile: any[] = ['150', true, ['150'], { amount: 150 }, null, undefined, NaN, Infinity];
    for (const v of hostile) {
      let out: any;
      expect(() => { out = emailTemplates.operatorOrderDetails({ ...base, quoteAmount: v }); }, `threw quoteAmount ${String(v)}`).not.toThrow();
      expect(out.html).toContain('TBD');
      expect(out.html).not.toContain('$150.00');
      expect(out.html).not.toContain('$NaN');
      expect(out.html).not.toContain('$Infinity');
    }
  });
});

// Family census (systemic lane): every other template amount in email.ts
// obeys the same invariant — bookingConfirmation amount, paymentSuccess
// routingFee / operatorQuote / amount.
describe('email template amount census', () => {
  const hostile: any[] = ['150', true, ['150'], { amount: 150 }, null, undefined, NaN, Infinity];
  it('bookingConfirmation: genuine exact, hostile renders TBD', () => {
    const b: any = { userName: 'Synthetic Rider', confirmationCode: 'SYNTH-2', operatorName: 'Synthetic Operator', vehicleType: 'mini_bus', pickupAddress: '1 Main St', dropoffAddress: '2 School St', date: '2026-06-01', amount: 200 };
    expect(emailTemplates.bookingConfirmation({ ...b }).html).toContain('$200.00');
    for (const v of hostile) {
      let out: any;
      expect(() => { out = emailTemplates.bookingConfirmation({ ...b, amount: v }); }, `threw amount ${String(v)}`).not.toThrow();
      expect(out.html).toContain('TBD');
      expect(out.html).not.toContain('$200.00');
      expect(out.html).not.toContain('$NaN');
    }
  });
  it('paymentSuccess: genuine exact, hostile fee falls back, hostile quote falls back to amount then TBD', () => {
    const p: any = { userName: 'Synthetic Rider', confirmationCode: 'SYNTH-3', amount: 200, routingFee: 2.5, operatorQuote: 150 };
    const ok = emailTemplates.paymentSuccess({ ...p });
    expect(ok.subject).toContain('$2.50');
    expect(ok.html).toContain('$150.00');
    for (const v of hostile) {
      let out: any;
      expect(() => { out = emailTemplates.paymentSuccess({ ...p, routingFee: v }); }, `threw routingFee ${String(v)}`).not.toThrow();
      expect(out.subject).toContain('$1.99');
      expect(() => { out = emailTemplates.paymentSuccess({ ...p, operatorQuote: v }); }, `threw operatorQuote ${String(v)}`).not.toThrow();
      expect(out.html).toContain('$200.00');
      expect(() => { out = emailTemplates.paymentSuccess({ ...p, operatorQuote: v, amount: v }); }, `threw both ${String(v)}`).not.toThrow();
      expect(out.html).toContain('TBD');
      expect(out.html).not.toContain('$NaN');
    }
  });
});
