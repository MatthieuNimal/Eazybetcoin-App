'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ArrowLeft, Trophy, Info, Users, Calendar } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { ChallengeCountdown } from '@/components/challenge-countdown';
import { ChallengeMatchCard } from '@/components/challenge-match-card';

interface Challenge {
  id: string;
  name: string;
  description: string;
  sport: string;
  start_date: string;
  end_date: string;
  prize_pool: number;
  prize_distribution: any;
  rules: string;
  status: string;
}

interface ChallengeMatch {
  id: string;
  challenge_id: string;
  match_id: string;
  order_position: number;
  match: {
    id: string;
    team_a: string;
    team_b: string;
    odds_a: number;
    odds_draw: number;
    odds_b: number;
    match_date: string;
    status: string;
    score_home?: number;
    score_away?: number;
    competition?: string;
    team_a_badge?: string;
    team_b_badge?: string;
  };
}

interface UserGrid {
  id: string;
  is_validated: boolean;
  validated_at: string | null;
  total_points: number;
}

interface Prediction {
  challenge_match_id: string;
  predicted_home_score: number;
  predicted_away_score: number;
  is_validated: boolean;
  validated_at?: string;
}

interface LeaderboardEntry {
  rank: number;
  user_id: string;
  username: string;
  avatar_url: string;
  total_points: number;
  predictions_count: number;
}

type TabType = 'matches' | 'info' | 'leaderboard';

export default function ChallengeDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { user, profile } = useAuth();
  const challengeId = params?.id as string;

  const [activeTab, setActiveTab] = useState<TabType>('matches');
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [matches, setMatches] = useState<ChallengeMatch[]>([]);
  const [userGrid, setUserGrid] = useState<UserGrid | null>(null);
  const [predictions, setPredictions] = useState<Record<string, Prediction>>({});
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      router.push('/auth');
      return;
    }

    fetchChallengeData();
  }, [user, challengeId]);

  const fetchChallengeData = async () => {
    try {
      const { supabase } = await import('@/lib/supabase-client');

      const { data: challengeData } = await supabase
        .from('challenges')
        .select('*')
        .eq('id', challengeId)
        .maybeSingle();

      if (challengeData) {
        setChallenge(challengeData);
      }

      const { data: challengeMatches, error: matchesError } = await supabase
        .from('challenge_matches')
        .select(`
          *,
          match:matches (
            id,
            team_a,
            team_b,
            odds_a,
            odds_draw,
            odds_b,
            match_date,
            status,
            score_home,
            score_away,
            competition,
            team_a_badge,
            team_b_badge
          )
        `)
        .eq('challenge_id', challengeId)
        .order('order_position', { ascending: true });

      console.log('[Challenge Detail] Fetched matches:', challengeMatches?.length || 0, 'matches');
      console.log('[Challenge Detail] Matches error:', matchesError);
      console.log('[Challenge Detail] First match:', challengeMatches?.[0]);

      if (challengeMatches) {
        setMatches(challengeMatches);
      }

      if (user) {
        const { data: profileData } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', user.id)
          .maybeSingle();

        if (profileData) {
          let { data: gridData } = await supabase
            .from('challenge_grids')
            .select('*')
            .eq('challenge_id', challengeId)
            .eq('user_id', profileData.id)
            .maybeSingle();

          if (!gridData) {
            const { data: newGrid } = await supabase
              .from('challenge_grids')
              .insert({
                challenge_id: challengeId,
                user_id: profileData.id,
              })
              .select()
              .single();

            gridData = newGrid;
          }

          if (gridData) {
            setUserGrid(gridData);

            const { data: predictionsData } = await supabase
              .from('challenge_predictions')
              .select('*')
              .eq('grid_id', gridData.id);

            if (predictionsData) {
              const predMap: Record<string, Prediction> = {};
              predictionsData.forEach((pred: any) => {
                predMap[pred.challenge_match_id] = {
                  challenge_match_id: pred.challenge_match_id,
                  predicted_home_score: pred.predicted_home_score,
                  predicted_away_score: pred.predicted_away_score,
                  is_validated: pred.is_validated || false,
                  validated_at: pred.validated_at,
                };
              });
              setPredictions(predMap);
            }
          }
        }
      }

      const { data: leaderboardData } = await supabase
        .rpc('get_challenge_leaderboard', {
          p_challenge_id: challengeId,
        });

      if (leaderboardData) {
        setLeaderboard(leaderboardData);
      }
    } catch (error) {
      console.error('Error fetching challenge data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleValidateMatch = async (matchId: string, homeScore: number, awayScore: number) => {
    if (!userGrid) return;

    try {
      const { supabase } = await import('@/lib/supabase-client');

      await supabase
        .from('challenge_predictions')
        .upsert({
          grid_id: userGrid.id,
          challenge_match_id: matchId,
          predicted_home_score: homeScore,
          predicted_away_score: awayScore,
          is_validated: true,
          validated_at: new Date().toISOString(),
        });

      setPredictions((prev) => ({
        ...prev,
        [matchId]: {
          challenge_match_id: matchId,
          predicted_home_score: homeScore,
          predicted_away_score: awayScore,
          is_validated: true,
          validated_at: new Date().toISOString(),
        },
      }));
    } catch (error) {
      console.error('Error validating match:', error);
      alert('Erreur lors de la validation du pronostic');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#0D1117] via-[#161B22] to-[#0D1117] flex items-center justify-center">
        <div className="animate-pulse text-white/60">Chargement...</div>
      </div>
    );
  }

  if (!challenge) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#0D1117] via-[#161B22] to-[#0D1117] flex items-center justify-center">
        <div className="text-white/60">Challenge introuvable</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0D1117] via-[#161B22] to-[#0D1117] pb-32">
      <div className="sticky top-0 z-10 glassmorphism border-b border-[#30363D] px-4 py-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <button
            onClick={() => router.push('/challenges')}
            className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center hover:bg-white/10 transition-all active:scale-95"
          >
            <ArrowLeft size={20} className="text-white" />
          </button>
          <div className="flex-1 text-center px-4">
            <h1 className="text-lg font-bold text-white truncate">{challenge.name}</h1>
          </div>
          <div className="w-10" />
        </div>
      </div>

      <div className="sticky top-[72px] z-10 glassmorphism border-b border-[#30363D]">
        <div className="max-w-2xl mx-auto px-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('matches')}
              className={`flex-1 py-3 font-semibold text-sm transition-all relative ${
                activeTab === 'matches' ? 'text-[#C1322B]' : 'text-white/50'
              }`}
            >
              Matchs
              {activeTab === 'matches' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#C1322B]" />
              )}
            </button>
            <button
              onClick={() => setActiveTab('info')}
              className={`flex-1 py-3 font-semibold text-sm transition-all relative ${
                activeTab === 'info' ? 'text-[#C1322B]' : 'text-white/50'
              }`}
            >
              Infos
              {activeTab === 'info' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#C1322B]" />
              )}
            </button>
            <button
              onClick={() => setActiveTab('leaderboard')}
              className={`flex-1 py-3 font-semibold text-sm transition-all relative ${
                activeTab === 'leaderboard' ? 'text-[#C1322B]' : 'text-white/50'
              }`}
            >
              Classement
              {activeTab === 'leaderboard' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#C1322B]" />
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6">
        {activeTab === 'matches' && (
          <div className="space-y-4">
            {matches.length === 0 ? (
              <div className="glassmorphism border border-[#30363D] rounded-2xl p-8 text-center">
                <div className="text-white/60">Aucun match disponible pour ce challenge</div>
              </div>
            ) : (
              matches.map((cm) => (
                <ChallengeMatchCard
                  key={cm.id}
                  match={cm}
                  prediction={predictions[cm.id] || null}
                  onValidate={handleValidateMatch}
                />
              ))
            )}
          </div>
        )}

        {activeTab === 'info' && (
          <div className="space-y-6">
            <div className="glassmorphism border border-[#30363D] rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-4">
                <Trophy size={24} className="text-amber-500" />
                <h2 className="text-xl font-bold text-white">Cagnotte</h2>
              </div>
              <div className="text-4xl font-bold text-white mb-2">
                {challenge.prize_pool} €
              </div>
              <p className="text-white/60 text-sm">
                Distribution selon le classement final
              </p>
            </div>

            <div className="glassmorphism border border-[#30363D] rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-4">
                <Calendar size={24} className="text-blue-400" />
                <h2 className="text-xl font-bold text-white">Dates & Temps Restant</h2>
              </div>
              <div className="space-y-4">
                <div>
                  <div className="text-xs text-white/50 mb-1">Début</div>
                  <div className="text-white font-semibold">
                    {new Date(challenge.start_date).toLocaleDateString('fr-FR', {
                      weekday: 'long',
                      day: '2-digit',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-white/50 mb-1">Fin</div>
                  <div className="text-white font-semibold mb-3">
                    {new Date(challenge.end_date).toLocaleDateString('fr-FR', {
                      weekday: 'long',
                      day: '2-digit',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-white/50 mb-2">Temps restant</div>
                  <ChallengeCountdown endDate={challenge.end_date} />
                </div>
              </div>
            </div>

            <div className="glassmorphism border border-[#30363D] rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-4">
                <Info size={24} className="text-purple-400" />
                <h2 className="text-xl font-bold text-white">Description</h2>
              </div>
              <p className="text-white/80 text-sm leading-relaxed">
                {challenge.description}
              </p>
            </div>

            {challenge.rules && (
              <div className="glassmorphism border border-[#30363D] rounded-2xl p-6">
                <h3 className="text-lg font-bold text-white mb-3">Règles de Points</h3>
                <div className="text-white/80 text-sm leading-relaxed whitespace-pre-line">
                  {challenge.rules}
                </div>
              </div>
            )}

            <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20">
              <p className="text-blue-400 text-sm">
                <span className="font-semibold">Mode indépendant:</span> Ce mode est indépendant du jeu gratuit EazyBet. Les points de ce challenge n'affectent pas votre classement global.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'leaderboard' && (
          <div className="space-y-3">
            {leaderboard.length === 0 ? (
              <div className="glassmorphism border border-[#30363D] rounded-2xl p-8 text-center">
                <Users size={40} className="mx-auto mb-3 text-white/40" />
                <div className="text-white/60 text-sm">
                  Aucun participant n'a encore validé sa grille
                </div>
              </div>
            ) : (
              leaderboard.map((entry) => (
                <div
                  key={entry.user_id}
                  className={`glassmorphism border rounded-2xl p-4 flex items-center gap-4 ${
                    entry.rank <= 3
                      ? 'border-amber-500/30 bg-amber-500/5'
                      : 'border-[#30363D]'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold ${
                      entry.rank === 1
                        ? 'bg-gradient-to-br from-amber-400 to-amber-600 text-white'
                        : entry.rank === 2
                        ? 'bg-gradient-to-br from-gray-300 to-gray-500 text-white'
                        : entry.rank === 3
                        ? 'bg-gradient-to-br from-orange-400 to-orange-600 text-white'
                        : 'bg-white/5 text-white/60'
                    }`}
                  >
                    {entry.rank}
                  </div>
                  <div className="flex-1">
                    <div className="font-bold text-white">{entry.username}</div>
                    <div className="text-xs text-white/50">
                      {entry.predictions_count} pronostic{entry.predictions_count > 1 ? 's' : ''}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-bold text-[#C1322B]">
                      {entry.total_points}
                    </div>
                    <div className="text-xs text-white/50">points</div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
