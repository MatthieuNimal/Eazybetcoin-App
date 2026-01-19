import { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAuth, createErrorResponse, createSuccessResponse } from '@/lib/auth-utils';

const TOKENS_PER_TAP = 1;
const DAILY_TOKEN_LIMIT = 21000;

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  );
}

export async function POST(request: NextRequest) {
  try {
    const { user, response } = await requireAuth(request);
    if (response) return response;

    const supabaseAdmin = getSupabaseAdmin();

    const body = await request.json();
    const { taps = 1 } = body;

    if (taps < 1 || taps > 10) {
      return createErrorResponse('Invalid number of taps (must be 1-10)', 400);
    }

    const tokensToAdd = taps * TOKENS_PER_TAP;

    const { data, error } = await supabaseAdmin.rpc('increment_tap_earn_tokens', {
      p_user_id: user!.id,
      p_tokens_to_add: tokensToAdd
    });

    if (error) {
      console.error('[TAP_EARN_POST] Error calling increment_tap_earn_tokens:', error);
      return createErrorResponse('Failed to process tap', 500);
    }

    if (!data || data.length === 0) {
      return createErrorResponse('Failed to process tap', 500);
    }

    const result = data[0];

    if (!result.success) {
      if (result.is_limit_reached) {
        return createErrorResponse('Limite quotidienne atteinte', 429);
      }
      return createErrorResponse(result.message || 'Failed to add tokens', 400);
    }

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('tokens')
      .eq('id', user!.id)
      .maybeSingle();

    return createSuccessResponse({
      message: result.message,
      tokens_earned: result.tokens_added,
      new_balance: profile?.tokens || 0,
      tokens_earned_today: result.tokens_earned_today,
      daily_limit: result.daily_limit,
      remaining: result.remaining,
      is_limit_reached: result.is_limit_reached,
    });

  } catch (error: any) {
    console.error('[TAP_EARN_POST] Unexpected error:', error);
    return createErrorResponse('Internal server error', 500);
  }
}

export async function GET(request: NextRequest) {
  try {
    const { user, response } = await requireAuth(request);
    if (response) return response;

    const supabaseAdmin = getSupabaseAdmin();

    const { data, error } = await supabaseAdmin.rpc('get_tap_earn_status', {
      p_user_id: user!.id
    });

    if (error) {
      console.error('[TAP_EARN_GET] Error fetching status:', error);
      return createErrorResponse('Failed to fetch tap status', 500);
    }

    if (!data || data.length === 0) {
      return createSuccessResponse({
        tokens_earned_today: 0,
        daily_limit: DAILY_TOKEN_LIMIT,
        remaining: DAILY_TOKEN_LIMIT,
        is_limit_reached: false,
        last_tap_at: null,
        next_reset_at: null,
      });
    }

    const status = data[0];

    return createSuccessResponse({
      tokens_earned_today: status.tokens_earned_today,
      daily_limit: status.daily_limit,
      remaining: status.remaining,
      is_limit_reached: status.is_limit_reached,
      last_tap_at: status.last_tap_at,
      next_reset_at: status.next_reset_at,
    });

  } catch (error: any) {
    console.error('[TAP_EARN_GET] Unexpected error:', error);
    return createErrorResponse('Internal server error', 500);
  }
}
