import { getWeekDates, CHALLENGE_LEAGUES, LEAGUE_NAMES } from './config';

export interface WeeklyChallengeDebugInfo {
  api_status: 'OK' | 'ERROR' | 'NO_MATCHES';
  week_start: string;
  week_end: string;
  leagues_selected: string[];
  odds_api_request_count: number;
  matches_found_count: number;
  challenge_created: boolean;
  last_error_message: string | null;
  response_time_ms: number;
  challenge_found: boolean;
  challenge_id: string | null;
  challenge_matches_count: number;
  api_called: boolean;
  matches_from_api: number;
  matches_linked_to_challenge: number;
}

export interface WeeklyChallengeResponse {
  challenge: any | null;
  message?: string;
  debug: WeeklyChallengeDebugInfo;
}

export async function getWeeklyChallenge(supabase: any): Promise<WeeklyChallengeResponse> {
  const startTime = Date.now();
  const debugInfo: WeeklyChallengeDebugInfo = {
    api_status: 'ERROR',
    week_start: '',
    week_end: '',
    leagues_selected: CHALLENGE_LEAGUES,
    odds_api_request_count: 0,
    matches_found_count: 0,
    challenge_created: false,
    last_error_message: null,
    response_time_ms: 0,
    challenge_found: false,
    challenge_id: null,
    challenge_matches_count: 0,
    api_called: false,
    matches_from_api: 0,
    matches_linked_to_challenge: 0,
  };

  try {
    const weekDates = getWeekDates('Europe/Paris');
    debugInfo.week_start = weekDates.start;
    debugInfo.week_end = weekDates.end;

    console.log(`[Weekly Challenge] Looking for challenge between ${weekDates.start} and ${weekDates.end}`);

    const { data: existingChallenges, error: checkError } = await supabase
      .from('challenges')
      .select('*, challenge_matches(count)')
      .eq('sport', 'football')
      .lte('start_date', weekDates.end)
      .gte('end_date', weekDates.start)
      .eq('status', 'active')
      .order('created_at', { ascending: false });

    if (checkError) {
      console.error('[Weekly Challenge] Database error checking for challenges:', checkError);
      debugInfo.last_error_message = `Database error: ${checkError.message}`;
      debugInfo.response_time_ms = Date.now() - startTime;
      return { challenge: null, debug: debugInfo };
    }

    console.log(`[Weekly Challenge] Found ${existingChallenges?.length || 0} existing challenges`);

    if (existingChallenges && existingChallenges.length > 0) {
      const existingChallenge = existingChallenges[0];
      const matchesCount = existingChallenge.challenge_matches?.[0]?.count || 0;

      debugInfo.challenge_found = true;
      debugInfo.challenge_id = existingChallenge.id;
      debugInfo.challenge_matches_count = matchesCount;

      console.log(`[Weekly Challenge] Found existing challenge ${existingChallenge.id} with ${matchesCount} matches`);

      if (matchesCount > 0) {
        // CRITICAL: Count real participants from challenge_entries (source of truth)
        const { count: participantsCount } = await supabase
          .from('challenge_entries')
          .select('*', { count: 'exact', head: true })
          .eq('challenge_id', existingChallenge.id);

        debugInfo.api_status = 'OK';
        debugInfo.matches_found_count = matchesCount;
        debugInfo.challenge_created = true;
        debugInfo.response_time_ms = Date.now() - startTime;

        return {
          challenge: {
            ...existingChallenge,
            matches_count: matchesCount,
            participants_count: participantsCount || 0,
          },
          debug: debugInfo,
          message: 'Challenge existant avec matchs figés',
        };
      } else {
        console.error(`[Weekly Challenge] Challenge ${existingChallenge.id} exists but has no matches. Attempting to load from DB...`);

        const { data: directMatches, error: directError } = await supabase
          .from('challenge_matches')
          .select('id', { count: 'exact' })
          .eq('challenge_id', existingChallenge.id);

        if (!directError && directMatches && directMatches.length > 0) {
          console.log(`[Weekly Challenge] Found ${directMatches.length} matches via direct query`);

          // CRITICAL: Count real participants from challenge_entries (source of truth)
          const { count: participantsCount } = await supabase
            .from('challenge_entries')
            .select('*', { count: 'exact', head: true })
            .eq('challenge_id', existingChallenge.id);

          debugInfo.api_status = 'OK';
          debugInfo.matches_found_count = directMatches.length;
          debugInfo.challenge_matches_count = directMatches.length;
          debugInfo.challenge_created = true;
          debugInfo.response_time_ms = Date.now() - startTime;

          return {
            challenge: {
              ...existingChallenge,
              matches_count: directMatches.length,
              participants_count: participantsCount || 0,
            },
            debug: debugInfo,
            message: 'Challenge existant avec matchs récupérés',
          };
        }

        debugInfo.last_error_message = 'Challenge exists but has no matches linked. This should never happen.';
        debugInfo.response_time_ms = Date.now() - startTime;
        return { challenge: null, debug: debugInfo };
      }
    }

    const apiKey = process.env.ODDS_API_KEY;
    if (!apiKey) {
      debugInfo.last_error_message = 'ODDS_API_KEY not found in environment';
      debugInfo.response_time_ms = Date.now() - startTime;
      return { challenge: null, debug: debugInfo };
    }

    debugInfo.api_called = true;
    const availableMatches = await fetchMatchesFromAPI(apiKey, weekDates.start, weekDates.end, debugInfo);
    debugInfo.matches_from_api = availableMatches.length;

    if (availableMatches.length === 0) {
      debugInfo.api_status = 'NO_MATCHES';
      debugInfo.response_time_ms = Date.now() - startTime;
      return {
        challenge: null,
        message: 'Aucun match disponible pour créer un challenge cette semaine',
        debug: debugInfo,
      };
    }

    debugInfo.matches_found_count = availableMatches.length;

    const challengeName = `Challenge Foot - Du ${weekDates.weekLabel}`;

    // Double check: no challenge should exist at this point
    const { data: doubleCheck } = await supabase
      .from('challenges')
      .select('id')
      .eq('sport', 'football')
      .lte('start_date', weekDates.end)
      .gte('end_date', weekDates.start)
      .eq('status', 'active')
      .limit(1);

    if (doubleCheck && doubleCheck.length > 0) {
      debugInfo.last_error_message = 'Race condition: Challenge was created by another process';
      debugInfo.response_time_ms = Date.now() - startTime;
      return { challenge: null, debug: debugInfo };
    }

    // First, ensure all matches exist in the database and collect their IDs
    const matchIds = await ensureMatchesExist(supabase, availableMatches);

    if (matchIds.length === 0) {
      debugInfo.last_error_message = 'Failed to create or find matches in database';
      debugInfo.response_time_ms = Date.now() - startTime;
      return { challenge: null, debug: debugInfo };
    }

    // Use the SECURITY DEFINER RPC function to create challenge with matches
    const { data: newChallenge, error: createError } = await supabase.rpc(
      'create_challenge_with_matches',
      {
        p_name: challengeName,
        p_description: 'Pronostique les scores des matchs des 2 prochaines semaines. Mode indépendant du jeu principal.',
        p_sport: 'football',
        p_start_date: weekDates.start,
        p_end_date: weekDates.end,
        p_entry_price: 0,
        p_prize_pool: 5000,
        p_prize_distribution: { top1: 50, top5: 30, top10: 20 },
        p_rules: 'Score exact : (100 × cote) + 150 points\nRésultat correct : 100 × cote points\nMauvais pronostic : 0 point',
        p_status: 'active',
        p_max_participants: null,
        p_match_ids: matchIds,
      }
    );

    if (createError || !newChallenge) {
      debugInfo.last_error_message = `Error creating challenge: ${createError?.message || 'Unknown error'}`;
      debugInfo.response_time_ms = Date.now() - startTime;
      return { challenge: null, debug: debugInfo };
    }

    debugInfo.challenge_created = true;
    debugInfo.challenge_found = true;
    debugInfo.challenge_id = newChallenge.id;
    debugInfo.matches_linked_to_challenge = newChallenge.matches?.length || 0;
    debugInfo.challenge_matches_count = newChallenge.matches?.length || 0;
    debugInfo.api_status = 'OK';
    debugInfo.response_time_ms = Date.now() - startTime;

    return {
      challenge: {
        ...newChallenge,
        matches_count: newChallenge.matches?.length || 0,
        participants_count: 0,
      },
      debug: debugInfo,
    };
  } catch (error: any) {
    console.error('[Weekly Challenge] Fatal error:', error);
    debugInfo.last_error_message = `Fatal error: ${error.message || 'Unknown error'}`;
    debugInfo.response_time_ms = Date.now() - startTime;
    return { challenge: null, debug: debugInfo };
  }
}

async function fetchMatchesFromAPI(
  apiKey: string,
  startDate: string,
  endDate: string,
  debugInfo: WeeklyChallengeDebugInfo
): Promise<any[]> {
  const allMatches: any[] = [];

  for (const league of CHALLENGE_LEAGUES) {
    try {
      debugInfo.odds_api_request_count++;

      const url = `https://api.the-odds-api.com/v4/sports/${league}/odds/?regions=eu&markets=h2h&apiKey=${apiKey}`;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'Accept': 'application/json',
        },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        console.warn(`[Challenge API] Failed to fetch ${league}: ${response.status}`);
        continue;
      }

      const data = await response.json();

      if (Array.isArray(data)) {
        const leagueName = LEAGUE_NAMES[league] || league;

        const now = new Date();
        const filteredMatches = data.filter((match: any) => {
          const matchDate = new Date(match.commence_time);
          const start = new Date(startDate);
          const end = new Date(endDate);
          return matchDate >= start && matchDate <= end && matchDate > now;
        });

        for (const match of filteredMatches) {
          if (!match.bookmakers || match.bookmakers.length === 0) {
            continue;
          }

          const bookmaker = match.bookmakers[0];
          const h2hMarket = bookmaker.markets?.find((m: any) => m.key === 'h2h');
          if (!h2hMarket || !h2hMarket.outcomes) {
            continue;
          }

          const homeOutcome = h2hMarket.outcomes.find((o: any) => o.name === match.home_team);
          const awayOutcome = h2hMarket.outcomes.find((o: any) => o.name === match.away_team);
          const drawOutcome = h2hMarket.outcomes.find((o: any) => o.name === 'Draw');

          if (!homeOutcome || !awayOutcome || !drawOutcome) {
            continue;
          }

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
    } catch (leagueError: any) {
      console.warn(`[Challenge API] Error fetching league ${league}:`, leagueError.message);
      if (leagueError.name === 'AbortError') {
        console.warn(`[Challenge API] Request to ${league} timed out`);
      }
      continue;
    }
  }

  console.log(`[Challenge API] Total matches fetched from API: ${allMatches.length}`);
  return allMatches;
}

async function ensureMatchesExist(supabase: any, matches: any[]): Promise<string[]> {
  const matchIds: string[] = [];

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
      matchIds.push(matchId);
    }
  }

  return matchIds;
}
