/**
 * PERMANENT REGRESSION — BUS-NOTIFY-FLOOD-FANOUT-001 (adversarial-loop probe cycle 2026-12-16-0452; scout candidate 2026-12-14, throttle leg)
 * Invariant: paid outbound notification sends are throttled per user.
 * POST /api/quotes/notify sends one paid email (and SMS when opted in) and
 * mints one persistent claim code per call, with no per-user throttle —
 * a 30-call burst from one user on their own open request should NOT
 * produce 30 successful sends.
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
  h.store.profiles = [{ id: 'user-1', email: 'owner@example.test', full_name: 'Owner', phone: '+10000000000', sms_opt_in: true }];
  h.store.transport_requests = [
    { id: 'req-open', user_id: 'user-1', status: 'quoted', service_type: 'airport', pickup_fuzzy: 'Everett', dropoff_fuzzy: 'Logan', start_date: '2026-12-01', quotes: [] },
  ];
  h.sentEmails.length = 0; h.sentSMS.length = 0; h.mintCalls.length = 0;
}

function call() {
  const req = new NextRequest('http://localhost/api/quotes/notify', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tripRequestId: 'req-open', quoteCount: 3, emailType: 'quote_received' }),
  });
  return POST(req);
}

describe('notify paid-send flood (regression)', () => {
  beforeEach(seed);
  it('control: a single notify call succeeds with one email + one SMS', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(h.sentEmails.length).toBe(1);
    expect(h.sentSMS.length).toBe(1);
  });
  it('a 30-call burst from one user is throttled (not 30 paid sends)', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 30; i++) statuses.push((await call()).status);
    const ok = statuses.filter((s) => s === 200).length;
    expect(ok).toBeLessThan(30);
    expect(h.sentEmails.length).toBeLessThan(30);
  });
});
