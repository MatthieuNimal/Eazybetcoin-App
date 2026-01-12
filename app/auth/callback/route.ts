import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase-client';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  const error_description = searchParams.get('error_description');

  console.log('[Callback] Received callback with code:', code ? 'present' : 'missing');

  // Handle errors from Supabase
  if (error) {
    console.error('[Callback] Auth callback error:', error, error_description);
    return NextResponse.redirect(
      `${origin}/auth?error=${encodeURIComponent(error_description || error)}`
    );
  }

  // Exchange code for session
  if (code) {
    try {
      console.log('[Callback] Exchanging code for session...');
      const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

      if (exchangeError) {
        console.error('[Callback] Error exchanging code for session:', exchangeError);
        return NextResponse.redirect(
          `${origin}/auth?error=${encodeURIComponent('Erreur lors de la confirmation. Réessaie de te connecter.')}`
        );
      }

      if (data.user) {
        console.log('[Callback] Email confirmed successfully for user:', data.user.id);

        // Ensure profile exists for this user
        const { data: profile } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', data.user.id)
          .maybeSingle();

        // If no profile exists, create one
        if (!profile) {
          console.log('[Callback] Creating missing profile for user:', data.user.id);
          const username = data.user.user_metadata?.username || `user_${data.user.id.substring(0, 8)}`;
          const referrerId = data.user.user_metadata?.referrer_id || null;

          const { error: profileError } = await supabase
            .from('profiles')
            .insert({
              id: data.user.id,
              username: username,
              referrer_id: referrerId,
              tokens: 1000,
              diamonds: 0,
            });

          if (profileError) {
            console.error('[Callback] Error creating profile:', profileError);
          } else {
            console.log('[Callback] Profile created successfully');
          }
        } else {
          console.log('[Callback] Profile already exists for user:', data.user.id);
        }

        // Redirect to auth page with success message
        return NextResponse.redirect(`${origin}/auth?confirmed=true`);
      }
    } catch (err) {
      console.error('[Callback] Unexpected error in auth callback:', err);
      return NextResponse.redirect(
        `${origin}/auth?error=${encodeURIComponent('Une erreur inattendue est survenue.')}`
      );
    }
  }

  // No code provided
  console.log('[Callback] No code provided, redirecting to auth');
  return NextResponse.redirect(`${origin}/auth`);
}
