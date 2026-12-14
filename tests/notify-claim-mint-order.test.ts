/**
 * PERMANENT REGRESSION — BUS-NOTIFY-CLAIM-MINT-ORDER-001 (adversarial-loop probe cycle 2026-12-14-1252; scout candidate 2026-12-14, quotes/notify)
 * Invariant: no durable claim credential is minted before the caller's
 * ownership and the request's lifecycle state are verified.
 * POST /api/quotes/notify calls generateTripViewLink (which calls
 * createClaimCode, a persistent 30-day trip_view credential) BEFORE it
 * fetches the request with the ownership filter and BEFORE the
 * isOpenRequestStatus lifecycle guard. So a refused call (foreign,
 * closed, or nonexistent request) still mints a live claim code.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const h = vi.hoisted(() => {
  type Row = Record<string, any>;
  const store: Record<string, Row[]> = { profiles: [], transport_requests: [] };
  const sentEmails: any[] = [];
  const sentSMS: any[] = [];
  const mintCalls: Array<{ tripId: string }> = [];
  class QB {
    table: string; filters: Array<[string, any]> = [];
    constructor(t: string) { this.table = t; }
    select() { return this; }
    eq(k: string, v: any) { this.filters.push([k, v]); return this; }
    match(r: Row) { return this.filters.every(([k, v]) => r[k] === v); }
    async single() {
      const rows = (store[this.table] || []).filter((r) => this.match(r));
      return rows.length ? { data: rows[0], error: null } : { data: null, error: { message: 'not found' } };
    }
  }
  return { store, QB, sentEmails, sentSMS, mintCalls };
});

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) },
    from: (t: string) => new h.QB(t),
  }),
}));
vi.mock('@/lib/email', () => ({
  sendEmail: async (m: any) => { h.sentEmails.push(m); return { success: true }; },
  emailTemplates: { quoteReceived: (d: any) => ({ subject: 'quote', html: `<p>${d.operatorName} ${d.price}</p>` }) },
}));
vi.mock('@/lib/email-helpers', () => ({
  generateTripViewLink: async (tripId: string) => { h.mintCalls.push({ tripId }); return 'https://example.test/claim/CODE'; },
}));
vi.mock('@/lib/tokens', () => ({ generateUserTripToken: () => 'tok' }));
vi.mock('@/lib/sms', () => ({
  sendSMS: async (m: any) => { h.sentSMS.push(m); return { success: true }; },
  smsTemplates: { newRequestAlert: (d: any) => ({ body: `alert ${d.serviceType}` }) },
}));

import { POST } from '@/app/api/quotes/notify/route';

function seed() {
  h.store.profiles = [{ id: 'user-1', email: 'owner@example.test', full_name: 'Owner', phone: '+10000000000', sms_opt_in: false }];
  const mk = (id: string, user_id: string, status: string) => ({ id, user_id, status, service_type: 'airport', pickup_fuzzy: 'Everett', dropoff_fuzzy: 'Logan', start_date: '2026-12-01', quotes: [] });
  h.store.transport_requests = [
    mk('req-open', 'user-1', 'quoted'),
    mk('req-foreign', 'user-2', 'quoted'),
    mk('req-cancelled', 'user-1', 'cancelled'),
  ];
  h.sentEmails.length = 0; h.sentSMS.length = 0; h.mintCalls.length = 0;
}

function call(tripRequestId: string) {
  const req = new NextRequest('http://localhost/api/quotes/notify', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tripRequestId, quoteCount: 3, emailType: 'quote_received' }),
  });
  return POST(req);
}

describe('notify mints claim code only after ownership/lifecycle checks (regression)', () => {
  beforeEach(seed);
  it('control: own open request notifies and mints exactly one link', async () => {
    const res = await call('req-open');
    expect(res.status).toBe(200);
    expect(h.mintCalls.length).toBe(1);
    expect(h.sentEmails.length).toBe(1);
  });
  it('attack: foreign request is refused AND mints no claim code', async () => {
    const res = await call('req-foreign');
    expect(res.status).toBe(404);
    expect(h.mintCalls.length).toBe(0);
    expect(h.sentEmails.length).toBe(0);
  });
  it('attack: own cancelled request is refused AND mints no claim code', async () => {
    const res = await call('req-cancelled');
    expect(res.status).toBe(409);
    expect(h.mintCalls.length).toBe(0);
    expect(h.sentEmails.length).toBe(0);
  });
  it('attack: nonexistent request is refused AND mints no claim code', async () => {
    const res = await call('req-missing');
    expect(res.status).toBe(404);
    expect(h.mintCalls.length).toBe(0);
  });
});
