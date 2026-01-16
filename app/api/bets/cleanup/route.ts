import { NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@/lib/supabase-server';

export async function POST() {
  try {
    const supabase = createRouteHandlerClient();

    // Execute the cleanup function
    const { data, error } = await supabase.rpc('cleanup_old_bets');

    if (error) {
      console.error('Cleanup error:', error);
      return NextResponse.json(
        { error: 'Failed to cleanup old bets' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      deleted_simple_bets: data[0]?.deleted_simple_bets || 0,
      deleted_combo_bets: data[0]?.deleted_combo_bets || 0,
    });
  } catch (error) {
    console.error('Cleanup error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
