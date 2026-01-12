import { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createErrorResponse, createSuccessResponse } from '@/lib/auth-utils';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    if (!authHeader) {
      return createErrorResponse('Non authentifié', 401);
    }

    const token = authHeader.replace('Bearer ', '');

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    });

    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return createErrorResponse('Non authentifié', 401);
    }

    const { data: result, error } = await supabase
      .rpc('process_referral_rewards_on_login', { p_user_id: user.id });

    if (error) {
      console.error('Error claiming referral rewards:', error);
      return createErrorResponse('Erreur lors de la réclamation des récompenses', 500);
    }

    if (!result || !result.success) {
      return createErrorResponse(result?.message || 'Aucune récompense à réclamer', 400);
    }

    return createSuccessResponse({
      success: true,
      message: `Félicitations ! Tu as reçu 10 💎 grâce à ton parrain ${result.referrer_username} !`,
      diamonds_awarded: result.diamonds_awarded || 10,
      referrer_username: result.referrer_username,
      friendship_created: result.friendship_created
    });

  } catch (error: any) {
    console.error('Exception claiming referral rewards:', error);
    return createErrorResponse('Erreur interne du serveur', 500);
  }
}
