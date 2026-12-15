/**
 * PERMANENT REGRESSION — BUS-MSG-FLOOD-FANOUT-001 (adversarial-loop probe cycle 2026-12-15-1252; scout candidate 2026-12-14, messages-post-no-throttle-sms-flood).
 * Invariant: platform cost and notification fan-out are bounded per
 * sender — a participant cannot convert a single request relationship
 * into unbounded paid SMS or notifications to another participant.
 * POST /api/messages has no per-sender throttle: every accepted send
 * inserts a message row, inserts a notification row, and calls sendSMS.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const h = vi.hoisted(() => ({
  user: { id: 'sender-1' } as { id: string },
  notifications: [] as any[],
  messages: [] as any[],
  sms: [] as any[],
}));

vi.mock('@/lib/supabase/admin', () => ({
  requireUser: async () => h.user,
  supabaseAdmin: {
    from: (table: string) => {
      if (table === 'messages') {
        return {
          insert: (row: any) => ({
            select: () => ({
              single: async () => {
                const data = { id: `msg-${h.messages.length + 1}`, ...row };
                h.messages.push(data);
                return { data, error: null };
              },
            }),
          }),
        };
      }
      if (table === 'notifications') {
        return { insert: async (row: any) => { h.notifications.push(row); return { error: null }; } };
      }
      if (table === 'unified_profiles') {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({
                data: { id: 'x', full_name: 'Sender', phone: '+15550001111' },
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    },
  },
}));

vi.mock('@/lib/policy', () => ({
  validateRequestParticipation: async () => null,
}));

vi.mock('@/lib/sms', () => ({
  sendSMS: async (m: any) => { h.sms.push(m); return { success: true }; },
  smsTemplates: { newMessage: () => ({ body: 'new message' }) },
}));

import { POST } from '@/app/api/messages/route';

function call(sender: string) {
  h.user = { id: sender };
  const req = new NextRequest('http://localhost/api/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      request_id: 'req-1',
      sender_id: sender,
      recipient_id: 'recipient-1',
      content: 'hello',
    }),
  });
  return POST(req);
}

describe('messages POST per-sender fan-out bound (regression)', () => {
  beforeEach(() => {
    h.notifications.length = 0; h.messages.length = 0; h.sms.length = 0;
  });

  it('control: a single legitimate send succeeds with one notification and one SMS', async () => {
    const res = await call('control-user');
    expect(res.status).toBe(200);
    expect(h.messages.length).toBe(1);
    expect(h.notifications.length).toBe(1);
    expect(h.sms.length).toBe(1);
  });

  it('attack: a 30-send burst from one sender is throttled before unbounded fan-out', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 30; i++) {
      const res = await call('flood-user');
      statuses.push(res.status);
    }
    // Bounded: at least one send refused, and fan-out strictly below 30.
    expect(statuses).toContain(429);
    expect(h.notifications.length).toBeLessThan(30);
    expect(h.sms.length).toBeLessThan(30);
  });
});
