import { NextRequest, NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@/lib/supabase-server';

export async function POST(request: NextRequest) {
  try {
    const supabase = createRouteHandlerClient();

    const authHeader = request.headers.get('authorization');
    let user = null;
    let authError = null;

    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const { data, error } = await supabase.auth.getUser(token);
      user = data.user;
      authError = error;
    } else {
      const { data, error } = await supabase.auth.getUser();
      user = data.user;
      authError = error;
    }

    if (authError || !user) {
      console.error('[DAILY_REWARD_CLAIM] Auth error:', authError);
      return NextResponse.json(
        {
          error: 'Unauthorized',
          error_code: 'UNAUTHORIZED',
          message: 'Non authentifié'
        },
        { status: 401 }
      );
    }

    console.log('[DAILY_REWARD_CLAIM] User:', user.id, 'claiming reward');

    const { data, error } = await supabase.rpc('claim_daily_reward', {
      claiming_user_id: user.id
    });

    if (error) {
      console.error('Error claiming daily reward:', error);
      return NextResponse.json(
        { error: 'Failed to claim reward', details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('Unexpected error in claim daily reward:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const supabase = createRouteHandlerClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      console.error('[DAILY_REWARD_CLAIM_STATUS] Auth error:', authError);
      return NextResponse.json(
        {
          error: 'Unauthorized',
          error_code: 'UNAUTHORIZED',
          message: 'Non authentifié'
        },
        { status: 401 }
      );
    }

    const parisDate = new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' });
    const yesterday = new Date(parisDate);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = yesterday.toISOString().split('T')[0];

    const { data: claim, error } = await supabase
      .from('daily_leaderboard_rewards_claims')
      .select('*')
      .eq('user_id', user.id)
      .eq('day_key', yesterdayKey)
      .maybeSingle();

    if (error) {
      console.error('Error checking claim status:', error);
      return NextResponse.json(
        { error: 'Failed to check claim status' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      claimed: !!claim,
      claim: claim || null
    });
  } catch (error) {
    console.error('Unexpected error in check claim status:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
