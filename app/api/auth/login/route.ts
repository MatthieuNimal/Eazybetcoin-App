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

    // Get user profile
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .maybeSingle();

    if (profileError) {
      console.error('Profile fetch error:', profileError);
    }

    // Check if this is the first login and referral rewards need to be claimed
    let referralRewardMessage = '';
    if (profile && profile.referrer_id && !profile.referral_reward_claimed) {
      try {
        // Idempotent update: only process if referral_reward_claimed is still false
        const { error: referredUpdateError } = await supabase
          .from('profiles')
          .update({
            diamonds: profile.diamonds + 10,
            leaderboard_score: (profile.leaderboard_score || 0) + 10,
            referral_reward_claimed: true
          })
          .eq('id', data.user.id)
          .eq('referral_reward_claimed', false); // Idempotency check

        if (!referredUpdateError) {
          // Fetch referrer's current balance
          const { data: referrerProfile } = await supabase
            .from('profiles')
            .select('diamonds, leaderboard_score')
            .eq('id', profile.referrer_id)
            .maybeSingle();

          if (referrerProfile) {
            // Award 10 diamonds to the referrer
            await supabase
              .from('profiles')
              .update({
                diamonds: referrerProfile.diamonds + 10,
                leaderboard_score: (referrerProfile.leaderboard_score || 0) + 10
              })
              .eq('id', profile.referrer_id);
          }

          // Create friendship in friendships table
          await supabase
            .from('friendships')
            .insert({
              user_id: profile.referrer_id < data.user.id ? profile.referrer_id : data.user.id,
              friend_id: profile.referrer_id < data.user.id ? data.user.id : profile.referrer_id,
              status: 'accepted'
            })
            .select()
            .maybeSingle();

          // Update local profile data
          profile.diamonds += 10;
          profile.leaderboard_score = (profile.leaderboard_score || 0) + 10;
          profile.referral_reward_claimed = true;

          referralRewardMessage = 'Bienvenue ! Toi et ton parrain avez reçu 10💎 chacun !';
        }
      } catch (error) {
        console.error('Error processing referral rewards:', error);
      }
    }

    return createSuccessResponse({
      message: referralRewardMessage || 'Login successful',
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
