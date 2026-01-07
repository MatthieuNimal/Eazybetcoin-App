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

    const { data: existingGrid } = await supabase
      .from('challenge_grids')
      .select('id')
      .eq('challenge_id', params.id)
      .eq('user_id', user.id)
      .single();

    if (existingGrid) {
      return NextResponse.json(
        { error: 'Grid already exists for this challenge' },
        { status: 400 }
      );
    }

    const { data: grid, error } = await supabase
      .from('challenge_grids')
      .insert({
        challenge_id: params.id,
        user_id: user.id,
        is_validated: false,
        total_points: 0
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ grid }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { predictions } = body;

    if (!predictions || !Array.isArray(predictions)) {
      return NextResponse.json(
        { error: 'Predictions array required' },
        { status: 400 }
      );
    }

    const { data: grid } = await supabase
      .from('challenge_grids')
      .select('id, is_validated')
      .eq('challenge_id', params.id)
      .eq('user_id', user.id)
      .single();

    if (!grid) {
      return NextResponse.json({ error: 'Grid not found' }, { status: 404 });
    }

    if (grid.is_validated) {
      return NextResponse.json(
        { error: 'Cannot modify validated grid' },
        { status: 400 }
      );
    }

    for (const prediction of predictions) {
      const { challenge_match_id, predicted_home_score, predicted_away_score } = prediction;

      const { error } = await supabase
        .from('challenge_predictions')
        .upsert({
          grid_id: grid.id,
          challenge_match_id,
          predicted_home_score,
          predicted_away_score,
          points_earned: 0,
          is_resolved: false
        }, {
          onConflict: 'grid_id,challenge_match_id'
        });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    }

    return NextResponse.json({ message: 'Predictions saved successfully' });
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
