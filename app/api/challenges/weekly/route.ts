import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getWeeklyChallenge } from '@/lib/challenges/weeklyChallenge';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Missing Supabase credentials');
    }

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const result = await getWeeklyChallenge(supabase);

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('[Weekly Challenge] Error:', error);
    return NextResponse.json(
      {
        challenge: null,
        debug: {
          api_status: 'ERROR',
          week_start: '',
          week_end: '',
          leagues_selected: [],
          odds_api_request_count: 0,
          matches_found_count: 0,
          challenge_created: false,
          last_error_message: error.message,
          response_time_ms: 0,
          challenge_found: false,
          challenge_id: null,
          challenge_matches_count: 0,
          api_called: false,
          matches_from_api: 0,
          matches_linked_to_challenge: 0,
        },
      },
      { status: 500 }
    );
  }
}
