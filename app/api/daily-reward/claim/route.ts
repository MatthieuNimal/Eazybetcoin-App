import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/lib/supabase-client';

export async function POST(request: NextRequest) {
  try {
    const supabase = getSupabaseClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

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
    const supabase = getSupabaseClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const yesterday = new Date();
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
