import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase-client';

export async function GET(request: Request) {
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');

    let query = supabase
      .from('challenges')
      .select(`
        *,
        challenge_matches(count),
        challenge_grids(count)
      `)
      .order('start_date', { ascending: true });

    if (status && ['upcoming', 'active', 'finished'].includes(status)) {
      query = query.eq('status', status);
    }

    const { data: challenges, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ challenges });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (!profile || profile.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const body = await request.json();
    const {
      name,
      description,
      sport,
      start_date,
      end_date,
      entry_price,
      prize_pool,
      prize_distribution,
      rules,
      max_participants,
      match_ids
    } = body;

    if (!name || !sport || !start_date || !end_date) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const { data: challenge, error: challengeError } = await supabase
      .from('challenges')
      .insert({
        name,
        description: description || '',
        sport,
        start_date,
        end_date,
        entry_price: entry_price || 0,
        prize_pool: prize_pool || 0,
        prize_distribution: prize_distribution || { top1: 50, top5: 30, top10: 20 },
        rules: rules || '',
        status: 'upcoming',
        max_participants: max_participants || null,
        created_by: user.id
      })
      .select()
      .single();

    if (challengeError) {
      return NextResponse.json({ error: challengeError.message }, { status: 500 });
    }

    if (match_ids && Array.isArray(match_ids) && match_ids.length > 0) {
      const challengeMatches = match_ids.map((matchId: string, index: number) => ({
        challenge_id: challenge.id,
        match_id: matchId,
        order_position: index
      }));

      const { error: matchesError } = await supabase
        .from('challenge_matches')
        .insert(challengeMatches);

      if (matchesError) {
        return NextResponse.json({ error: matchesError.message }, { status: 500 });
      }
    }

    return NextResponse.json({ challenge }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
