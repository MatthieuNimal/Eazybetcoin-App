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
      return createErrorResponse('⚠️ Confirme ton adresse email avant de pouvoir te connecter. Vérifie ta boîte mail.', 403);
    }

    // Get user profile - create if missing
    let profile = null;
    try {
      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .maybeSingle();

      // If profile doesn't exist, create it
      if (!existingProfile) {
        console.log('Profile missing for user, creating...', data.user.id);
        const username = data.user.user_metadata?.username || data.user.email?.split('@')[0] || `user_${data.user.id.substring(0, 8)}`;

        const { data: createdProfile, error: createError } = await supabase.rpc(
          'ensure_user_profile_exists',
          { p_user_id: data.user.id, p_username: username }
        );

        if (createError) {
          console.error('Failed to create profile:', createError);
        } else {
          profile = createdProfile;
        }
      } else {
        profile = existingProfile;
      }
    } catch (profileErr) {
      console.error('Profile fetch/create error:', profileErr);
    }

    // Process referral rewards on first login if applicable
    try {
      const { data: rewardResult, error: rewardError } = await supabase.rpc(
        'process_referral_rewards_on_login',
        { p_user_id: data.user.id }
      );

      if (rewardError) {
        console.error('Referral reward processing error:', rewardError);
      } else if (rewardResult?.success) {
        console.log('Referral rewards processed:', rewardResult);
      }
    } catch (rewardErr) {
      console.error('Referral reward exception:', rewardErr);
    }

    // Fetch profile again after potential reward processing
    const { data: updatedProfile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .maybeSingle();

    const finalProfile = updatedProfile || profile;

    return createSuccessResponse({
      message: 'Login successful',
      user: {
        id: data.user.id,
        email: data.user.email,
        username: finalProfile?.username,
        tokens: finalProfile?.tokens,
        diamonds: finalProfile?.diamonds,
        has_seen_tutorial: finalProfile?.has_seen_tutorial || false,
      },
      session: data.session,
      access_token: data.session.access_token,
    });

  } catch (error: any) {
    console.error('Login error:', error);
    return createErrorResponse('Internal server error', 500);
  }
}
