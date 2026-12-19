import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { verifyUserTripToken } from '@/lib/tokens';
import { logEvent } from '@/lib/event-logger';
import { USER_TRIP_VIEW_SELECT, toUserTripView , toRiderQuoteView } from '@/lib/trip-view';

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const { searchParams } = new URL(request.url);
        const token = searchParams.get('token');

        if (process.env.NODE_ENV !== 'production') console.log(`[Trip API] Fetching ID: ${id}, hasToken: ${!!token}`);

        if (!token) {
            await logEvent({
                event_type: 'trip_api.auth_failed',
                status: 'error',
                request_id: id,
                message: 'Missing token in trip detail fetch'
            });
            return NextResponse.json({ error: 'Auth required' }, { status: 401 });
        }

        // Verify token
        const decoded = await verifyUserTripToken(token);
        if (!decoded) {
            await logEvent({
                event_type: 'trip_api.auth_failed',
                status: 'error',
                request_id: id,
                message: 'Invalid or expired token signature'
            });
            return NextResponse.json({ error: 'Invalid or expired token' }, { status: 403 });
        }

        if (decoded.requestId !== id) {
            await logEvent({
                event_type: 'trip_api.auth_failed',
                status: 'error',
                request_id: id,
                message: 'Token resource mismatch',
                metadata: { token_request_id: decoded.requestId }
            });
            return NextResponse.json({ error: 'Invalid or expired token' }, { status: 403 });
        }

        // Fetch trip details using admin client to bypass user RLS.
        // Sanitized field list only (BUS-VIEW-TOKEN-DISCLOSURE-001): the
        // bearer of this forwardable link must never receive the full row —
        // no metadata_private, no exact addresses. user_id is selected for
        // the server-side ownership check below and is never returned.
        const { data: trip, error: tripError } = await supabaseAdmin
            .from('transport_requests')
            .select(USER_TRIP_VIEW_SELECT)
            .eq('id', id)
            .single();

        if (tripError || !trip) {
            return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
        }

        // 2b. SECURITY: Verify ownership even with signed token (defense-in-depth)
        // For anonymous trips, trip.user_id will be null.
        if (trip.user_id && trip.user_id !== decoded.userId) {
            console.error(`[Security Alert] Token for user ${decoded.userId} attempted to access trip owned by ${trip.user_id}`);
            return NextResponse.json({ error: 'Unauthorized access' }, { status: 403 });
        }

        // If the trip has a user_id but the token doesn't have a userId, reject
        if (trip.user_id && !decoded.userId) {
            console.error(`[Security Alert] Anonymous token attempted to access trip owned by ${trip.user_id}`);
            return NextResponse.json({ error: 'Unauthorized access' }, { status: 403 });
        }

        // Fetch quotes — explicit rider-facing columns only
        // (BUS-TRIP-TOKEN-QUOTE-DISCLOSURE-001): select('*') handed the
        // token bearer internal quote columns (submitted_by, metadata).
        const { data: quotes, error: quotesError } = await supabaseAdmin
            .from('quotes')
            .select(`
        id,
        request_id,
        operator_id,
        total_price,
        base_fare,
        distance_charge,
        additional_fees,
        vehicle_type,
        vehicle_year,
        vehicle_capacity,
        vehicle_photo_url,
        wheelchair_accessible,
        note,
        response_time_mins,
        status,
        expires_at,
        created_at,
        operator:operators (
          id,
          company_name,
          company_email,
          company_phone,
          rating,
          total_reviews,
          cori_verified,
          insurance_verified,
          profile:operator_profiles!profile_id (
            full_name,
            avatar_url
          )
        )
      `)
            .eq('request_id', id)
            .order('total_price', { ascending: true });

        if (quotesError) {
            return NextResponse.json({ error: 'Failed to fetch quotes' }, { status: 500 });
        }

        return NextResponse.json({ trip: toUserTripView(trip), quotes: (quotes || []).map(toRiderQuoteView) });
    } catch (error) {
        console.error('Error in tokenized trip fetch:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
