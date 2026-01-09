'use client';

import { useState } from 'react';
import { Crown, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase-client';

interface PremiumCheckoutButtonProps {
  className?: string;
  children?: React.ReactNode;
}

export function PremiumCheckoutButton({ className, children }: PremiumCheckoutButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCheckout() {
    try {
      setLoading(true);
      setError(null);

      const { data: configData, error: configError } = await supabase
        .from('system_config')
        .select('value')
        .eq('key', 'stripe_premium_price_id')
        .maybeSingle();

      if (configError) {
        throw new Error('Impossible de charger la configuration');
      }

      if (!configData?.value) {
        throw new Error('Le produit Premium n\'est pas encore configuré');
      }

      const priceId = configData.value;

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        throw new Error('Vous devez être connecté pour acheter le Premium');
      }

      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

      const response = await fetch(`${supabaseUrl}/functions/v1/stripe-checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${anonKey}`,
        },
        body: JSON.stringify({
          price_id: priceId,
          mode: 'payment',
          success_url: `${window.location.origin}/profil?payment=success`,
          cancel_url: `${window.location.origin}/profil?payment=cancelled`,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erreur lors de la création de la session de paiement');
      }

      const { url } = await response.json();

      if (url) {
        window.location.href = url;
      } else {
        throw new Error('URL de paiement invalide');
      }
    } catch (err: any) {
      console.error('Checkout error:', err);
      setError(err.message || 'Une erreur est survenue');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        onClick={handleCheckout}
        disabled={loading}
        className={className || `
          flex items-center justify-center gap-2 w-full
          px-6 py-4
          bg-gradient-to-r from-yellow-500 via-yellow-600 to-orange-500
          hover:from-yellow-600 hover:via-yellow-700 hover:to-orange-600
          text-white font-bold rounded-xl
          transition-all
          disabled:opacity-50 disabled:cursor-not-allowed
          shadow-lg shadow-yellow-500/20
        `}
      >
        {loading ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Chargement...
          </>
        ) : (
          <>
            <Crown className="w-5 h-5" />
            {children || 'Acheter le Pass Premium'}
          </>
        )}
      </button>

      {error && (
        <div className="mt-3 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
          <p className="text-red-400 text-sm">{error}</p>
        </div>
      )}
    </div>
  );
}
