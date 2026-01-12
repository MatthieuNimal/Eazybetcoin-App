import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase-client';

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const error = requestUrl.searchParams.get('error');
  const error_description = requestUrl.searchParams.get('error_description');

  if (error) {
    console.error('[Auth Callback] Error from Supabase:', error, error_description);
    return NextResponse.redirect(
      `${requestUrl.origin}/auth?error=${encodeURIComponent(error_description || error)}`
    );
  }

  if (code) {
    try {
      const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

      if (exchangeError) {
        console.error('[Auth Callback] Code exchange failed:', exchangeError);
        return NextResponse.redirect(
          `${requestUrl.origin}/auth?error=${encodeURIComponent(exchangeError.message)}`
        );
      }

      if (data.session) {
        console.log('[Auth Callback] Session created successfully for user:', data.user?.id);

        return NextResponse.redirect(`${requestUrl.origin}/auth?confirmed=true`);
      }
    } catch (err: any) {
      console.error('[Auth Callback] Exception during code exchange:', err);
      return NextResponse.redirect(
        `${requestUrl.origin}/auth?error=${encodeURIComponent(err.message || 'Authentication failed')}`
      );
    }
  }

  console.error('[Auth Callback] No code parameter found');
  return NextResponse.redirect(`${requestUrl.origin}/auth?error=no_code`);
}
