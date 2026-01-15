import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/lib/supabase-client';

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

    const parisDate = new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' });
    const yesterday = new Date(parisDate);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = yesterday.toISOString().split('T')[0];

    const { data: claim, error: claimError } = await supabase
      .from('daily_leaderboard_rewards_claims')
      .select('*')
      .eq('user_id', user.id)
      .eq('day_key', yesterdayKey)
      .maybeSingle();

    if (claimError) {
      console.error('Error checking claim status:', claimError);
      return NextResponse.json(
        { error: 'Failed to check claim status' },
        { status: 500 }
      );
    }

    if (claim) {
      return NextResponse.json({
        status: 'already_claimed',
        rank: claim.rank,
        reward_tokens: claim.reward_tokens,
        claimed_at: claim.claimed_at,
        day_key: claim.day_key
      });
    }

    const { data: leaderboardData, error: leaderboardError } = await supabase
      .from('daily_leaderboard_entries')
      .select('diamonds_won')
      .eq('day_key', yesterdayKey)
      .eq('user_id', user.id);

    if (leaderboardError) {
      console.error('Error fetching leaderboard data:', leaderboardError);
      return NextResponse.json(
        { error: 'Failed to fetch leaderboard data' },
        { status: 500 }
      );
    }

    if (!leaderboardData || leaderboardData.length === 0) {
      return NextResponse.json({
        status: 'not_eligible',
        rank: null,
        reward_tokens: 0,
        day_key: yesterdayKey,
        message: 'No activity found in yesterday\'s leaderboard'
      });
    }

    const userDiamonds = leaderboardData.reduce((sum, entry) => sum + (entry.diamonds_won || 0), 0);

    const { data: allEntries, error: allEntriesError } = await supabase
      .from('daily_leaderboard_entries')
      .select('user_id, diamonds_won')
      .eq('day_key', yesterdayKey);

    if (allEntriesError) {
      console.error('Error fetching all entries:', allEntriesError);
      return NextResponse.json(
        { error: 'Failed to fetch all entries' },
        { status: 500 }
      );
    }

    const userTotals = allEntries.reduce((acc: any, entry) => {
      if (!acc[entry.user_id]) {
        acc[entry.user_id] = 0;
      }
      acc[entry.user_id] += entry.diamonds_won || 0;
      return acc;
    }, {});

    const sortedUsers = Object.entries(userTotals)
      .sort(([, a]: any, [, b]: any) => b - a)
      .map(([userId]) => userId);

    const userRank = sortedUsers.indexOf(user.id) + 1;

    let rewardTokens = 0;
    if (userRank === 1) {
      rewardTokens = 2000;
    } else if (userRank >= 2 && userRank <= 3) {
      rewardTokens = 1200;
    } else if (userRank >= 4 && userRank <= 10) {
      rewardTokens = 600;
    } else if (userRank >= 11 && userRank <= 50) {
      rewardTokens = 250;
    } else if (userRank >= 51 && userRank <= 100) {
      rewardTokens = 100;
    }

    return NextResponse.json({
      status: rewardTokens > 0 ? 'claimable' : 'not_eligible',
      rank: userRank,
      reward_tokens: rewardTokens,
      day_key: yesterdayKey,
      diamonds_won: userDiamonds
    });
  } catch (error) {
    console.error('Unexpected error in check reward status:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
