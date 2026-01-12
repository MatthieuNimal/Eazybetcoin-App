import { NextRequest } from 'next/server';
import { supabase } from '@/lib/supabase-client';
import { createErrorResponse, createSuccessResponse } from '@/lib/auth-utils';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    if (!authHeader) {
      return createErrorResponse('No authorization header', 401);
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return createErrorResponse('Unauthorized', 401);
    }

    const { data, error } = await supabase.rpc('complete_referral_after_confirmation', {
      p_user_id: user.id
    });

    if (error) {
      console.error('Complete referral error:', error);
      return createErrorResponse('Failed to complete referral', 500);
    }

    return createSuccessResponse(data);

  } catch (error: any) {
    console.error('Complete referral API error:', error);
    return createErrorResponse('Internal server error', 500);
  }
}
