import { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createErrorResponse, createSuccessResponse } from '@/lib/auth-utils';

const TOKENS_PER_TAP = 1;
const DAILY_TOKEN_LIMIT = 21000;

function decodeJWT(token: string): { sub?: string } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = parts[1];
    const decoded = Buffer.from(payload, 'base64').toString('utf-8');
    return JSON.parse(decoded);
  } catch (error) {
    console.error('[TAP_EARN] JWT decode error:', error);
    return null;
  }
}

export async function POST(request: NextRequest) {
  console.log('[TAP_EARN_POST] ========== START ==========');

  try {
    const authHeader = request.headers.get('authorization');
    console.log('[TAP_EARN_POST] Auth header present:', !!authHeader);

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.error('[TAP_EARN_POST] Missing or invalid auth header');
      return createErrorResponse('UNAUTHORIZED', 401);
    }

    const token = authHeader.replace('Bearer ', '');
    const decoded = decodeJWT(token);
    const userId = decoded?.sub;

    console.log('[TAP_EARN_POST] User ID from token:', userId);

    if (!userId) {
      console.error('[TAP_EARN_POST] No user ID in token');
      return createErrorResponse('UNAUTHORIZED', 401);
    }

    const body = await request.json();
    const { taps = 1 } = body;

    console.log('[TAP_EARN_POST] Request payload:', { taps, userId });

    if (taps < 1 || !Number.isInteger(taps)) {
      console.error('[TAP_EARN_POST] Invalid taps:', taps);
      return createErrorResponse('Invalid number of taps (must be >= 1)', 400);
    }

    const tokensToAdd = taps * TOKENS_PER_TAP;
    console.log('[TAP_EARN_POST] Tokens to add:', tokensToAdd);

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: {
          headers: {
            Authorization: authHeader
          }
        }
      }
    );

    console.log('[TAP_EARN_POST] Calling increment_tap_earn_tokens RPC...');
    const { data, error } = await supabase.rpc('increment_tap_earn_tokens', {
      p_user_id: userId,
      p_tokens_to_add: tokensToAdd
    });

    console.log('[TAP_EARN_POST] RPC result:', { data, error });

    if (error) {
      console.error('[TAP_EARN_POST] RPC error:', error);
      return Response.json(
        {
          success: false,
          error: 'TAP_EARN_FAILED',
          details: error.message
        },
        { status: 500 }
      );
    }

    if (!data || data.length === 0) {
      console.error('[TAP_EARN_POST] No data returned from RPC');
      return Response.json(
        {
          success: false,
          error: 'TAP_EARN_FAILED',
          details: 'No data returned'
        },
        { status: 500 }
      );
    }

    const result = data[0];
    console.log('[TAP_EARN_POST] RPC result details:', result);

    if (!result.success) {
      if (result.is_limit_reached) {
        console.log('[TAP_EARN_POST] Daily limit reached');
        return Response.json(
          {
            success: false,
            error: 'LIMIT_REACHED',
            data: {
              tokens_earned_today: result.tokens_earned_today,
              daily_limit: result.daily_limit,
              remaining: result.remaining,
              is_limit_reached: true
            }
          },
          { status: 429 }
        );
      }
      console.error('[TAP_EARN_POST] Operation failed:', result.message);
      return createErrorResponse(result.message || 'Failed to add tokens', 400);
    }

    console.log('[TAP_EARN_POST] Fetching updated profile...');
    const { data: profile } = await supabase
      .from('profiles')
      .select('tokens')
      .eq('id', userId)
      .maybeSingle();

    console.log('[TAP_EARN_POST] Updated profile tokens:', profile?.tokens);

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
    console.log('[TAP_EARN_POST] Response data:', responseData);

    return createSuccessResponse(responseData);

  } catch (error: any) {
    console.error('[TAP_EARN_POST] ========== UNEXPECTED ERROR ==========');
    console.error('[TAP_EARN_POST] Error:', error);
    console.error('[TAP_EARN_POST] Stack:', error.stack);
    return Response.json(
      {
        success: false,
        error: 'TAP_EARN_FAILED',
        details: error.message || 'Internal server error'
      },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  console.log('[TAP_EARN_GET] ========== START ==========');

  try {
    const authHeader = request.headers.get('authorization');
    console.log('[TAP_EARN_GET] Auth header present:', !!authHeader);

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.error('[TAP_EARN_GET] Missing or invalid auth header');
      return createErrorResponse('UNAUTHORIZED', 401);
    }

    const token = authHeader.replace('Bearer ', '');
    const decoded = decodeJWT(token);
    const userId = decoded?.sub;

    console.log('[TAP_EARN_GET] User ID from token:', userId);

    if (!userId) {
      console.error('[TAP_EARN_GET] No user ID in token');
      return createErrorResponse('UNAUTHORIZED', 401);
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: {
          headers: {
            Authorization: authHeader
          }
        }
      }
    );

    console.log('[TAP_EARN_GET] Calling get_tap_earn_status RPC...');
    const { data, error } = await supabase.rpc('get_tap_earn_status', {
      p_user_id: userId
    });

    console.log('[TAP_EARN_GET] RPC result:', { data, error });

    if (error) {
      console.error('[TAP_EARN_GET] RPC error:', error);
      return Response.json(
        {
          success: false,
          error: 'TAP_EARN_STATUS_FAILED',
          details: error.message
        },
        { status: 500 }
      );
    }

    if (!data || data.length === 0) {
      console.log('[TAP_EARN_GET] No data, returning default status');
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
    console.log('[TAP_EARN_GET] ========== SUCCESS ==========');
    console.log('[TAP_EARN_GET] Status data:', status);

    return createSuccessResponse({
      tokens_earned_today: status.tokens_earned_today,
      daily_limit: status.daily_limit,
      remaining: status.remaining,
      is_limit_reached: status.is_limit_reached,
      last_tap_at: status.last_tap_at,
      next_reset_at: status.next_reset_at,
    });

  } catch (error: any) {
    console.error('[TAP_EARN_GET] ========== UNEXPECTED ERROR ==========');
    console.error('[TAP_EARN_GET] Error:', error);
    console.error('[TAP_EARN_GET] Stack:', error.stack);
    return Response.json(
      {
        success: false,
        error: 'TAP_EARN_STATUS_FAILED',
        details: error.message || 'Internal server error'
      },
      { status: 500 }
    );
  }
}
