import { NextRequest } from 'next/server';
import { supabase } from '@/lib/supabase-client';
import { createErrorResponse, createSuccessResponse } from '@/lib/auth-utils';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password, username, referrerId } = body;

    console.log('[Register] New signup attempt:', { email, username, hasReferrer: !!referrerId });

    // Validation
    if (!email || !password || !username) {
      return createErrorResponse('Email, password, and username are required', 400);
    }

    if (password.length < 6) {
      return createErrorResponse('Password must be at least 6 characters', 400);
    }

    if (username.length < 3) {
      return createErrorResponse('Username must be at least 3 characters', 400);
    }

    // Check if username already exists
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('username')
      .eq('username', username)
      .maybeSingle();

    if (existingProfile) {
      return createErrorResponse('Ce pseudo est déjà utilisé.', 400);
    }

    // Check if email already exists
    const { data: existingUser } = await supabase.auth.admin.listUsers();
    const emailExists = existingUser?.users?.some(user => user.email === email);

    if (emailExists) {
      return createErrorResponse('Cet e-mail est déjà utilisé.', 400);
    }

    // Get the app URL from environment
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:5000';

    // Prepare user metadata
    const metadata: any = { username };
    if (referrerId) {
      metadata.referrer_id = referrerId;
      console.log('[Register] Including referrer_id in metadata:', referrerId);
    }

    // Create user account
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: metadata,
        emailRedirectTo: `${appUrl}/auth/callback`,
      },
    });

    if (error) {
      console.error('[Register] Signup error:', error);
      if (error.message.includes('already registered') || error.message.includes('already exists')) {
        return createErrorResponse('Ce pseudo ou cet e-mail est déjà utilisé.', 400);
      }
      return createErrorResponse(error.message, 400);
    }

    if (!data.user) {
      console.error('[Register] No user data returned');
      return createErrorResponse('Failed to create user', 500);
    }

    // Check if email confirmation is required
    const needsEmailConfirmation = !data.session;

    console.log('[Register] User created:', {
      userId: data.user.id,
      needsEmailConfirmation,
      emailConfirmedAt: data.user.email_confirmed_at
    });

    return createSuccessResponse({
      message: needsEmailConfirmation
        ? 'Compte créé ! Vérifie ton email pour confirmer ton adresse avant de te connecter.'
        : 'Compte créé avec succès !',
      user: {
        id: data.user.id,
        email: data.user.email,
      },
      session: data.session,
      needsEmailConfirmation,
    }, 201);

  } catch (error: any) {
    console.error('Registration error:', error);
    return createErrorResponse('Internal server error', 500);
  }
}
