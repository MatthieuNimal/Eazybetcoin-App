import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase-client';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  const error_description = searchParams.get('error_description');

  // Handle errors from Supabase
  if (error) {
    console.error('Auth callback error:', error, error_description);
    return NextResponse.redirect(
      `${origin}/auth?error=${encodeURIComponent(error_description || error)}`
    );
  }

  // Exchange code for session
  if (code) {
    try {
      const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

      if (exchangeError) {
        console.error('Error exchanging code for session:', exchangeError);
        return NextResponse.redirect(
          `${origin}/auth?error=${encodeURIComponent('Erreur lors de la confirmation. Réessaie de te connecter.')}`
        );
      }

      if (data.user) {
        console.log('Email confirmed successfully for user:', data.user.id);

        // Ensure profile exists for this user
        const { data: profile } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', data.user.id)
          .maybeSingle();

        // If no profile exists, create one
        if (!profile) {
          console.log('Creating missing profile for user:', data.user.id);
          const username = data.user.user_metadata?.username || `user_${data.user.id.substring(0, 8)}`;

          const { error: profileError } = await supabase
            .from('profiles')
            .insert({
              id: data.user.id,
              username: username,
              tokens: 1000,
              diamonds: 0,
            });

          if (profileError) {
            console.error('Error creating profile:', profileError);
          }
        }

        // Redirect to auth page with success message
        return NextResponse.redirect(`${origin}/auth?confirmed=true`);
      }
    } catch (err) {
      console.error('Unexpected error in auth callback:', err);
      return NextResponse.redirect(
        `${origin}/auth?error=${encodeURIComponent('Une erreur inattendue est survenue.')}`
      );
    }
  }

  // No code provided
  return NextResponse.redirect(`${origin}/auth`);
}
