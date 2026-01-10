'use client';

import { Crown, X, Trophy, TrendingUp, Zap, Star } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface PremiumPaywallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PremiumPaywallModal({ isOpen, onClose }: PremiumPaywallModalProps) {
  const router = useRouter();

  if (!isOpen) return null;

  const handleBecomePremium = () => {
    onClose();
    router.push('/profil?tab=premium');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative w-full max-w-md">
        <div className="absolute inset-0 bg-gradient-to-br from-amber-500/20 via-orange-500/20 to-red-500/20 rounded-3xl blur-2xl" />

        <div className="relative glassmorphism border-2 border-amber-500/50 rounded-3xl p-8 shadow-2xl">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center transition-all active:scale-95"
          >
            <X size={20} className="text-white/60" />
          </button>

          <div className="text-center mb-6">
            <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-red-500 flex items-center justify-center shadow-2xl shadow-amber-500/50">
              <Crown size={40} className="text-white" />
            </div>
            <h2 className="text-3xl font-black text-white mb-2">Premium requis</h2>
            <p className="text-white/70 text-sm leading-relaxed">
              Les challenges à cagnotte sont réservés aux membres Premium
            </p>
          </div>

          <div className="space-y-3 mb-8">
            <div className="flex items-start gap-3 p-4 bg-gradient-to-r from-amber-500/10 to-orange-500/10 border border-amber-500/30 rounded-xl">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center flex-shrink-0">
                <Trophy size={20} className="text-white" />
              </div>
              <div>
                <div className="text-white font-bold text-sm mb-1">Challenges à cagnotte</div>
                <div className="text-white/60 text-xs">Participe aux challenges hebdomadaires et gagne de vraies récompenses</div>
              </div>
            </div>

            <div className="flex items-start gap-3 p-4 bg-gradient-to-r from-purple-500/10 to-blue-500/10 border border-purple-500/30 rounded-xl">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-400 to-blue-600 flex items-center justify-center flex-shrink-0">
                <Zap size={20} className="text-white" />
              </div>
              <div>
                <div className="text-white font-bold text-sm mb-1">Accès illimité</div>
                <div className="text-white/60 text-xs">Paris illimités et fonctionnalités exclusives</div>
              </div>
            </div>

            <div className="flex items-start gap-3 p-4 bg-gradient-to-r from-emerald-500/10 to-green-500/10 border border-emerald-500/30 rounded-xl">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-emerald-400 to-green-600 flex items-center justify-center flex-shrink-0">
                <Star size={20} className="text-white" />
              </div>
              <div>
                <div className="text-white font-bold text-sm mb-1">Système de points</div>
                <div className="text-white/60 text-xs">Cumule des points et débloque des récompenses</div>
              </div>
            </div>

            <div className="flex items-start gap-3 p-4 bg-gradient-to-r from-red-500/10 to-pink-500/10 border border-red-500/30 rounded-xl">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-red-400 to-pink-600 flex items-center justify-center flex-shrink-0">
                <TrendingUp size={20} className="text-white" />
              </div>
              <div>
                <div className="text-white font-bold text-sm mb-1">Classement en live</div>
                <div className="text-white/60 text-xs">Suis ta progression en temps réel et compare-toi aux autres joueurs</div>
              </div>
            </div>
          </div>

          <button
            onClick={handleBecomePremium}
            className="w-full py-5 bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white font-bold text-lg rounded-xl hover:shadow-2xl hover:shadow-amber-500/40 transition-all active:scale-95 flex items-center justify-center gap-3 group relative overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
            <Crown size={24} className="relative" />
            <span className="relative">DEVENIR PREMIUM</span>
          </button>

          <p className="text-center text-white/50 text-xs mt-4">
            Débloquez tous les avantages et maximisez vos gains
          </p>
        </div>
      </div>
    </div>
  );
}
