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
  console.log('[TAP_EARN_POST] ========== START ==========');

  try {
    console.log('[TAP_EARN_POST] Checking authentication...');
    const { user, response } = await requireAuth(request);

    if (response) {
      console.log('[TAP_EARN_POST] Authentication failed, returning 401');
      return response;
    }

    console.log('[TAP_EARN_POST] User authenticated:', user?.id);

    const supabaseAdmin = getSupabaseAdmin();
    console.log('[TAP_EARN_POST] Supabase admin client created');

    const body = await request.json();
    const { taps = 1 } = body;
    console.log('[TAP_EARN_POST] Request body:', { taps });

    if (taps < 1 || taps > 10) {
      console.log('[TAP_EARN_POST] Invalid taps value:', taps);
      return createErrorResponse('Invalid number of taps (must be 1-10)', 400);
    }

    const tokensToAdd = taps * TOKENS_PER_TAP;
    console.log('[TAP_EARN_POST] Tokens to add:', tokensToAdd);

    console.log('[TAP_EARN_POST] Calling increment_tap_earn_tokens RPC...');
    const { data, error } = await supabaseAdmin.rpc('increment_tap_earn_tokens', {
      p_user_id: user!.id,
      p_tokens_to_add: tokensToAdd
    });

    if (error) {
      console.error('[TAP_EARN_POST] RPC Error:', {
        message: error.message,
        details: error.details,
        hint: error.hint,
        code: error.code
      });
      return createErrorResponse(`TAP_EARN_FAILED: ${error.message}`, 500);
    }

    console.log('[TAP_EARN_POST] RPC returned data:', JSON.stringify(data));

    if (!data || data.length === 0) {
      console.error('[TAP_EARN_POST] RPC returned empty data');
      return createErrorResponse('Failed to process tap - no data returned', 500);
    }

    const result = data[0];
    console.log('[TAP_EARN_POST] RPC result:', JSON.stringify(result));

    if (!result.success) {
      if (result.is_limit_reached) {
        console.log('[TAP_EARN_POST] Daily limit reached');
        return createErrorResponse('Limite quotidienne atteinte', 429);
      }
      console.log('[TAP_EARN_POST] RPC returned failure:', result.message);
      return createErrorResponse(result.message || 'Failed to add tokens', 400);
    }

    console.log('[TAP_EARN_POST] Fetching updated profile...');
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('tokens')
      .eq('id', user!.id)
      .maybeSingle();

    if (profileError) {
      console.error('[TAP_EARN_POST] Error fetching profile:', profileError);
    }

    const responseData = {
      message: result.message,
      tokens_earned: result.tokens_added,
      new_balance: profile?.tokens || 0,
      tokens_earned_today: result.tokens_earned_today,
      daily_limit: result.daily_limit,
      remaining: result.remaining,
      is_limit_reached: result.is_limit_reached,
    };

    console.log('[TAP_EARN_POST] ========== SUCCESS ==========');
    console.log('[TAP_EARN_POST] Response data:', JSON.stringify(responseData));

    return createSuccessResponse(responseData);

  } catch (error: any) {
    console.error('[TAP_EARN_POST] ========== UNEXPECTED ERROR ==========');
    console.error('[TAP_EARN_POST] Error type:', error.constructor.name);
    console.error('[TAP_EARN_POST] Error message:', error.message);
    console.error('[TAP_EARN_POST] Error stack:', error.stack);
    return createErrorResponse(`Internal server error: ${error.message}`, 500);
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
