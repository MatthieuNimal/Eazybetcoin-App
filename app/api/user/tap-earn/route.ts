import { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAuth, createErrorResponse, createSuccessResponse } from '@/lib/auth-utils';

const TOKENS_PER_TAP = 1;
const MAX_TOKENS_PER_DAY = 21000;

function getTodayStartParis(): Date {
  const now = new Date();
  const parisTime = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
  parisTime.setHours(0, 0, 0, 0);
  return parisTime;
}

function getAuthenticatedSupabase(accessToken: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  return createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const { user, response } = await requireAuth(request);
    if (response) return response;

    const authHeader = request.headers.get('authorization');
    const accessToken = authHeader?.replace('Bearer ', '');
    if (!accessToken) {
      return createErrorResponse('Missing access token', 401);
    }

    const supabase = getAuthenticatedSupabase(accessToken);

    const body = await request.json();
    const { taps = 1 } = body;

    if (taps < 1 || taps > 10) {
      return createErrorResponse('Invalid number of taps (must be 1-10)', 400);
    }

    const todayStartParis = getTodayStartParis();

    const { data: todayTaps, error: tapsError } = await supabase
      .from('tap_earnings')
      .select('tokens_earned')
      .eq('user_id', user!.id)
      .gte('created_at', todayStartParis.toISOString());

    if (tapsError) {
      console.error('Tap earnings fetch error:', tapsError);
      return createErrorResponse('Failed to check tap limit', 500);
    }

    const totalTokensEarnedToday = todayTaps?.reduce((sum, tap) => sum + tap.tokens_earned, 0) || 0;

    if (totalTokensEarnedToday >= MAX_TOKENS_PER_DAY) {
      return createErrorResponse(
        `Limite quotidienne atteinte. Tu as gagné le maximum de ${MAX_TOKENS_PER_DAY.toLocaleString()} jetons aujourd'hui via Tap-to-Earn. Reviens demain ou continue à gagner des jetons grâce aux paris.`,
        429
      );
    }

    const remainingTokens = MAX_TOKENS_PER_DAY - totalTokensEarnedToday;
    const requestedTokens = taps * TOKENS_PER_TAP;
    const tokensEarned = Math.min(requestedTokens, remainingTokens);
    const actualTaps = tokensEarned / TOKENS_PER_TAP;

    // Get current profile
    console.log('[TAP-EARN] Fetching profile for user:', user!.id);
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('tokens')
      .eq('id', user!.id)
      .maybeSingle();

    console.log('[TAP-EARN] Profile fetch result:', { profile, profileError });

    if (profileError || !profile) {
      console.error('[TAP-EARN] Profile error:', profileError);
      return createErrorResponse('Profile not found', 404);
    }

    // Update tokens and record earning
    const newBalance = profile.tokens + tokensEarned;
    console.log('[TAP-EARN] Updating tokens:', {
      currentTokens: profile.tokens,
      tokensEarned,
      newBalance,
      userId: user!.id
    });

    const { data: updateData, error: updateError } = await supabase
      .from('profiles')
      .update({ tokens: newBalance })
      .eq('id', user!.id)
      .select();

    console.log('[TAP-EARN] Update result:', { updateData, updateError });

    if (updateError) {
      console.error('[TAP-EARN] Token update error FULL:', JSON.stringify(updateError, null, 2));
      return createErrorResponse('Failed to update tokens', 500);
    }

    // Record tap earning
    const { error: recordError } = await supabase
      .from('tap_earnings')
      .insert({
        user_id: user!.id,
        tokens_earned: tokensEarned,
      });

    if (recordError) {
      console.error('Tap record error:', recordError);
      // Don't fail if recording fails, tokens already updated
    }

    return createSuccessResponse({
      message: 'Tokens earned!',
      tokens_earned: tokensEarned,
      new_balance: profile.tokens + tokensEarned,
      taps_used: actualTaps,
      tokens_earned_today: totalTokensEarnedToday + tokensEarned,
      tokens_remaining_today: MAX_TOKENS_PER_DAY - (totalTokensEarnedToday + tokensEarned),
      max_tokens_per_day: MAX_TOKENS_PER_DAY,
    });

  } catch (error: any) {
    console.error('Tap-to-earn error:', error);
    return createErrorResponse('Internal server error', 500);
  }
}

export async function GET(request: NextRequest) {
  try {
    const { user, response } = await requireAuth(request);
    if (response) return response;

    const authHeader = request.headers.get('authorization');
    const accessToken = authHeader?.replace('Bearer ', '');
    if (!accessToken) {
      return createErrorResponse('Missing access token', 401);
    }

    const supabase = getAuthenticatedSupabase(accessToken);
    const todayStartParis = getTodayStartParis();

    const { data: todayTaps, error } = await supabase
      .from('tap_earnings')
      .select('tokens_earned')
      .eq('user_id', user!.id)
      .gte('created_at', todayStartParis.toISOString());

    if (error) {
      console.error('Tap earnings fetch error:', error);
      return createErrorResponse('Failed to fetch tap stats', 500);
    }

    const totalTokensEarnedToday = todayTaps?.reduce((sum, tap) => sum + tap.tokens_earned, 0) || 0;

    return createSuccessResponse({
      tokens_earned_today: totalTokensEarnedToday,
      tokens_remaining_today: MAX_TOKENS_PER_DAY - totalTokensEarnedToday,
      max_tokens_per_day: MAX_TOKENS_PER_DAY,
      tokens_per_tap: TOKENS_PER_TAP,
      is_limit_reached: totalTokensEarnedToday >= MAX_TOKENS_PER_DAY,
    });

  } catch (error: any) {
    console.error('Tap stats error:', error);
    return createErrorResponse('Internal server error', 500);
  }
}
