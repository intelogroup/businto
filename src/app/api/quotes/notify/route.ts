import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sendEmail, emailTemplates } from '@/lib/email';
import { generateUserTripToken } from '@/lib/tokens';
import { generateTripViewLink } from '@/lib/email-helpers';
import { sendSMS, smsTemplates } from '@/lib/sms';
import { isOpenRequestStatus } from '@/lib/request-status';
import { parsePositiveInteger } from '@/lib/boundary';
import { checkRateLimit } from '@/lib/rate-limit';

// BOUNDARY (BUS-NOTIFY-FLOOD-FANOUT-001): every accepted call mints a
// persistent claim code and fans out to a platform-paid email (and SMS
// when opted in), so calls are bounded per authenticated user — the
// same checkRateLimit discipline the messages route applies to its
// paid fan-out.
const NOTIFY_RATE_LIMIT = 20; // notifications per user per hour (default window)

export async function POST(request: NextRequest) {
  try {
    // ── Auth guard ────────────────────────────────────────────────────────
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // ─────────────────────────────────────────────────────────────────────

    // Throttle before any profile fetch, claim-code mint, or paid send.
    if (!checkRateLimit(`quotes-notify:user:${user.id}`, NOTIFY_RATE_LIMIT)) {
      return NextResponse.json(
        { error: 'Too many notifications. Please wait before sending another notification.' },
        { status: 429 }
      );
    }

    const { tripRequestId, quoteCount, emailType } = await request.json();

    if (!tripRequestId || !quoteCount || !emailType) {
      return NextResponse.json(
        { error: 'Missing required fields: tripRequestId, quoteCount, emailType' },
        { status: 400 }
      );
    }

    // BOUNDARY (BUS-NOTIFY-COUNT-SHAPE-001): quoteCount is a positive
    // integer NUMBER before it is rendered — it was truthiness-guarded
    // only and interpolated verbatim into the notification email
    // subject, so "3" / -3 / 2.5 / true / [3] / {count: 3} all sent
    // mail carrying the hostile value. Refusal is 400 before any
    // profile fetch, link generation, or send.
    const parsedCount = parsePositiveInteger(quoteCount, 'quoteCount');
    if (!parsedCount.ok) {
      return NextResponse.json({ error: parsedCount.error }, { status: 400 });
    }
    const count = parsedCount.value;

    // Fetch user profile for email and SMS opt-in status
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('email, full_name, phone, sms_opt_in')
      .eq('id', user.id)
      .single();

    if (profileError || !profile?.email) {
      return NextResponse.json({ error: 'User profile not found' }, { status: 404 });
    }

    // Fetch the request + most recent quote for context
    const { data: tripRequest, error: requestError } = await supabase
      .from('transport_requests')
      .select(`
         id, status, service_type, pickup_fuzzy, dropoff_fuzzy, start_date,
         quotes (
           id, total_price, vehicle_type,
           operator:operators!quotes_operator_id_fkey (
           id,
           company_name,
           company_email,
           company_phone,
           profile:profiles!profile_id (
             full_name,
             avatar_url
           )
         )
         )
       `)
      .eq('id', tripRequestId)
      .eq('user_id', user.id) // Ownership check — users can only trigger notifications for their own requests
      .single();

    if (requestError || !tripRequest) {
      return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    }

    // LIFECYCLE GUARD (BUS-NOTIFY-CLOSED-REQUEST-001): a quote notification
    // may fire only for an OPEN request (pending/quoted). Shared predicate:
    // src/lib/request-status.ts — applied by every quote-family route.
    if (!isOpenRequestStatus((tripRequest as any).status)) {
      return NextResponse.json({ error: 'Request is no longer active' }, { status: 409 });
    }

    // CLAIM-MINT ORDER (BUS-NOTIFY-CLAIM-MINT-ORDER-001): the claim link
    // is a persistent trip_view credential (createClaimCode, 30 days), so
    // it is generated only AFTER ownership and lifecycle are verified —
    // a refused call (foreign, closed, or missing request) mints nothing.
    const claimLink = await generateTripViewLink(tripRequestId, user.id, profile.email);

    // Use the most recent quote for the email template
    // Note: Supabase returns joined relations as arrays when using shorthand select
    const quotes = Array.isArray(tripRequest.quotes) ? tripRequest.quotes : [];
    type QuoteRow = {
      id: string;
      total_price: number;
      vehicle_type: string;
      operator: Array<{ company_name: string }> | { company_name: string } | null;
    };
    const typedQuotes = quotes as unknown as QuoteRow[];
    const latestQuote = typedQuotes[typedQuotes.length - 1];

    // operator can be an array (Supabase join) or a single object depending on the FK
    const getOperatorName = (op: QuoteRow['operator']): string => {
      if (!op) return 'An operator';
      if (Array.isArray(op)) return op[0]?.company_name ?? 'An operator';
      return op.company_name ?? 'An operator';
    };

    if (latestQuote) {
      await sendEmail({
        to: profile.email,
        ...emailTemplates.quoteReceived({
          userName: profile.full_name || 'there',
          operatorName: getOperatorName(latestQuote.operator),
          price: latestQuote.total_price,
          vehicleType: latestQuote.vehicle_type,
          requestId: tripRequest.id,
          quoteId: latestQuote.id,
          claimLink,
          appBaseUrl: process.env.NEXT_PUBLIC_APP_URL,
        })
      });
    } else {
      // No quote data available — send a generic "quotes are in" email
      await sendEmail({
        to: profile.email,
        subject: `${count} operator${count > 1 ? 's' : ''} quoted your route`,
        html: `<p>Hi ${profile.full_name || 'there'},</p><p>You have ${count} quote(s) for your transport request. <a href="${claimLink}">View them in your dashboard →</a></p>`
      });
    }

    // Send SMS if user has opted in and has a phone number
    let smsSent = false;
    if (profile.sms_opt_in && profile.phone) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://businto.com';
      const smsPayload = smsTemplates.newRequestAlert({
        serviceType: tripRequest.service_type || 'transport',
        location: tripRequest.pickup_fuzzy || 'your area',
        requestId: tripRequest.id,
        claimLink: claimLink,
      });
      const smsResult = await sendSMS({ to: profile.phone, ...smsPayload });
      smsSent = smsResult.success;
      if (!smsResult.success) {
        console.warn('SMS send failed (non-fatal):', smsResult.error);
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Notification sent successfully',
      smsSent,
    });
  } catch (error) {
    console.error('Error sending notification:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
