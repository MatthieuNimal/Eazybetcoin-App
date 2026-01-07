import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase-client';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: leaderboard, error } = await supabase
      .rpc('get_challenge_leaderboard', { p_challenge_id: params.id });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ leaderboard: leaderboard || [] });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
