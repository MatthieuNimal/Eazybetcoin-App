'use client';

import { Trophy, Calendar, Target, Award, Lock } from 'lucide-react';

interface ChallengeInfoTabProps {
  challenge: {
    name: string;
    description: string;
    rules: string;
    start_date: string;
    end_date: string;
    max_participants?: number;
  };
  hasEntered: boolean;
  onEnter: () => Promise<void>;
  isEntering: boolean;
}

export function ChallengeInfoTab({ challenge, hasEntered, onEnter, isEntering }: ChallengeInfoTabProps) {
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
      <div className="glassmorphism border border-[#30363D] rounded-2xl p-6">
        <div className="flex items-start gap-4 mb-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#C1322B] to-[#E63946] flex items-center justify-center flex-shrink-0">
            <Trophy className="text-white" size={24} />
          </div>
          <div className="flex-1">
            <h2 className="text-xl font-bold text-white mb-2">{challenge.name}</h2>
            <p className="text-white/70 text-sm leading-relaxed">{challenge.description}</p>
          </div>
        </div>

        {!hasEntered && (
          <button
            onClick={onEnter}
            disabled={isEntering}
            className="w-full mt-6 py-4 bg-gradient-to-r from-[#C1322B] to-[#E63946] text-white font-bold text-lg rounded-xl hover:shadow-lg hover:shadow-[#C1322B]/30 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
          >
            <Trophy size={24} />
            <span>{isEntering ? 'Entrée en cours...' : 'Entrer dans le challenge'}</span>
          </button>
        )}

        {hasEntered && (
          <div className="mt-6 p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center flex-shrink-0">
              <Award className="text-emerald-500" size={20} />
            </div>
            <div>
              <div className="text-emerald-500 font-bold text-sm">Vous participez à ce challenge</div>
              <div className="text-white/60 text-xs">Validez vos pronos pour gagner des points</div>
            </div>
          </div>
        )}
      </div>

      <div className="glassmorphism border border-[#30363D] rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <Calendar className="text-[#C1322B]" size={20} />
          <h3 className="text-white font-bold text-lg">Dates du challenge</h3>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between py-2 border-b border-white/5">
            <span className="text-white/60 text-sm">Début</span>
            <span className="text-white font-semibold">{formatDate(startDate)}</span>
          </div>
          <div className="flex items-center justify-between py-2">
            <span className="text-white/60 text-sm">Fin</span>
            <span className="text-white font-semibold">{formatDate(endDate)}</span>
          </div>
        </div>
      </div>

      <div className="glassmorphism border border-[#30363D] rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <Target className="text-[#C1322B]" size={20} />
          <h3 className="text-white font-bold text-lg">Règles du challenge</h3>
        </div>
        <div className="text-white/70 text-sm leading-relaxed space-y-2">
          {challenge.rules.split('\n').map((rule, index) => (
            <div key={index} className="flex items-start gap-2">
              <span className="text-[#C1322B] mt-1">•</span>
              <span>{rule}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="glassmorphism border border-[#30363D] rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <Award className="text-[#C1322B]" size={20} />
          <h3 className="text-white font-bold text-lg">Comment gagner des points ?</h3>
        </div>
        <div className="space-y-3">
          <div className="p-3 bg-white/5 rounded-lg">
            <div className="text-white font-semibold mb-1 text-sm">Score exact</div>
            <div className="text-white/60 text-xs">
              Prédire le score exact = <span className="text-emerald-500 font-bold">100 pts × cote moyenne + 150 pts bonus</span>
            </div>
          </div>
          <div className="p-3 bg-white/5 rounded-lg">
            <div className="text-white font-semibold mb-1 text-sm">Bon résultat</div>
            <div className="text-white/60 text-xs">
              Prédire le bon résultat (1, X ou 2) = <span className="text-emerald-500 font-bold">100 pts × cote moyenne</span>
            </div>
          </div>
          <div className="p-3 bg-white/5 rounded-lg">
            <div className="text-white font-semibold mb-1 text-sm">Mauvais pronostic</div>
            <div className="text-white/60 text-xs">
              Pronostic incorrect = <span className="text-red-500 font-bold">0 point</span>
            </div>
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
