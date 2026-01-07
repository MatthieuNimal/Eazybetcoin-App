import { NextRequest, NextResponse } from 'next/server';
import { getWeeklyChallenge } from '@/lib/challenges/weeklyChallenge';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { createClient } = await import('@supabase/supabase-js');
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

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
        },
      },
      { status: 500 }
    );
  }
}
