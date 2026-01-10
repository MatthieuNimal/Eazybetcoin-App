'use client';

import { Trophy, Calendar, Target, Award, Lock, X, Crown, Flame, Zap, Star, TrendingUp, AlertCircle } from 'lucide-react';
import { PremiumCheckoutButton } from './premium-checkout-button';

interface ChallengeInfoTabProps {
  challenge: {
    name: string;
    description: string;
    rules: string;
    start_date: string;
    end_date: string;
    max_participants?: number;
    prize_pool?: number;
  };
  hasEntered: boolean;
  onEnter: () => Promise<void>;
  isEntering: boolean;
  isPremium: boolean;
}

export function ChallengeInfoTab({ challenge, hasEntered, onEnter, isEntering, isPremium }: ChallengeInfoTabProps) {
  const startDate = new Date(challenge.start_date);
  const endDate = new Date(challenge.end_date);

  const formatDate = (date: Date) => {
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 via-purple-500/5 to-red-500/5 rounded-3xl blur-xl" />
        <div className="relative glassmorphism border border-amber-500/30 rounded-3xl p-8">
          <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-br from-amber-500/10 via-purple-500/10 to-transparent rounded-full blur-3xl" />

          <div className="relative">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center">
                <Crown size={20} className="text-white" />
              </div>
              <div className="px-3 py-1 rounded-full bg-gradient-to-r from-amber-500/20 to-purple-500/20 border border-amber-500/30">
                <span className="text-amber-400 text-xs font-bold">MODE PREMIUM</span>
              </div>
            </div>

            <h2 className="text-2xl font-black text-white mb-2">{challenge.name}</h2>
            <p className="text-white/70 text-sm leading-relaxed mb-6">
              Pronostique les matchs de la semaine et grimpe au classement pour remporter la cagnotte
            </p>

            <div className="mb-6 p-6 rounded-2xl bg-gradient-to-br from-amber-500/10 via-yellow-500/10 to-orange-500/10 border border-amber-500/30 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/20 rounded-full blur-2xl" />
              <div className="relative">
                <div className="flex items-center justify-center gap-2 mb-3">
                  <Trophy size={28} className="text-amber-400" />
                  <span className="text-amber-400 text-sm font-bold uppercase tracking-wider">Cagnotte à gagner</span>
                </div>
                <div className="text-center">
                  <div className="text-6xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-400 mb-3">
                    {challenge.prize_pool || 1000} €
                  </div>
                  <div className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-500/20 to-orange-500/20 rounded-xl border border-amber-500/30">
                    <TrendingUp size={16} className="text-amber-400" />
                    <p className="text-white/80 text-sm font-medium">
                      Plus tu montes au classement, plus ta récompense est élevée
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {!hasEntered && isPremium && (
              <button
                onClick={onEnter}
                disabled={isEntering}
                className="w-full py-5 bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white font-bold text-lg rounded-xl hover:shadow-2xl hover:shadow-amber-500/30 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3 group relative overflow-hidden"
              >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
                <Zap size={24} className="relative" />
                <span className="relative">{isEntering ? 'Entrée en cours...' : 'ENTRER DANS LE CHALLENGE'}</span>
              </button>
            )}

            {!hasEntered && !isPremium && (
              <div className="space-y-4">
                <div className="p-6 bg-gradient-to-br from-red-500/10 via-orange-500/10 to-amber-500/10 border-2 border-red-500/30 rounded-2xl">
                  <div className="flex items-start gap-4 mb-4">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-red-500 to-orange-600 flex items-center justify-center flex-shrink-0 shadow-lg">
                      <Lock size={24} className="text-white" />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
                        <Crown size={20} className="text-amber-400" />
                        Pass Premium Requis
                      </h3>
                      <p className="text-white/80 text-sm leading-relaxed">
                        Les Challenges sont réservés aux membres Premium. Débloquez l'accès pour participer aux compétitions d'élite et gagner de vraies récompenses.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 mb-4">
                    <div className="flex items-center gap-2 text-sm text-white/70">
                      <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      <span>Accès aux challenges hebdomadaires</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-white/70">
                      <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      <span>Compétition avec classement en direct</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-white/70">
                      <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      <span>Récompenses réelles en euros</span>
                    </div>
                  </div>

                  <PremiumCheckoutButton />
                </div>
              </div>
            )}

            {hasEntered && (
              <div className="p-5 bg-gradient-to-r from-emerald-500/10 to-green-500/10 border border-emerald-500/30 rounded-2xl flex items-center gap-4">
                <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-emerald-400 to-green-600 flex items-center justify-center flex-shrink-0 shadow-lg shadow-emerald-500/30">
                  <Award className="text-white" size={24} />
                </div>
                <div className="flex-1">
                  <div className="text-emerald-400 font-bold text-base mb-1">Tu participes au challenge !</div>
                  <div className="text-white/70 text-sm">Valide tes pronostics pour grimper au classement et gagner des récompenses</div>
                </div>
              </div>
            )}

            {!hasEntered && isPremium && (
              <p className="text-center text-white/50 text-xs mt-4">
                Entre dans le challenge pour apparaître au classement et participer
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="glassmorphism border border-purple-500/30 rounded-2xl p-6 bg-gradient-to-br from-purple-500/5 to-transparent">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-400 to-purple-600 flex items-center justify-center">
            <Star size={20} className="text-white" />
          </div>
          <h3 className="text-white font-bold text-xl">Comment gagner</h3>
        </div>
        <div className="space-y-4">
          <div className="p-5 bg-gradient-to-br from-emerald-500/10 to-green-500/10 border border-emerald-500/30 rounded-xl">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-400 to-green-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
                <Trophy className="text-white" size={20} />
              </div>
              <div>
                <div className="text-emerald-400 font-bold text-base">Score exact</div>
                <div className="text-white/60 text-xs">Maximum de points</div>
              </div>
            </div>
            <div className="text-white/80 text-sm leading-relaxed mb-3">
              Prédis le score exact du match
            </div>
            <div className="px-4 py-3 bg-black/30 rounded-xl border border-emerald-500/20">
              <div className="text-emerald-300 font-black text-lg text-center">
                (100 × cote) + 150 pts
              </div>
            </div>
          </div>

          <div className="p-5 bg-gradient-to-br from-blue-500/10 to-cyan-500/10 border border-blue-500/30 rounded-xl">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-400 to-cyan-600 flex items-center justify-center shadow-lg shadow-blue-500/20">
                <Target className="text-white" size={20} />
              </div>
              <div>
                <div className="text-blue-400 font-bold text-base">Bon résultat</div>
                <div className="text-white/60 text-xs">Victoire ou nul correct</div>
              </div>
            </div>
            <div className="text-white/80 text-sm leading-relaxed mb-3">
              Prédis le bon vainqueur (1, X ou 2) même si le score est faux
            </div>
            <div className="px-4 py-3 bg-black/30 rounded-xl border border-blue-500/20">
              <div className="text-blue-300 font-black text-lg text-center">
                100 × cote
              </div>
            </div>
          </div>

          <div className="p-5 bg-gradient-to-br from-red-500/10 to-orange-500/10 border border-red-500/30 rounded-xl">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-red-400 to-orange-600 flex items-center justify-center shadow-lg shadow-red-500/20">
                <X className="text-white" size={20} />
              </div>
              <div>
                <div className="text-red-400 font-bold text-base">Mauvais prono</div>
                <div className="text-white/60 text-xs">Résultat incorrect</div>
              </div>
            </div>
            <div className="text-white/80 text-sm leading-relaxed mb-3">
              Le résultat ne correspond pas à ton pronostic
            </div>
            <div className="px-4 py-3 bg-black/30 rounded-xl border border-red-500/20">
              <div className="text-red-300 font-black text-lg text-center">
                0 point
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 p-4 bg-gradient-to-r from-amber-500/10 to-orange-500/10 border border-amber-500/30 rounded-xl">
          <div className="flex items-start gap-2">
            <Zap size={16} className="text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <div className="text-amber-400 text-sm font-bold mb-1">Astuce</div>
              <div className="text-white/70 text-xs leading-relaxed">
                La cote utilisée correspond au résultat que tu prédis (1, X ou 2). Plus la cote est élevée, plus tu gagnes de points !
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="glassmorphism border border-white/10 rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-400 to-purple-600 flex items-center justify-center">
            <Calendar size={20} className="text-white" />
          </div>
          <h3 className="text-white font-bold text-xl">Dates du challenge</h3>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between p-4 bg-white/5 rounded-xl">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-white/60 text-sm font-medium">Début</span>
            </div>
            <span className="text-white font-bold">{formatDate(startDate)}</span>
          </div>
          <div className="flex items-center justify-between p-4 bg-white/5 rounded-xl">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-red-500" />
              <span className="text-white/60 text-sm font-medium">Fin</span>
            </div>
            <span className="text-white font-bold">{formatDate(endDate)}</span>
          </div>
        </div>
      </div>

      {!hasEntered && (
        <div className="glassmorphism border border-amber-500/30 bg-amber-500/5 rounded-2xl p-6">
          <div className="flex items-start gap-3">
            <Lock className="text-amber-500 flex-shrink-0" size={20} />
            <div>
              <div className="text-amber-500 font-bold mb-1">Challenge verrouillé</div>
              <div className="text-white/70 text-sm">
                Entrez dans le challenge pour accéder aux matchs, faire vos pronos et apparaître dans le classement.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
