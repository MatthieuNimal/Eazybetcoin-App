'use client';

import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { Button } from './ui/button';
import { useAuth } from '@/lib/auth-context';
import { Gift, Sparkles, Users } from 'lucide-react';

interface ReferralRewardModalProps {
  open: boolean;
  onClose: () => void;
}

export function ReferralRewardModal({ open, onClose }: ReferralRewardModalProps) {
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { refreshProfile } = useAuth();

  const handleClaim = async () => {
    setClaiming(true);
    setError(null);

    try {
      const { data: sessionData } = await (await import('@/lib/supabase-client')).supabase.auth.getSession();
      const token = sessionData?.session?.access_token;

      if (!token) {
        setError('Session expirée, veuillez vous reconnecter');
        setClaiming(false);
        return;
      }

      const response = await fetch('/api/referrals/claim', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Erreur lors de la réclamation');
        setClaiming(false);
        return;
      }

      await refreshProfile();

      alert(`${data.message}`);
      onClose();

    } catch (err: any) {
      console.error('Error claiming referral reward:', err);
      setError('Erreur lors de la réclamation des récompenses');
      setClaiming(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-w-md bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 border-2 border-yellow-500/30 text-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-2xl font-bold text-yellow-400">
            <Gift className="w-8 h-8" />
            Récompenses de parrainage
          </DialogTitle>
          <DialogDescription className="text-slate-100 text-base mt-2">
            Récupère tes diamants de bienvenue !
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          <div className="bg-white/10 rounded-lg p-6 backdrop-blur-sm border border-white/20">
            <div className="flex items-center justify-center gap-3 mb-4">
              <Sparkles className="w-10 h-10 text-yellow-400 animate-pulse" />
              <span className="text-5xl font-bold text-yellow-400">+10</span>
              <span className="text-3xl">💎</span>
            </div>
            <p className="text-center text-slate-100 text-sm">
              Tu as été parrainé ! Clique sur le bouton ci-dessous pour récupérer tes diamants.
            </p>
          </div>

          <div className="flex items-center gap-2 text-sm text-slate-200 bg-white/5 rounded-lg p-3 border border-white/10">
            <Users className="w-5 h-5 text-yellow-400" />
            <span>Ton parrain recevra également 10 💎 et vous deviendrez amis automatiquement !</span>
          </div>

          {error && (
            <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-3 text-red-200 text-sm">
              {error}
            </div>
          )}

          <Button
            onClick={handleClaim}
            disabled={claiming}
            className="w-full bg-gradient-to-r from-yellow-500 to-amber-600 hover:from-yellow-600 hover:to-amber-700 text-black font-bold py-6 text-lg shadow-lg shadow-yellow-500/50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {claiming ? (
              <span className="flex items-center gap-2">
                <div className="w-5 h-5 border-2 border-black/20 border-t-black rounded-full animate-spin" />
                Récupération en cours...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Gift className="w-5 h-5" />
                Récupérer mes récompenses
              </span>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
