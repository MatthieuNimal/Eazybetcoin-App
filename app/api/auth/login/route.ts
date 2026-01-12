import { NextRequest } from 'next/server';
import { supabase } from '@/lib/supabase-client';
import { createErrorResponse, createSuccessResponse } from '@/lib/auth-utils';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password } = body;

    // Validation
    if (!email || !password) {
      return createErrorResponse('E-mail et mot de passe requis', 400);
    }

    // Sign in
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      if (error.message.includes('Invalid login credentials')) {
        return createErrorResponse('Identifiants incorrects', 401);
      }
      if (error.message.includes('Email not confirmed')) {
        return createErrorResponse('E-mail non confirmé', 401);
      }
      if (error.message.includes('User not found')) {
        return createErrorResponse('Compte introuvable', 401);
      }
      return createErrorResponse('Identifiants incorrects', 401);
    }

    if (!data.user || !data.session) {
      return createErrorResponse('Échec de la connexion', 500);
    }

    // Check if email is confirmed
    if (!data.user.email_confirmed_at) {
      console.log('[Login] Email not confirmed for user:', data.user.id);
      return createErrorResponse('⚠️ Confirme ton adresse email avant de pouvoir te connecter. Vérifie ta boîte mail.', 403);
    }

    console.log('[Login] Email confirmed, fetching profile for user:', data.user.id);

    // Get user profile
    let { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .maybeSingle();

    if (profileError) {
      console.error('[Login] Profile fetch error:', profileError);
    }

    if (!profile) {
      console.log('[Login] No profile found, creating default profile for user:', data.user.id);

      const username = data.user.user_metadata?.username || data.user.email?.split('@')[0] || 'user';

      const { data: newProfile, error: createError } = await supabase
        .from('profiles')
        .insert({
          id: data.user.id,
          username: username,
          tokens: 1000,
          diamonds: 0,
          total_bets: 0,
          won_bets: 0,
          role: 'user',
          has_seen_tutorial: false,
          referrer_id: data.user.user_metadata?.referrer_id || null,
          is_premium: false,
        })
        .select()
        .single();

      if (createError) {
        console.error('[Login] Failed to create profile:', createError);
      } else {
        console.log('[Login] Profile created successfully');
        profile = newProfile;
      }
    }

    return createSuccessResponse({
      message: 'Login successful',
      user: {
        id: data.user.id,
        email: data.user.email,
        username: profile?.username,
        tokens: profile?.tokens,
        diamonds: profile?.diamonds,
        has_seen_tutorial: profile?.has_seen_tutorial || false,
      },
      session: data.session,
      access_token: data.session.access_token,
    });

  } catch (error: any) {
    console.error('Login error:', error);
    return createErrorResponse('Internal server error', 500);
  }
}
