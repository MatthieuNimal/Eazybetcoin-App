import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, username, referrerId } = body;

    console.log('[Create Profile API] Request received:', { userId, username, hasReferrerId: !!referrerId });

    if (!userId || !username) {
      console.error('[Create Profile API] Missing required fields');
      return NextResponse.json(
        { error: 'userId and username are required' },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    console.log('[Create Profile API] Environment check:', {
      SUPABASE_URL_present: !!supabaseUrl,
      SERVICE_ROLE_KEY_present: !!supabaseServiceKey,
      SUPABASE_URL_value: supabaseUrl ? `${supabaseUrl.substring(0, 30)}...` : 'undefined',
      SERVICE_ROLE_KEY_length: supabaseServiceKey?.length || 0
    });

    if (!supabaseUrl || !supabaseServiceKey) {
      const missingVars = [];
      if (!supabaseUrl) missingVars.push('NEXT_PUBLIC_SUPABASE_URL');
      if (!supabaseServiceKey) missingVars.push('SUPABASE_SERVICE_ROLE_KEY');

      console.error('[Create Profile API] Missing environment variables:', missingVars.join(', '));
      return NextResponse.json(
        { error: `Server configuration error: Missing ${missingVars.join(', ')}` },
        { status: 500 }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    console.log('[Create Profile API] Verifying user exists in auth.users...');
    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.getUserById(userId);

    if (authError || !authUser) {
      console.error('[Create Profile API] User not found in auth.users:', authError);
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    console.log('[Create Profile API] User verified, checking if profile already exists...');
    const { data: existingProfile } = await supabaseAdmin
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

    console.log('[Create Profile API] Creating profile...');
    const { data: newProfile, error: insertError } = await supabaseAdmin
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
