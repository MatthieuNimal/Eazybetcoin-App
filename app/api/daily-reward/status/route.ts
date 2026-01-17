import { NextRequest, NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@/lib/supabase-server';

export async function GET(request: NextRequest) {
  // Get yesterday's date in Europe/Paris timezone
  // Use en-CA locale for direct YYYY-MM-DD format
  const parisToday = new Date().toLocaleString('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).split(',')[0];

  // Parse and subtract one day using UTC to avoid timezone bugs
  const [year, month, day] = parisToday.split('-').map(Number);
  const todayDate = new Date(Date.UTC(year, month - 1, day));
  todayDate.setUTCDate(todayDate.getUTCDate() - 1);
  const yesterdayKey = todayDate.toISOString().split('T')[0];

  console.log('[DAILY_REWARD_STATUS] Paris today:', parisToday, '→ Yesterday key:', yesterdayKey);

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
      console.error('[DAILY_REWARD_STATUS] Auth error:', authError);
      return NextResponse.json(
        {
          status: 'not_eligible',
          rank: null,
          reward_tokens: 0,
          day_key: yesterdayKey,
          auth: false,
          error_code: 'UNAUTHORIZED',
          message: 'Non authentifié',
          error: authError?.message || 'No user found'
        },
        { status: 401 }
      );
    }

    console.log('[DAILY_REWARD_STATUS] User:', user.id, 'Yesterday:', yesterdayKey);

    const { data: claim, error: claimError } = await supabase
      .from('daily_leaderboard_rewards_claims')
      .select('*')
      .eq('user_id', user.id)
      .eq('day_key', yesterdayKey)
      .maybeSingle();

    if (claimError) {
      console.error('[DAILY_REWARD_STATUS] Error checking claim status:', claimError);
      return NextResponse.json(
        {
          status: 'not_eligible',
          rank: null,
          reward_tokens: 0,
          day_key: yesterdayKey,
          auth: true,
          error_code: 'DB_ERROR',
          message: 'Erreur lors de la vérification',
          error: claimError.message
        },
        { status: 500 }
      );
    }

    if (claim) {
      console.log('[DAILY_REWARD_STATUS] Already claimed:', claim);
      return NextResponse.json({
        status: 'already_claimed',
        rank: claim.rank,
        reward_tokens: claim.reward_tokens,
        claimed_at: claim.claimed_at,
        day_key: claim.day_key,
        auth: true
      });
    }

    // Get all entries for ranking calculation (check if anyone played yesterday)
    const { data: allEntries, error: allEntriesError } = await supabase
      .from('daily_diamond_ledger')
      .select('user_id, amount')
      .eq('day_key', yesterdayKey);

    if (allEntriesError) {
      console.error('[DAILY_REWARD_STATUS] Error fetching all entries:', allEntriesError);
      return NextResponse.json(
        {
          status: 'not_eligible',
          rank: null,
          reward_tokens: 0,
          day_key: yesterdayKey,
          auth: true,
          error_code: 'DB_ERROR',
          message: 'Erreur lors du calcul du classement',
          error: allEntriesError.message
        },
        { status: 500 }
      );
    }

    // Check if there was ANY activity yesterday
    if (!allEntries || allEntries.length === 0) {
      console.log('[DAILY_REWARD_STATUS] No activity at all yesterday');
      return NextResponse.json({
        status: 'not_eligible',
        rank: null,
        reward_tokens: 0,
        day_key: yesterdayKey,
        auth: true,
        message: 'Aucune activité hier – aucune récompense distribuée'
      });
    }

    // Get user's diamonds from yesterday's daily_diamond_ledger
    const { data: leaderboardData, error: leaderboardError } = await supabase
      .from('daily_diamond_ledger')
      .select('amount')
      .eq('day_key', yesterdayKey)
      .eq('user_id', user.id);

    if (leaderboardError) {
      console.error('[DAILY_REWARD_STATUS] Error fetching leaderboard data:', leaderboardError);
      return NextResponse.json(
        {
          status: 'not_eligible',
          rank: null,
          reward_tokens: 0,
          day_key: yesterdayKey,
          auth: true,
          error_code: 'DB_ERROR',
          message: 'Erreur lors de la récupération du classement',
          error: leaderboardError.message
        },
        { status: 500 }
      );
    }

    if (!leaderboardData || leaderboardData.length === 0) {
      console.log('[DAILY_REWARD_STATUS] No activity found for user');
      return NextResponse.json({
        status: 'not_eligible',
        rank: null,
        reward_tokens: 0,
        day_key: yesterdayKey,
        auth: true,
        message: 'Tu n\'as pas participé au classement hier'
      });
    }

    const userDiamonds = leaderboardData.reduce((sum, entry) => sum + (entry.amount || 0), 0);

    // Aggregate total diamonds per user
    const userTotals = allEntries.reduce((acc: any, entry) => {
      if (!acc[entry.user_id]) {
        acc[entry.user_id] = 0;
      }
      acc[entry.user_id] += entry.amount || 0;
      return acc;
    }, {});

    // Sort users by total diamonds and get ranks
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

    console.log('[DAILY_REWARD_STATUS] Rank:', userRank, 'Reward:', rewardTokens, 'Diamonds:', userDiamonds);

    return NextResponse.json({
      status: rewardTokens > 0 ? 'claimable' : 'not_eligible',
      rank: userRank,
      reward_tokens: rewardTokens,
      day_key: yesterdayKey,
      auth: true,
      diamonds_won: userDiamonds,
      message: rewardTokens === 0 ? 'Classement hors des rangs récompensés' : undefined
    });
  } catch (error) {
    console.error('[DAILY_REWARD_STATUS] Unexpected error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    const parisDate = new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' });
    const yesterday = new Date(parisDate);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = yesterday.toISOString().split('T')[0];

    return NextResponse.json(
      {
        status: 'not_eligible',
        rank: null,
        reward_tokens: 0,
        day_key: yesterdayKey,
        auth: false,
        error_code: 'INTERNAL_ERROR',
        message: 'Erreur interne du serveur',
        error: errorMessage
      },
      { status: 500 }
    );
  }
}
