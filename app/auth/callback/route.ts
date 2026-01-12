import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const error = requestUrl.searchParams.get('error');
  const errorDescription = requestUrl.searchParams.get('error_description');

  console.log('[Auth Callback] Processing callback', {
    hasCode: !!code,
    error,
    errorDescription
  });

  if (error) {
    console.error('[Auth Callback] Error from Supabase:', error, errorDescription);
    return NextResponse.redirect(
      `${requestUrl.origin}/auth?error=${encodeURIComponent(errorDescription || error)}`
    );
  }

  if (code) {
    try {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          auth: {
            persistSession: false,
          },
        }
      );

      const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

      if (exchangeError) {
        console.error('[Auth Callback] Failed to exchange code:', exchangeError);
        return NextResponse.redirect(
          `${requestUrl.origin}/auth?error=${encodeURIComponent('Le lien de confirmation a expiré ou est invalide')}`
        );
      }

      if (data.session) {
        console.log('[Auth Callback] Session created successfully for user:', data.user?.id);

        const response = NextResponse.redirect(`${requestUrl.origin}/auth?confirmed=1`);

        response.cookies.set('sb-access-token', data.session.access_token, {
          path: '/',
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: 60 * 60 * 24 * 7,
        });

        response.cookies.set('sb-refresh-token', data.session.refresh_token, {
          path: '/',
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: 60 * 60 * 24 * 7,
        });

        return response;
      }
    } catch (err: any) {
      console.error('[Auth Callback] Exception during code exchange:', err);
      return NextResponse.redirect(
        `${requestUrl.origin}/auth?error=${encodeURIComponent('Erreur lors de la confirmation')}`
      );
    }
  }

  return NextResponse.redirect(`${requestUrl.origin}/auth`);
}
