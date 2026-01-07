import { NextRequest, NextResponse } from 'next/server';
import { getWeekDates, CHALLENGE_LEAGUES, LEAGUE_NAMES } from '@/lib/challenge-utils';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    console.log('[Weekly Challenge] Starting...');
    const weekDates = getWeekDates('Europe/Paris');
    console.log('[Weekly Challenge] Week dates:', weekDates);

    const { createClient } = await import('@supabase/supabase-js');
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { data: existingChallenges, error: checkError } = await supabase
      .from('challenges')
      .select('*')
      .eq('sport', 'football')
      .eq('status', 'active')
      .gte('end_date', new Date().toISOString());

    console.log('[Weekly Challenge] Existing challenges:', existingChallenges?.length || 0);

    if (existingChallenges && existingChallenges.length > 0) {
      const existingChallenge = existingChallenges[0];

      const { data: matchesCount } = await supabase
        .from('challenge_matches')
        .select('id', { count: 'exact' })
        .eq('challenge_id', existingChallenge.id);

      const { data: gridsCount } = await supabase
        .from('challenge_grids')
        .select('id', { count: 'exact' })
        .eq('challenge_id', existingChallenge.id);

      console.log('[Weekly Challenge] Returning existing challenge:', existingChallenge.id);
      return NextResponse.json({
        challenge: {
          ...existingChallenge,
          matches_count: matchesCount?.length || 0,
          participants_count: gridsCount?.length || 0,
        },
      });
    }

    console.log('[Weekly Challenge] Creating new challenge...');

    const availableMatches = await fetchMatches(weekDates.start, weekDates.end);

    if (availableMatches.length === 0) {
      console.log('[Weekly Challenge] No matches available from API, cannot create challenge');
      return NextResponse.json({
        challenge: null,
        message: 'Aucun match disponible pour créer un challenge cette semaine'
      });
    }

    console.log('[Weekly Challenge] Found', availableMatches.length, 'matches from API');

    const challengeName = `Challenge Foot - Semaine du ${weekDates.weekLabel}`;

    const { data: newChallenge, error: createError } = await supabase
      .from('challenges')
      .insert({
        name: challengeName,
        description: `Challenge hebdo : pronostique les scores des matchs de la semaine. Mode indépendant du jeu principal.`,
        sport: 'football',
        start_date: weekDates.start,
        end_date: weekDates.end,
        entry_price: 0,
        prize_pool: 100,
        rules: `Score exact : (100 × cote) + 150 points\nRésultat correct : 100 × cote points\nMauvais pronostic : 0 point`,
        status: 'active',
      })
      .select()
      .single();

    if (createError || !newChallenge) {
      console.error('[Weekly Challenge] Error creating challenge:', createError);
      return NextResponse.json({ error: 'Erreur lors de la création du challenge', details: createError }, { status: 500 });
    }

    console.log('[Weekly Challenge] Challenge created:', newChallenge.id);

    await addMatchesToChallenge(supabase, newChallenge.id, availableMatches);

    const { data: matchesCount } = await supabase
      .from('challenge_matches')
      .select('id', { count: 'exact' })
      .eq('challenge_id', newChallenge.id);

    console.log('[Weekly Challenge] Matches added:', matchesCount?.length || 0);

    return NextResponse.json({
      challenge: {
        ...newChallenge,
        matches_count: matchesCount?.length || 0,
        participants_count: 0,
      },
    });
  } catch (error: any) {
    console.error('[Weekly Challenge] Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

async function fetchMatches(startDate: string, endDate: string) {
  const apiKey = process.env.ODDS_API_KEY;
  const allMatches: any[] = [];

  if (!apiKey) {
    console.error('[Fetch Matches] No API key found');
    return allMatches;
  }

  console.log('[Fetch Matches] Fetching from Odds API...');
  console.log('[Fetch Matches] Date range:', startDate, 'to', endDate);

  for (const league of CHALLENGE_LEAGUES) {
    try {
      const url = `https://api.the-odds-api.com/v4/sports/${league}/odds/?regions=eu&markets=h2h&apiKey=${apiKey}`;
      console.log(`[Fetch Matches] Fetching ${league}...`);

      const response = await fetch(url);

      if (!response.ok) {
        console.error(`[Fetch Matches] ${league} API error:`, response.status);
        continue;
      }

      const data = await response.json();
      console.log(`[Fetch Matches] ${league} returned ${data?.length || 0} total matches`);

      if (Array.isArray(data)) {
        const leagueName = LEAGUE_NAMES[league] || league;

        const filteredMatches = data.filter((match: any) => {
          const matchDate = new Date(match.commence_time);
          const start = new Date(startDate);
          const end = new Date(endDate);
          return matchDate >= start && matchDate <= end;
        });

        console.log(`[Fetch Matches] ${league} has ${filteredMatches.length} matches in date range`);

        for (const match of filteredMatches) {
          if (!match.bookmakers || match.bookmakers.length === 0) {
            console.log(`[Fetch Matches] ${match.home_team} vs ${match.away_team} - no bookmakers`);
            continue;
          }

          const bookmaker = match.bookmakers[0];
          const h2hMarket = bookmaker.markets?.find((m: any) => m.key === 'h2h');
          if (!h2hMarket || !h2hMarket.outcomes) {
            console.log(`[Fetch Matches] ${match.home_team} vs ${match.away_team} - no h2h market`);
            continue;
          }

          const homeOutcome = h2hMarket.outcomes.find((o: any) => o.name === match.home_team);
          const awayOutcome = h2hMarket.outcomes.find((o: any) => o.name === match.away_team);
          const drawOutcome = h2hMarket.outcomes.find((o: any) => o.name === 'Draw');

          if (!homeOutcome || !awayOutcome || !drawOutcome) {
            console.log(`[Fetch Matches] ${match.home_team} vs ${match.away_team} - missing outcomes`);
            continue;
          }

          console.log(`[Fetch Matches] ✓ ${match.home_team} vs ${match.away_team} - ${match.commence_time}`);

          allMatches.push({
            home_team: match.home_team,
            away_team: match.away_team,
            odds_home: homeOutcome.price,
            odds_away: awayOutcome.price,
            odds_draw: drawOutcome.price,
            commence_time: match.commence_time,
            league: leagueName,
            external_api_id: match.id,
          });
        }
      }
    } catch (leagueError) {
      console.error(`[Fetch Matches] Error fetching ${league}:`, leagueError);
      continue;
    }
  }

  console.log('[Fetch Matches] Total matches found:', allMatches.length);
  return allMatches;
}

async function addMatchesToChallenge(supabase: any, challengeId: string, matches: any[]) {
  let orderPosition = 0;

  for (const matchData of matches) {
    const { data: existingMatch } = await supabase
      .from('matches')
      .select('id')
      .eq('external_api_id', matchData.external_api_id)
      .maybeSingle();

    let matchId = existingMatch?.id;

    if (!matchId) {
      const { data: newMatch } = await supabase
        .from('matches')
        .insert({
          team_a: matchData.home_team,
          team_b: matchData.away_team,
          odds_a: matchData.odds_home,
          odds_b: matchData.odds_away,
          odds_draw: matchData.odds_draw,
          match_date: matchData.commence_time,
          competition: matchData.league,
          status: 'upcoming',
          match_mode: 'real',
          sport_type: 'soccer',
          external_api_id: matchData.external_api_id,
        })
        .select('id')
        .single();

      matchId = newMatch?.id;
    }

    if (matchId) {
      await supabase
        .from('challenge_matches')
        .insert({
          challenge_id: challengeId,
          match_id: matchId,
          order_position: orderPosition++,
        });
    }
  }

  console.log(`[Add Matches] Added ${orderPosition} matches to challenge ${challengeId}`);
}
