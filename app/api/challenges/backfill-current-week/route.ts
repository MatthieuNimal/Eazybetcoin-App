import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { CHALLENGE_LEAGUES, LEAGUE_NAMES } from '@/lib/challenges/config';

export const dynamic = 'force-dynamic';

interface BackfillDebugInfo {
  success: boolean;
  challenge_found: boolean;
  challenge_id: string | null;
  window_start: string;
  window_end: string;
  api_calls_made: number;
  matches_fetched: number;
  matches_inserted: number;
  error_message: string | null;
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const debugInfo: BackfillDebugInfo = {
    success: false,
    challenge_found: false,
    challenge_id: null,
    window_start: '',
    window_end: '',
    api_calls_made: 0,
    matches_fetched: 0,
    matches_inserted: 0,
    error_message: null,
  };

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const apiKey = process.env.ODDS_API_KEY;

    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Missing Supabase credentials');
    }

    if (!apiKey) {
      throw new Error('Missing ODDS_API_KEY');
    }

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const now = new Date();
    const parisTime = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));

    const sunday = new Date(parisTime);
    sunday.setDate(parisTime.getDate() + (7 - parisTime.getDay()));
    sunday.setHours(23, 59, 59, 999);

    debugInfo.window_start = now.toISOString();
    debugInfo.window_end = sunday.toISOString();

    const { data: activeChallenge, error: challengeError } = await supabase
      .from('challenges')
      .select('*')
      .eq('sport', 'football')
      .eq('status', 'active')
      .lte('start_date', now.toISOString())
      .gte('end_date', now.toISOString())
      .maybeSingle();

    if (challengeError) {
      throw new Error(`Challenge query error: ${challengeError.message}`);
    }

    if (!activeChallenge) {
      throw new Error('No active challenge found for current week');
    }

    debugInfo.challenge_found = true;
    debugInfo.challenge_id = activeChallenge.id;

    const allMatches: any[] = [];

    for (const league of CHALLENGE_LEAGUES) {
      try {
        const url = `https://api.the-odds-api.com/v4/sports/${league}/odds/?regions=eu&markets=h2h&apiKey=${apiKey}`;

        debugInfo.api_calls_made++;
        const response = await fetch(url);

        if (!response.ok) {
          console.error(`[Backfill] API error for ${league}: ${response.status}`);
          continue;
        }

        const data = await response.json();

        if (Array.isArray(data)) {
          const filteredMatches = data.filter((match: any) => {
            const commenceTime = new Date(match.commence_time);
            return commenceTime >= now && commenceTime <= sunday;
          });

          for (const match of filteredMatches) {
            const bookmakers = match.bookmakers || [];
            if (bookmakers.length === 0) continue;

            const h2hMarket = bookmakers[0].markets?.find((m: any) => m.key === 'h2h');
            if (!h2hMarket || !h2hMarket.outcomes) continue;

            const outcomes = h2hMarket.outcomes;
            const homeOutcome = outcomes.find((o: any) => o.name === match.home_team);
            const awayOutcome = outcomes.find((o: any) => o.name === match.away_team);
            const drawOutcome = outcomes.find((o: any) => o.name === 'Draw');

            if (!homeOutcome || !awayOutcome || !drawOutcome) continue;

            allMatches.push({
              external_api_id: match.id,
              team_a: match.home_team,
              team_b: match.away_team,
              odds_a: homeOutcome.price || 1.5,
              odds_draw: drawOutcome.price || 3.0,
              odds_b: awayOutcome.price || 3.5,
              match_date: match.commence_time,
              competition: LEAGUE_NAMES[league] || league,
              status: 'upcoming',
              mode: 'challenge',
              sport_type: 'football',
            });
          }
        }
      } catch (error) {
        console.error(`[Backfill] Error fetching ${league}:`, error);
        continue;
      }
    }

    debugInfo.matches_fetched = allMatches.length;

    if (allMatches.length === 0) {
      throw new Error('No matches found for backfill period');
    }

    let insertedCount = 0;

    for (const match of allMatches) {
      const { data: existingMatch } = await supabase
        .from('matches')
        .select('id')
        .eq('external_api_id', match.external_api_id)
        .maybeSingle();

      let matchId: string;

      if (existingMatch) {
        matchId = existingMatch.id;
      } else {
        const { data: newMatch, error: insertError } = await supabase
          .from('matches')
          .insert(match)
          .select('id')
          .single();

        if (insertError) {
          console.error('[Backfill] Insert match error:', insertError);
          continue;
        }

        matchId = newMatch.id;
        insertedCount++;
      }

      const { data: existingLink } = await supabase
        .from('challenge_matches')
        .select('id')
        .eq('challenge_id', activeChallenge.id)
        .eq('match_id', matchId)
        .maybeSingle();

      if (!existingLink) {
        const { data: maxOrder } = await supabase
          .from('challenge_matches')
          .select('order_position')
          .eq('challenge_id', activeChallenge.id)
          .order('order_position', { ascending: false })
          .limit(1)
          .maybeSingle();

        const nextOrder = (maxOrder?.order_position ?? -1) + 1;

        await supabase
          .from('challenge_matches')
          .insert({
            challenge_id: activeChallenge.id,
            match_id: matchId,
            order_position: nextOrder,
          });
      }
    }

    debugInfo.matches_inserted = insertedCount;
    debugInfo.success = true;

    return NextResponse.json({
      success: true,
      message: `Successfully backfilled ${allMatches.length} matches`,
      debug: debugInfo,
      response_time_ms: Date.now() - startTime,
    });

  } catch (error: any) {
    console.error('[Backfill] Error:', error);
    debugInfo.error_message = error.message;

    return NextResponse.json(
      {
        success: false,
        message: error.message,
        debug: debugInfo,
        response_time_ms: Date.now() - startTime,
      },
      { status: 500 }
    );
  }
}
