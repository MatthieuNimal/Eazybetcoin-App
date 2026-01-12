import { NextRequest } from 'next/server';
import { supabase } from '@/lib/supabase-client';
import { createErrorResponse, createSuccessResponse } from '@/lib/auth-utils';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password, username } = body;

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

    // Determine redirect URL
    const redirectUrl = process.env.NEXT_PUBLIC_APP_URL
      ? `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback`
      : 'https://eazybetcoin.netlify.app/auth/callback';

    console.log('[Register API] Creating user account...');
    console.log('[Register API] Email:', email);
    console.log('[Register API] Username:', username);
    console.log('[Register API] Redirect URL:', redirectUrl);

    // Create user account
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username,
        },
        emailRedirectTo: redirectUrl,
      },
    });

    console.log('[Register API] Supabase response:', {
      hasUser: !!data.user,
      userId: data.user?.id,
      hasSession: !!data.session,
      emailConfirmed: data.user?.email_confirmed_at ? 'yes' : 'no',
      error: error?.message || 'none',
    });

    if (error) {
      console.error('[Register API] Error:', error);
      if (error.message.includes('already registered') || error.message.includes('already exists')) {
        return createErrorResponse('Ce pseudo ou cet e-mail est déjà utilisé.', 400);
      }
      return createErrorResponse(error.message, 400);
    }

    if (!data.user) {
      console.error('[Register API] No user in response data!');
      return createErrorResponse('Failed to create user', 500);
    }

    console.log('[Register API] User created successfully:', data.user.id);

    return createSuccessResponse({
      message: 'User registered successfully',
      user: {
        id: data.user.id,
        email: data.user.email,
      },
      session: data.session,
    }, 201);

  } catch (error: any) {
    console.error('Registration error:', error);
    return createErrorResponse('Internal server error', 500);
  }
}
