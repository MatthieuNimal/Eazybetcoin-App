'use client';

import { useState } from 'react';
import { Lock, Check } from 'lucide-react';

interface ChallengeMatchCardProps {
  match: {
    id: string;
    match: {
      team_a: string;
      team_b: string;
      odds_a: number;
      odds_draw: number;
      odds_b: number;
      start_time: string;
      competition?: string;
    };
  };
  prediction: {
    predicted_home_score: number;
    predicted_away_score: number;
    is_validated: boolean;
  } | null;
  onValidate: (matchId: string, homeScore: number, awayScore: number) => Promise<void>;
}

export function ChallengeMatchCard({ match, prediction, onValidate }: ChallengeMatchCardProps) {
  const [homeScore, setHomeScore] = useState(prediction?.predicted_home_score || 0);
  const [awayScore, setAwayScore] = useState(prediction?.predicted_away_score || 0);
  const [isValidating, setIsValidating] = useState(false);

  const isValidated = prediction?.is_validated || false;

  const handleValidate = async () => {
    setIsValidating(true);
    try {
      await onValidate(match.id, homeScore, awayScore);
    } finally {
      setIsValidating(false);
    }
  };

  const kickoffDate = new Date(match.match.start_time);
  const dateStr = kickoffDate.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
  });
  const timeStr = kickoffDate.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      className={`glassmorphism border rounded-2xl p-4 ${
        isValidated
          ? 'border-emerald-500/30 bg-emerald-500/5'
          : 'border-[#30363D] hover:border-[#C1322B]/30'
      }`}
    >
      {isValidated && (
        <div className="flex items-center gap-2 mb-3 text-emerald-500 text-sm font-semibold">
          <Lock size={16} />
          <span>Pronostic validé</span>
        </div>
      )}

      <div className="flex items-center justify-between mb-3">
        <div className="flex-1 text-center">
          <div className="font-bold text-white mb-1">{match.match.team_a}</div>
          <div className="text-xs text-white/50">Cote: {match.match.odds_a.toFixed(2)}</div>
        </div>
        <div className="px-4 text-white/40 font-bold">VS</div>
        <div className="flex-1 text-center">
          <div className="font-bold text-white mb-1">{match.match.team_b}</div>
          <div className="text-xs text-white/50">Cote: {match.match.odds_b.toFixed(2)}</div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-4 mb-3">
        <input
          type="number"
          min="0"
          max="99"
          value={homeScore}
          onChange={(e) => setHomeScore(parseInt(e.target.value) || 0)}
          disabled={isValidated}
          className={`w-16 h-12 text-center text-xl font-bold bg-white/5 border rounded-xl text-white ${
            isValidated
              ? 'border-emerald-500/30 cursor-not-allowed opacity-70'
              : 'border-[#30363D] hover:border-[#C1322B]/50 focus:border-[#C1322B] focus:outline-none'
          }`}
        />
        <div className="text-white/40 font-bold">-</div>
        <input
          type="number"
          min="0"
          max="99"
          value={awayScore}
          onChange={(e) => setAwayScore(parseInt(e.target.value) || 0)}
          disabled={isValidated}
          className={`w-16 h-12 text-center text-xl font-bold bg-white/5 border rounded-xl text-white ${
            isValidated
              ? 'border-emerald-500/30 cursor-not-allowed opacity-70'
              : 'border-[#30363D] hover:border-[#C1322B]/50 focus:border-[#C1322B] focus:outline-none'
          }`}
        />
      </div>

      <div className="flex items-center justify-between text-xs text-white/40 mb-3">
        <div>{match.match.competition || 'Football'}</div>
        <div>
          {dateStr} à {timeStr}
        </div>
      </div>

      {!isValidated && (
        <button
          onClick={handleValidate}
          disabled={isValidating}
          className="w-full py-2.5 bg-gradient-to-r from-[#C1322B] to-[#E63946] text-white font-bold rounded-xl hover:shadow-lg hover:shadow-[#C1322B]/20 transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Check size={18} />
          <span>{isValidating ? 'Validation...' : 'Valider ce match'}</span>
        </button>
      )}
    </div>
  );
}
