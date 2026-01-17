import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase-client';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const day = searchParams.get('day');
    const limit = parseInt(searchParams.get('limit') || '100');

    let dayKey: string;
    if (day) {
      dayKey = day;
    } else {
      // Get today's date in Europe/Paris timezone using en-CA for YYYY-MM-DD format
      dayKey = new Date().toLocaleString('en-CA', {
        timeZone: 'Europe/Paris',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).split(',')[0];
    }

    const { data: leaderboard, error: leaderboardError } = await supabase.rpc(
      'get_daily_leaderboard',
      {
        p_day_key: dayKey,
        p_limit: limit,
      }
    );

    if (leaderboardError) {
      console.error('[DAILY_LEADERBOARD] Error fetching leaderboard:', leaderboardError);
      return NextResponse.json(
        { error: 'Failed to fetch daily leaderboard', details: leaderboardError.message },
        { status: 500 }
      );
    }

    const { data: resetData, error: resetError } = await supabase.rpc(
      'get_seconds_until_daily_reset'
    );

    const secondsUntilReset = resetError ? 0 : resetData;

    const parisNow = new Date().toLocaleString('en-US', {
      timeZone: 'Europe/Paris',
    });

    return NextResponse.json({
      success: true,
      day_key: dayKey,
      server_now: parisNow,
      seconds_until_reset: secondsUntilReset,
      leaderboard: leaderboard || [],
    });
  } catch (error) {
    console.error('[DAILY_LEADERBOARD] Fatal error:', error);
    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
