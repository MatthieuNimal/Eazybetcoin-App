'use client';

import { useState } from 'react';
import { Lock, Check, Clock, Trophy, X, CheckCircle2, PlayCircle, CircleDashed, Award } from 'lucide-react';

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

  // Match expired: started without prediction
  if (!prediction?.is_validated && hasStarted) {
    return {
      label: 'EXPIRÉ',
      icon: X,
      color: 'text-red-400',
      bgColor: 'bg-gradient-to-r from-red-500/10 to-orange-500/10',
      borderColor: 'border-red-500/30',
      type: 'expired'
    };
  }

  if (!prediction?.is_validated) {
    return {
      label: 'En attente',
      icon: CircleDashed,
      color: 'text-white/40',
      bgColor: 'bg-white/5',
      borderColor: 'border-white/10',
      type: 'waiting'
    };
  }

  if (!hasStarted) {
    return {
      label: 'Validé',
      icon: CheckCircle2,
      color: 'text-blue-400',
      bgColor: 'bg-gradient-to-r from-blue-500/10 to-cyan-500/10',
      borderColor: 'border-blue-500/30',
      type: 'validated'
    };
  }

  if (!isFinished) {
    return {
      label: 'En cours',
      icon: PlayCircle,
      color: 'text-amber-400',
      bgColor: 'bg-gradient-to-r from-amber-500/10 to-orange-500/10',
      borderColor: 'border-amber-500/30',
      type: 'live'
    };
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
    return {
      label: `+${points} pts`,
      icon: Trophy,
      color: 'text-emerald-400',
      bgColor: 'bg-gradient-to-r from-emerald-500/10 to-green-500/10',
      borderColor: 'border-emerald-500/30',
      points,
      type: 'won'
    };
  }

  return {
    label: 'Perdu',
    icon: X,
    color: 'text-red-400',
    bgColor: 'bg-gradient-to-r from-red-500/10 to-orange-500/10',
    borderColor: 'border-red-500/30',
    points: 0,
    type: 'lost'
  };
}

export function ChallengeMatchCard({ match, prediction, onValidate }: ChallengeMatchCardProps) {
  const [homeScore, setHomeScore] = useState(prediction?.predicted_home_score || 0);
  const [awayScore, setAwayScore] = useState(prediction?.predicted_away_score || 0);
  const [isValidating, setIsValidating] = useState(false);

  const isValidated = prediction?.is_validated || false;
  const status = getMatchStatus(match, prediction);
  const isExpired = status.type === 'expired';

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

  const StatusIcon = status.icon;

  return (
    <div className="relative overflow-hidden">
      {status.type === 'won' && (
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 via-green-500/5 to-transparent rounded-2xl blur-xl" />
      )}
      {status.type === 'lost' && (
        <div className="absolute inset-0 bg-gradient-to-br from-red-500/5 via-orange-500/5 to-transparent rounded-2xl blur-xl" />
      )}

      <div
        className={`relative glassmorphism border rounded-2xl p-5 transition-all ${status.borderColor} ${
          status.type === 'waiting'
            ? 'hover:border-purple-500/30'
            : ''
        }`}
      >
        <div className="flex items-center justify-between mb-4">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl ${status.bgColor} border ${status.borderColor}`}>
            <StatusIcon size={16} className={status.color} />
            <span className={`text-sm font-bold ${status.color}`}>
              {status.label}
            </span>
          </div>
          {isValidated && (
            <div className="px-2 py-1 rounded-lg bg-white/5 border border-white/10">
              <Lock size={14} className="text-white/40" />
            </div>
          )}
        </div>

        <div className="text-center mb-4 p-3 bg-white/5 rounded-xl">
          <div className="text-xs text-white/50 mb-1 font-medium">{match.match.competition || 'Football'}</div>
          <div className="flex items-center justify-center gap-2 text-xs">
            <Clock size={12} className="text-white/40" />
            <span className="text-white/60 font-semibold">
              {dateStr} à {timeStr}
            </span>
          </div>
        </div>

        <div className="mb-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex-1 text-center">
              <div className="font-bold text-white text-base mb-1">{match.match.team_a}</div>
            </div>
            <div className="px-4">
              <div className="text-white/30 font-black text-sm">VS</div>
            </div>
            <div className="flex-1 text-center">
              <div className="font-bold text-white text-base mb-1">{match.match.team_b}</div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-2">
            <div className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-br from-white/10 to-white/5 rounded-xl border border-white/10 hover:border-white/20 transition-all">
              <span className="text-white/50 text-xs font-medium">1</span>
              <span className="text-white font-black text-sm">{match.match.odds_a.toFixed(2)}</span>
            </div>
            <div className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-br from-white/10 to-white/5 rounded-xl border border-white/10 hover:border-white/20 transition-all">
              <span className="text-white/50 text-xs font-medium">X</span>
              <span className="text-white font-black text-sm">{match.match.odds_draw.toFixed(2)}</span>
            </div>
            <div className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-br from-white/10 to-white/5 rounded-xl border border-white/10 hover:border-white/20 transition-all">
              <span className="text-white/50 text-xs font-medium">2</span>
              <span className="text-white font-black text-sm">{match.match.odds_b.toFixed(2)}</span>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-4 bg-gradient-to-br from-purple-500/10 to-transparent rounded-xl border border-purple-500/20">
            <div className="text-xs text-white/60 mb-3 text-center font-semibold">TON PRONOSTIC</div>
            <div className="flex items-center justify-center gap-4">
              <input
                type="number"
                min="0"
                max="99"
                value={homeScore}
                onChange={(e) => setHomeScore(parseInt(e.target.value) || 0)}
                disabled={isValidated || isExpired}
                style={{
                  color: 'white',
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  caretColor: 'white',
                  opacity: 1,
                  WebkitTextFillColor: 'white',
                } as React.CSSProperties}
                className={`w-20 h-16 text-center text-lg font-extrabold border-2 rounded-xl transition-all ${
                  isValidated
                    ? 'border-blue-500/30 cursor-not-allowed opacity-70'
                    : isExpired
                    ? 'border-red-500/30 cursor-not-allowed opacity-50'
                    : 'border-purple-500/30 hover:border-purple-500/50 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20'
                }`}
              />
              <div className="text-white/30 font-black text-xl">-</div>
              <input
                type="number"
                min="0"
                max="99"
                value={awayScore}
                onChange={(e) => setAwayScore(parseInt(e.target.value) || 0)}
                disabled={isValidated || isExpired}
                style={{
                  color: 'white',
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  caretColor: 'white',
                  opacity: 1,
                  WebkitTextFillColor: 'white',
                } as React.CSSProperties}
                className={`w-20 h-16 text-center text-lg font-extrabold border-2 rounded-xl transition-all ${
                  isValidated
                    ? 'border-blue-500/30 cursor-not-allowed opacity-70'
                    : isExpired
                    ? 'border-red-500/30 cursor-not-allowed opacity-50'
                    : 'border-purple-500/30 hover:border-purple-500/50 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20'
                }`}
              />
            </div>
          </div>

          {showActualScore && (
            <div className="p-4 bg-gradient-to-br from-white/10 to-white/5 rounded-xl border border-white/20">
              <div className="text-xs text-white/60 mb-3 text-center font-semibold">SCORE FINAL</div>
              <div className="flex items-center justify-center gap-4">
                <div className="w-20 h-16 flex items-center justify-center text-2xl font-black text-white bg-gradient-to-br from-white/20 to-white/10 rounded-xl border-2 border-white/30">
                  {match.match.score_home}
                </div>
                <div className="text-white/30 font-black text-xl">-</div>
                <div className="w-20 h-16 flex items-center justify-center text-2xl font-black text-white bg-gradient-to-br from-white/20 to-white/10 rounded-xl border-2 border-white/30">
                  {match.match.score_away}
                </div>
              </div>
            </div>
          )}
        </div>

        {!isValidated && !isExpired && (
          <button
            onClick={handleValidate}
            disabled={isValidating}
            className="w-full mt-5 py-4 bg-gradient-to-r from-purple-500 via-purple-600 to-purple-500 text-white font-bold text-base rounded-xl hover:shadow-2xl hover:shadow-purple-500/30 transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed group relative overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
            <Check size={20} className="relative" />
            <span className="relative">{isValidating ? 'Validation...' : 'Valider le match'}</span>
          </button>
        )}

        {isExpired && (
          <div className="mt-5 p-4 bg-gradient-to-r from-red-500/10 to-orange-500/10 border border-red-500/30 rounded-xl">
            <div className="flex items-center justify-center gap-2">
              <X size={20} className="text-red-400" />
              <span className="text-red-400 font-bold text-sm">
                Match expiré : tu n'as pas pronostiqué avant le début
              </span>
            </div>
          </div>
        )}

        {status.type === 'won' && status.points && (
          <div className="mt-4 p-4 bg-gradient-to-r from-emerald-500/10 to-green-500/10 border border-emerald-500/30 rounded-xl">
            <div className="flex items-center justify-center gap-2">
              <Award size={20} className="text-emerald-400" />
              <span className="text-emerald-400 font-bold text-sm">
                Bravo ! Tu as gagné {status.points} points
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
