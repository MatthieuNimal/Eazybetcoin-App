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

    await fetchAndAddMatches(supabase, newChallenge.id, weekDates.start, weekDates.end);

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

async function fetchAndAddMatches(supabase: any, challengeId: string, startDate: string, endDate: string) {
  try {
    console.log('[Fetch Matches] Starting for challenge:', challengeId);
    const apiKey = process.env.ODDS_API_KEY;

    const allMatches: any[] = [];

    if (apiKey) {
      console.log('[Fetch Matches] Fetching from Odds API...');
      for (const league of CHALLENGE_LEAGUES) {
        try {
          const url = `https://api.the-odds-api.com/v4/sports/${league}/odds/?regions=eu&markets=h2h&apiKey=${apiKey}`;
          const response = await fetch(url);

          if (!response.ok) continue;

          const data = await response.json();
          if (Array.isArray(data)) {
            const leagueName = LEAGUE_NAMES[league] || league;

            const filteredMatches = data.filter((match: any) => {
              const matchDate = new Date(match.commence_time);
              return matchDate >= new Date(startDate) && matchDate <= new Date(endDate);
            });

            for (const match of filteredMatches) {
              if (!match.bookmakers || match.bookmakers.length === 0) continue;

              const bookmaker = match.bookmakers[0];
              const h2hMarket = bookmaker.markets?.find((m: any) => m.key === 'h2h');
              if (!h2hMarket || !h2hMarket.outcomes) continue;

              const homeOutcome = h2hMarket.outcomes.find((o: any) => o.name === match.home_team);
              const awayOutcome = h2hMarket.outcomes.find((o: any) => o.name === match.away_team);
              const drawOutcome = h2hMarket.outcomes.find((o: any) => o.name === 'Draw');

              if (!homeOutcome || !awayOutcome || !drawOutcome) continue;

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
      console.log('[Fetch Matches] Found from API:', allMatches.length);
    }

    if (allMatches.length === 0) {
      console.log('[Fetch Matches] No API matches, adding dummy matches...');
      const now = new Date();
      const dummyMatches = [
        {
          home_team: 'PSG',
          away_team: 'Marseille',
          odds_home: 1.8,
          odds_away: 3.5,
          odds_draw: 3.2,
          commence_time: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
          league: 'Ligue 1',
          external_api_id: `dummy-${Date.now()}-1`,
        },
        {
          home_team: 'Manchester City',
          away_team: 'Liverpool',
          odds_home: 2.1,
          odds_away: 3.0,
          odds_draw: 3.3,
          commence_time: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString(),
          league: 'Premier League',
          external_api_id: `dummy-${Date.now()}-2`,
        },
        {
          home_team: 'Real Madrid',
          away_team: 'Barcelona',
          odds_home: 2.3,
          odds_away: 2.8,
          odds_draw: 3.1,
          commence_time: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString(),
          league: 'La Liga',
          external_api_id: `dummy-${Date.now()}-3`,
        },
        {
          home_team: 'Bayern Munich',
          away_team: 'Borussia Dortmund',
          odds_home: 1.7,
          odds_away: 4.0,
          odds_draw: 3.5,
          commence_time: new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000).toISOString(),
          league: 'Bundesliga',
          external_api_id: `dummy-${Date.now()}-4`,
        },
        {
          home_team: 'Inter Milan',
          away_team: 'AC Milan',
          odds_home: 2.2,
          odds_away: 3.1,
          odds_draw: 3.0,
          commence_time: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000).toISOString(),
          league: 'Serie A',
          external_api_id: `dummy-${Date.now()}-5`,
        },
      ];
      allMatches.push(...dummyMatches);
    }

    let orderPosition = 0;
    for (const matchData of allMatches) {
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

    console.log(`[Fetch Matches] Added ${orderPosition} matches to challenge ${challengeId}`);
  } catch (error) {
    console.error('[Fetch Matches] Error:', error);
  }
}
