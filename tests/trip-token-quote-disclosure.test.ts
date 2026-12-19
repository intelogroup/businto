/**
 * PERMANENT REGRESSION — BUS-TRIP-TOKEN-QUOTE-DISCLOSURE-001 (adversarial-loop probe cycle 2026-12-18-2052)
 * Invariant: a view-token bearer receives only the explicit, rider-facing
 * quote fields — never internal quote columns (submitted_by auth-user id,
 * free-form metadata) that select('*') on quotes would hand over.
 * Route: GET /api/trips/view-by-token (trip half was sanitized under
 * BUS-VIEW-TOKEN-DISCLOSURE-001; the quotes half still selects '*').
 */
import { describe, it, expect, vi } from 'vitest';
import { NextRequest } from 'next/server';

const h = vi.hoisted(() => {
  type Row = Record<string, any>;
  const store: Record<string, Row[]> = { transport_requests: [], quotes: [] };
  class QB {
    table: string; filters: Array<[string, any]> = [];
    constructor(t: string) { this.table = t; }
    select() { return this; }
    eq(k: string, v: any) { this.filters.push([k, v]); return this; }
    order() { return this; }
    match(r: Row) { return this.filters.every(([k, v]) => r[k] === v); }
    async single() {
      const rows = (store[this.table] || []).filter((r) => this.match(r));
      return rows.length ? { data: rows[0], error: null } : { data: null, error: { message: 'not found' } };
    }
    then(resolve: any) {
      const rows = (store[this.table] || []).filter((r) => this.match(r));
      resolve({ data: rows, error: null });
    }
  }
  return { store, QB };
});

vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: { from: (t: string) => new h.QB(t) } }));
vi.mock('@/lib/tokens', () => ({ verifyUserTripToken: async () => ({ requestId: 'req-1', userId: 'user-1' }) }));
vi.mock('@/lib/event-logger', () => ({ logEvent: async () => {} }));

import { GET } from '@/app/api/trips/view-by-token/route';

function seed() {
  h.store.transport_requests = [{ id: 'req-1', user_id: 'user-1', service_type: 'airport', pickup_fuzzy: 'Everett', dropoff_fuzzy: 'Logan', start_date: '2026-12-01', status: 'quoted', metadata_safe: {}, created_at: '2026-11-01T00:00:00Z' }];
  h.store.quotes = [{
    id: 'q-1', request_id: 'req-1', operator_id: 'op-1', total_price: 120, vehicle_type: 'sedan', note: 'ok', status: 'pending',
    submitted_by: 'OP-AUTH-USER-SECRET-UUID',
    metadata: { internal_note: 'INTERNAL_MARKER_DO_NOT_LEAK', stripe_account: 'acct_INTERNAL_MARKER' },
    operator: { id: 'op-1', company_name: 'Synthetic Transport', company_email: 'op@example.test', company_phone: '+10000000000', rating: 5, total_reviews: 3, cori_verified: true, insurance_verified: true, profile: { full_name: 'Op', avatar_url: null } },
  }];
}

describe('trip view-by-token quote disclosure (regression)', () => {
  it('control: token bearer sees the rider-facing quote price and vehicle', async () => {
    seed();
    const res = await GET(new NextRequest('http://localhost/api/trips/view-by-token?token=tok'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.quotes).toHaveLength(1);
    expect(Number(body.quotes[0].total_price)).toBe(120);
    expect(body.quotes[0].vehicle_type).toBe('sedan');
  });
  it('internal quote columns (submitted_by, metadata) are NOT disclosed to the token bearer', async () => {
    seed();
    const res = await GET(new NextRequest('http://localhost/api/trips/view-by-token?token=tok'));
    expect(res.status).toBe(200);
    const text = JSON.stringify(await res.json());
    expect(text).not.toContain('OP-AUTH-USER-SECRET-UUID');
    expect(text).not.toContain('INTERNAL_MARKER_DO_NOT_LEAK');
    expect(text).not.toContain('acct_INTERNAL_MARKER');
  });
});
