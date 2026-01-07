import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase-client';
import { getWeekDates, CHALLENGE_LEAGUES, LEAGUE_NAMES } from '@/lib/challenge-utils';

export async function GET(request: NextRequest) {
  try {
    const weekDates = getWeekDates('Europe/Paris');

    const { data: existingChallenge, error: checkError } = await supabase
      .from('challenges')
      .select('*')
      .gte('end_date', weekDates.start)
      .lte('start_date', weekDates.end)
      .eq('sport', 'football')
      .maybeSingle();

    if (existingChallenge) {
      const { data: matchesCount } = await supabase
        .from('challenge_matches')
        .select('id', { count: 'exact' })
        .eq('challenge_id', existingChallenge.id);

      const { data: gridsCount } = await supabase
        .from('challenge_grids')
        .select('id', { count: 'exact' })
        .eq('challenge_id', existingChallenge.id);

      return NextResponse.json({
        challenge: {
          ...existingChallenge,
          matches_count: matchesCount?.length || 0,
          participants_count: gridsCount?.length || 0,
        },
      });
    }

    const challengeName = `Challenge Foot - Semaine du ${weekDates.weekLabel}`;

    const { data: newChallenge, error: createError } = await supabase
      .from('challenges')
      .insert({
        name: challengeName,
        description: `Challenge de pronostics sur les 5 grands championnats européens et la Champions League`,
        sport: 'football',
        start_date: weekDates.start,
        end_date: weekDates.end,
        entry_price: 0,
        prize_pool: 0,
        rules: `Score exact : (100 × cote) + 150 points\nRésultat correct : 100 × cote points\nMauvais pronostic : 0 point`,
        status: 'active',
      })
      .select()
      .single();

    if (createError || !newChallenge) {
      console.error('Error creating challenge:', createError);
      return NextResponse.json({ error: 'Erreur lors de la création du challenge' }, { status: 500 });
    }

    await fetchAndAddMatches(newChallenge.id, weekDates.start, weekDates.end);

    const { data: matchesCount } = await supabase
      .from('challenge_matches')
      .select('id', { count: 'exact' })
      .eq('challenge_id', newChallenge.id);

    return NextResponse.json({
      challenge: {
        ...newChallenge,
        matches_count: matchesCount?.length || 0,
        participants_count: 0,
      },
    });
  } catch (error: any) {
    console.error('Error in weekly challenge route:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

async function fetchAndAddMatches(challengeId: string, startDate: string, endDate: string) {
  try {
    const apiKey = process.env.ODDS_API_KEY;
    if (!apiKey) {
      console.warn('No ODDS_API_KEY, skipping match fetch');
      return;
    }

    const allMatches: any[] = [];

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
              external_id: match.id,
            });
          }
        }
      } catch (leagueError) {
        console.error(`Error fetching ${league}:`, leagueError);
        continue;
      }
    }

    if (allMatches.length === 0) {
      console.warn('No matches found from API for this week');
      return;
    }

    let orderPosition = 0;
    for (const matchData of allMatches) {
      const { data: existingMatch } = await supabase
        .from('matches')
        .select('id')
        .eq('external_id', matchData.external_id)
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
            external_id: matchData.external_id,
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

    console.log(`Added ${orderPosition} matches to challenge ${challengeId}`);
  } catch (error) {
    console.error('Error fetching and adding matches:', error);
  }
}
