'use client';

import { useState } from 'react';
import { Lock, Check, Clock, Trophy, X } from 'lucide-react';

interface ChallengeMatchCardProps {
  match: {
    id: string;
    match: {
      team_a: string;
      team_b: string;
      odds_a: number;
      odds_draw: number;
      odds_b: number;
      match_date: string;
      competition?: string;
      status?: string;
      score_home?: number;
      score_away?: number;
    };
  };
  prediction: {
    predicted_home_score: number;
    predicted_away_score: number;
    is_validated: boolean;
    points_earned?: number;
  } | null;
  onValidate: (matchId: string, homeScore: number, awayScore: number) => Promise<void>;
}

function calculateMatchPoints(
  predictedHome: number,
  predictedAway: number,
  actualHome: number,
  actualAway: number,
  avgOdds: number
): number {
  const exactScore = predictedHome === actualHome && predictedAway === actualAway;

  const predictedOutcome =
    predictedHome > predictedAway ? 'home' :
    predictedHome < predictedAway ? 'away' : 'draw';

  const actualOutcome =
    actualHome > actualAway ? 'home' :
    actualHome < actualAway ? 'away' : 'draw';

  if (exactScore) {
    return Math.round(100 * avgOdds) + 150;
  }

  if (predictedOutcome === actualOutcome) {
    return Math.round(100 * avgOdds);
  }

  return 0;
}

function getMatchStatus(match: any, prediction: any) {
  const now = new Date();
  const kickoff = new Date(match.match.match_date);
  const hasStarted = now >= kickoff;
  const isFinished = match.match.status === 'finished';

  if (!prediction?.is_validated) {
    return { label: 'En attente', color: 'text-white/40', bgColor: 'bg-white/5' };
  }

  if (!hasStarted) {
    return { label: 'Validé', color: 'text-emerald-500', bgColor: 'bg-emerald-500/10' };
  }

  if (!isFinished) {
    return { label: 'En cours', color: 'text-amber-500', bgColor: 'bg-amber-500/10' };
  }

  const avgOdds = (match.match.odds_a + match.match.odds_b + match.match.odds_draw) / 3;
  const points = calculateMatchPoints(
    prediction.predicted_home_score,
    prediction.predicted_away_score,
    match.match.score_home ?? 0,
    match.match.score_away ?? 0,
    avgOdds
  );

  if (points > 0) {
    return { label: `+${points} pts`, color: 'text-emerald-500', bgColor: 'bg-emerald-500/10', points };
  }

  return { label: 'Perdu', color: 'text-red-500', bgColor: 'bg-red-500/10', points: 0 };
}

export function ChallengeMatchCard({ match, prediction, onValidate }: ChallengeMatchCardProps) {
  const [homeScore, setHomeScore] = useState(prediction?.predicted_home_score || 0);
  const [awayScore, setAwayScore] = useState(prediction?.predicted_away_score || 0);
  const [isValidating, setIsValidating] = useState(false);

  const isValidated = prediction?.is_validated || false;
  const status = getMatchStatus(match, prediction);

  const handleValidate = async () => {
    setIsValidating(true);
    try {
      await onValidate(match.id, homeScore, awayScore);
    } finally {
      setIsValidating(false);
    }
  };

  const kickoffDate = new Date(match.match.match_date);
  const dateStr = kickoffDate.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
  });
  const timeStr = kickoffDate.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const isFinished = match.match.status === 'finished';
  const showActualScore = isFinished && match.match.score_home != null && match.match.score_away != null;

  return (
    <div
      className={`glassmorphism border rounded-2xl p-4 ${
        isValidated
          ? 'border-emerald-500/30 bg-emerald-500/5'
          : 'border-[#30363D] hover:border-[#C1322B]/30'
      }`}
    >
      <div className="flex items-center justify-between mb-3">
        <div className={`px-3 py-1 rounded-lg text-xs font-semibold ${status.bgColor} ${status.color}`}>
          {status.label}
        </div>
        {isValidated && (
          <div className="flex items-center gap-1 text-white/60 text-xs">
            <Lock size={14} />
          </div>
        )}
      </div>

      <div className="text-center mb-3">
        <div className="text-xs text-white/50 mb-1">{match.match.competition || 'Football'}</div>
        <div className="text-xs text-white/40">
          {dateStr} à {timeStr}
        </div>
      </div>

      <div className="mb-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex-1 text-center">
            <div className="font-bold text-white text-lg mb-1">{match.match.team_a}</div>
          </div>
          <div className="px-4 text-white/40 font-bold">VS</div>
          <div className="flex-1 text-center">
            <div className="font-bold text-white text-lg mb-1">{match.match.team_b}</div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2 text-xs">
          <div className="flex items-center gap-1 px-3 py-1.5 bg-white/5 rounded-lg border border-white/10">
            <span className="text-white/50">1:</span>
            <span className="text-white font-bold">{match.match.odds_a.toFixed(2)}</span>
          </div>
          <div className="flex items-center gap-1 px-3 py-1.5 bg-white/5 rounded-lg border border-white/10">
            <span className="text-white/50">X:</span>
            <span className="text-white font-bold">{match.match.odds_draw.toFixed(2)}</span>
          </div>
          <div className="flex items-center gap-1 px-3 py-1.5 bg-white/5 rounded-lg border border-white/10">
            <span className="text-white/50">2:</span>
            <span className="text-white font-bold">{match.match.odds_b.toFixed(2)}</span>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <div className="text-xs text-white/50 mb-2 text-center">Votre pronostic</div>
          <div className="flex items-center justify-center gap-4">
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
        </div>

        {showActualScore && (
          <div className="pt-3 border-t border-white/10">
            <div className="text-xs text-white/50 mb-2 text-center">Score final</div>
            <div className="flex items-center justify-center gap-4">
              <div className="w-16 h-12 flex items-center justify-center text-xl font-bold text-white bg-white/10 rounded-xl border border-white/20">
                {match.match.score_home}
              </div>
              <div className="text-white/40 font-bold">-</div>
              <div className="w-16 h-12 flex items-center justify-center text-xl font-bold text-white bg-white/10 rounded-xl border border-white/20">
                {match.match.score_away}
              </div>
            </div>
          </div>
        )}
      </div>

      {!isValidated && (
        <button
          onClick={handleValidate}
          disabled={isValidating}
          className="w-full mt-4 py-2.5 bg-gradient-to-r from-[#C1322B] to-[#E63946] text-white font-bold rounded-xl hover:shadow-lg hover:shadow-[#C1322B]/20 transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Check size={18} />
          <span>{isValidating ? 'Validation...' : 'Valider ce match'}</span>
        </button>
      )}
    </div>
  );
}
