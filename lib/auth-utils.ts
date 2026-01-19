import { createClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';

function getSupabaseServerAuth() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing Supabase environment variables');
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export async function getAuthUser(request: NextRequest) {
  const authHeader = request.headers.get('authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { user: null, error: 'No authorization token provided' };
  }

  const token = authHeader.replace('Bearer ', '');

  try {
    const supabase = getSupabaseServerAuth();
    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error) {
      console.error('[AUTH_UTILS] Token validation error:', error.message);
      return { user: null, error: 'Invalid or expired token' };
    }

    if (!user) {
      console.error('[AUTH_UTILS] No user found for token');
      return { user: null, error: 'Invalid or expired token' };
    }

    return { user, error: null };
  } catch (err) {
    console.error('[AUTH_UTILS] Unexpected error during auth:', err);
    return { user: null, error: 'Authentication error' };
  }
}

export async function requireAuth(request: NextRequest) {
  const { user, error } = await getAuthUser(request);

  if (error || !user) {
    return {
      user: null,
      response: Response.json(
        { error: error || 'Unauthorized' },
        { status: 401 }
      ),
    };
  }

  return { user, response: null };
}

export function createErrorResponse(message: string, status: number = 400) {
  return Response.json({ success: false, error: message }, { status });
}

export function createSuccessResponse(data: any, status: number = 200) {
  return Response.json({ success: true, data }, { status });
}
