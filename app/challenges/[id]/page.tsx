'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ArrowLeft, Trophy, Info, Users, Calendar, Lock, RefreshCw } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { ChallengeCountdown } from '@/components/challenge-countdown';
import { ChallengeMatchCard } from '@/components/challenge-match-card';
import { ChallengeInfoTab } from '@/components/challenge-info-tab';
import { ChallengeFab } from '@/components/challenge-fab';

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

  const [activeTab, setActiveTab] = useState<TabType>('info');
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [matches, setMatches] = useState<ChallengeMatch[]>([]);
  const [userGrid, setUserGrid] = useState<UserGrid | null>(null);
  const [predictions, setPredictions] = useState<Record<string, Prediction>>({});
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasEntered, setHasEntered] = useState(false);
  const [isEntering, setIsEntering] = useState(false);
  const [isRefreshingLeaderboard, setIsRefreshingLeaderboard] = useState(false);

  const fetchLeaderboard = useCallback(async () => {
    if (!challengeId) return;

    setIsRefreshingLeaderboard(true);
    try {
      const { supabase } = await import('@/lib/supabase-client');

      const { data: leaderboardData } = await supabase
        .rpc('get_challenge_leaderboard', {
          p_challenge_id: challengeId,
        });

      if (leaderboardData) {
        setLeaderboard(leaderboardData);
      }
    } catch (error) {
      console.error('Error fetching leaderboard:', error);
    } finally {
      setIsRefreshingLeaderboard(false);
    }
  }, [challengeId]);

  useEffect(() => {
    if (!user) {
      router.push('/auth');
      return;
    }

    fetchChallengeData();
  }, [user, challengeId]);

  useEffect(() => {
    if (!hasEntered || activeTab !== 'leaderboard') return;

    const interval = setInterval(() => {
      fetchLeaderboard();
    }, 30000);

    return () => clearInterval(interval);
  }, [hasEntered, activeTab, fetchLeaderboard]);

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
          const { data: entryData } = await supabase
            .from('challenge_entries')
            .select('*')
            .eq('challenge_id', challengeId)
            .eq('user_id', profileData.id)
            .maybeSingle();

          if (entryData) {
            setHasEntered(true);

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

  const handleEnterChallenge = async () => {
    if (!user || hasEntered) return;

    setIsEntering(true);
    try {
      const { supabase } = await import('@/lib/supabase-client');

      await supabase.from('challenge_entries').insert({
        user_id: user.id,
        challenge_id: challengeId,
      });

      setHasEntered(true);
      await fetchChallengeData();
      setActiveTab('matches');
    } catch (error) {
      console.error('Error entering challenge:', error);
      alert('Erreur lors de l\'entrée dans le challenge');
    } finally {
      setIsEntering(false);
    }
  };

  const handleValidateMatch = async (matchId: string, homeScore: number, awayScore: number) => {
    if (!userGrid || !hasEntered) return;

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

      await fetchLeaderboard();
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
        {activeTab === 'info' && (
          <ChallengeInfoTab
            challenge={challenge}
            hasEntered={hasEntered}
            onEnter={handleEnterChallenge}
            isEntering={isEntering}
          />
        )}

        {activeTab === 'matches' && (
          <>
            {!hasEntered ? (
              <div className="glassmorphism border border-amber-500/30 bg-amber-500/5 rounded-2xl p-8 text-center">
                <Lock size={48} className="mx-auto mb-4 text-amber-500" />
                <h3 className="text-xl font-bold text-white mb-2">Challenge verrouillé</h3>
                <p className="text-white/70 text-sm mb-6">
                  Vous devez entrer dans le challenge pour accéder aux matchs et faire vos pronos.
                </p>
                <button
                  onClick={() => setActiveTab('info')}
                  className="px-6 py-3 bg-gradient-to-r from-[#C1322B] to-[#E63946] text-white font-bold rounded-xl hover:shadow-lg hover:shadow-[#C1322B]/30 transition-all active:scale-95"
                >
                  Voir les infos et entrer
                </button>
              </div>
            ) : (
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
          </>
        )}

        {activeTab === 'leaderboard' && (
          <>
            {!hasEntered ? (
              <div className="glassmorphism border border-amber-500/30 bg-amber-500/5 rounded-2xl p-8 text-center">
                <Lock size={48} className="mx-auto mb-4 text-amber-500" />
                <h3 className="text-xl font-bold text-white mb-2">Challenge verrouillé</h3>
                <p className="text-white/70 text-sm mb-6">
                  Entrez dans le challenge pour apparaître dans le classement.
                </p>
                <button
                  onClick={() => setActiveTab('info')}
                  className="px-6 py-3 bg-gradient-to-r from-[#C1322B] to-[#E63946] text-white font-bold rounded-xl hover:shadow-lg hover:shadow-[#C1322B]/30 transition-all active:scale-95"
                >
                  Voir les infos et entrer
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="text-white/60 text-sm">
                    {leaderboard.length} participant{leaderboard.length > 1 ? 's' : ''}
                  </div>
                  <button
                    onClick={fetchLeaderboard}
                    disabled={isRefreshingLeaderboard}
                    className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl transition-all active:scale-95 disabled:opacity-50"
                  >
                    <RefreshCw
                      size={16}
                      className={`text-white ${isRefreshingLeaderboard ? 'animate-spin' : ''}`}
                    />
                    <span className="text-white text-sm font-medium">Actualiser</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {leaderboard.length === 0 ? (
                    <div className="glassmorphism border border-[#30363D] rounded-2xl p-8 text-center">
                      <Users size={40} className="mx-auto mb-3 text-white/40" />
                      <div className="text-white/60 text-sm">
                        Aucun participant dans ce challenge
                      </div>
                    </div>
                  ) : (
                    leaderboard.map((entry) => {
                      const isCurrentUser = entry.user_id === user?.id;
                      return (
                        <div
                          key={entry.user_id}
                          className={`glassmorphism border rounded-2xl p-4 flex items-center gap-4 ${
                            isCurrentUser
                              ? 'border-[#C1322B]/50 bg-[#C1322B]/5 ring-2 ring-[#C1322B]/20'
                              : entry.rank <= 3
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
                            <div className="flex items-center gap-2">
                              <div className="font-bold text-white">{entry.username}</div>
                              {isCurrentUser && (
                                <span className="px-2 py-0.5 bg-[#C1322B]/20 border border-[#C1322B]/30 rounded text-[#C1322B] text-xs font-semibold">
                                  Vous
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-white/50">
                              {entry.predictions_count} pronostic{entry.predictions_count > 1 ? 's' : ''} validé{entry.predictions_count > 1 ? 's' : ''}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className={`text-xl font-bold ${entry.total_points > 0 ? 'text-[#C1322B]' : 'text-white/40'}`}>
                              {entry.total_points}
                            </div>
                            <div className="text-xs text-white/50">point{entry.total_points > 1 ? 's' : ''}</div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {hasEntered && (
        <ChallengeFab
          onNavigate={setActiveTab}
          predictionsCount={Object.values(predictions).filter((p) => p.is_validated).length}
          totalMatches={matches.length}
        />
      )}
    </div>
  );
}
