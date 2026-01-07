import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase-client';

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: grid } = await supabase
      .from('challenge_grids')
      .select(`
        id,
        is_validated,
        challenge_id
      `)
      .eq('challenge_id', params.id)
      .eq('user_id', user.id)
      .single();

    if (!grid) {
      return NextResponse.json({ error: 'Grid not found' }, { status: 404 });
    }

    if (grid.is_validated) {
      return NextResponse.json(
        { error: 'Grid already validated' },
        { status: 400 }
      );
    }

    const { data: challengeMatches } = await supabase
      .from('challenge_matches')
      .select('id')
      .eq('challenge_id', params.id);

    const { data: predictions } = await supabase
      .from('challenge_predictions')
      .select('challenge_match_id')
      .eq('grid_id', grid.id);

    if (!challengeMatches || !predictions) {
      return NextResponse.json(
        { error: 'Unable to verify predictions' },
        { status: 500 }
      );
    }

    if (predictions.length !== challengeMatches.length) {
      return NextResponse.json(
        { error: 'All matches must have predictions before validation' },
        { status: 400 }
      );
    }

    const { error } = await supabase
      .from('challenge_grids')
      .update({
        is_validated: true,
        validated_at: new Date().toISOString()
      })
      .eq('id', grid.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ message: 'Grid validated successfully' });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
