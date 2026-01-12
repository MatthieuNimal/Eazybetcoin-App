import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, username, referrerId, accessToken } = body;

    console.log('[Create Profile API] Request received:', { userId, username, hasReferrerId: !!referrerId, hasAccessToken: !!accessToken });

    if (!userId || !username) {
      console.error('[Create Profile API] Missing required fields');
      return NextResponse.json(
        { error: 'userId and username are required' },
        { status: 400 }
      );
    }

    if (!accessToken) {
      console.error('[Create Profile API] Missing access token');
      return NextResponse.json(
        { error: 'Access token is required' },
        { status: 401 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    console.log('[Create Profile API] Environment check:', {
      SUPABASE_URL_present: !!supabaseUrl,
      SUPABASE_ANON_KEY_present: !!supabaseAnonKey
    });

    if (!supabaseUrl || !supabaseAnonKey) {
      console.error('[Create Profile API] Missing environment variables');
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      );
    }

    const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    });

    console.log('[Create Profile API] Verifying user session...');
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(accessToken);

    if (userError || !user || user.id !== userId) {
      console.error('[Create Profile API] Invalid session or user mismatch:', userError);
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    console.log('[Create Profile API] Session verified, checking if profile already exists...');
    const { data: existingProfile } = await supabaseClient
      .from('profiles')
      .select('id')
      .eq('id', userId)
      .maybeSingle();

    if (existingProfile) {
      console.log('[Create Profile API] Profile already exists');
      return NextResponse.json({
        success: true,
        message: 'Profile already exists',
        profile: existingProfile,
      });
    }

    console.log('[Create Profile API] Creating profile with user session...');
    const { data: newProfile, error: insertError } = await supabaseClient
      .from('profiles')
      .insert({
        id: userId,
        username,
        tokens: 1000,
        diamonds: 10,
        daily_bet_tickets: 5,
        referrer_id: referrerId || null,
      })
      .select()
      .single();

    if (insertError) {
      console.error('[Create Profile API] Failed to create profile:', insertError);

      if (insertError.message.includes('duplicate key')) {
        console.log('[Create Profile API] Profile was created by another process (race condition)');
        return NextResponse.json({
          success: true,
          message: 'Profile created by another process',
        });
      }

      return NextResponse.json(
        { error: 'Failed to create profile: ' + insertError.message },
        { status: 500 }
      );
    }

    console.log('[Create Profile API] Profile created successfully:', newProfile.id);

    return NextResponse.json({
      success: true,
      message: 'Profile created successfully',
      profile: newProfile,
    });

  } catch (error: any) {
    console.error('[Create Profile API] Exception:', error);
    return NextResponse.json(
      { error: 'Internal server error: ' + error.message },
      { status: 500 }
    );
  }
}
