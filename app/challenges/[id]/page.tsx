'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ArrowLeft, Trophy, Info, Users, Calendar, Lock, RefreshCw, Radio, Crown, X, Star, Zap } from 'lucide-react';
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
  points_earned?: number;
  is_resolved?: boolean;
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
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [isPremium, setIsPremium] = useState(false);
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const realtimeChannelRef = useRef<any>(null);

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

    checkPremiumStatus();
    fetchChallengeData();
  }, [user, challengeId]);

  const checkPremiumStatus = async () => {
    if (!user) return;

    try {
      const { supabase } = await import('@/lib/supabase-client');
      const { data, error } = await supabase.rpc('is_user_premium', { uid: user.id });

      if (!error && data !== null) {
        setIsPremium(data);
      }
    } catch (error) {
      console.error('Error checking premium status:', error);
    }
  };

  useEffect(() => {
    if (!hasEntered || activeTab !== 'leaderboard') return;

    const interval = setInterval(() => {
      fetchLeaderboard();
    }, 30000);

    return () => clearInterval(interval);
  }, [hasEntered, activeTab, fetchLeaderboard]);

  useEffect(() => {
    if (!challengeId) return;

    const setupRealtimeSubscription = async () => {
      const { supabase } = await import('@/lib/supabase-client');

      if (realtimeChannelRef.current) {
        await supabase.removeChannel(realtimeChannelRef.current);
      }

      const channel = supabase
        .channel(`challenge-${challengeId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'challenge_entries',
            filter: `challenge_id=eq.${challengeId}`,
          },
          (payload) => {
            console.log('[Realtime] Challenge entries updated:', payload);
            fetchLeaderboard();
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'challenge_grids',
            filter: `challenge_id=eq.${challengeId}`,
          },
          (payload) => {
            console.log('[Realtime] Challenge grids updated:', payload);
            fetchLeaderboard();
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'challenge_predictions',
          },
          (payload) => {
            console.log('[Realtime] Challenge predictions updated:', payload);
            if (userGrid && payload.new && (payload.new as any).grid_id === userGrid.id) {
              fetchChallengeData();
            }
          }
        )
        .subscribe((status) => {
          console.log('[Realtime] Subscription status:', status);
          if (status === 'SUBSCRIBED') {
            setIsLiveConnected(true);
          } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
            setIsLiveConnected(false);
          }
        });

      realtimeChannelRef.current = channel;
    };

    setupRealtimeSubscription();

    return () => {
      const cleanup = async () => {
        if (realtimeChannelRef.current) {
          const { supabase } = await import('@/lib/supabase-client');
          await supabase.removeChannel(realtimeChannelRef.current);
          realtimeChannelRef.current = null;
          setIsLiveConnected(false);
        }
      };
      cleanup();
    };
  }, [challengeId, userGrid, fetchLeaderboard]);

  const fetchChallengeData = async () => {
    try {
      console.log('[Challenge Detail] Fetching data for challenge:', challengeId);
      const { supabase } = await import('@/lib/supabase-client');

      const { data: challengeData, error: challengeError } = await supabase
        .from('challenges')
        .select('*')
        .eq('id', challengeId)
        .maybeSingle();

      if (challengeError) {
        console.error('[Challenge Detail] Error fetching challenge:', challengeError);
      }

      if (challengeData) {
        console.log('[Challenge Detail] Challenge found:', challengeData.name);
        setChallenge(challengeData);
      } else {
        console.warn('[Challenge Detail] No challenge found with ID:', challengeId);
      }

      console.log('[Challenge Detail] Fetching challenge matches...');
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

      if (matchesError) {
        console.error('[Challenge Detail] Error fetching matches:', matchesError);
      } else {
        console.log('[Challenge Detail] Fetched matches:', challengeMatches?.length || 0, 'matches');
        if (challengeMatches && challengeMatches.length > 0) {
          console.log('[Challenge Detail] First match:', challengeMatches[0]);
        }
      }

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
                    points_earned: pred.points_earned,
                    is_resolved: pred.is_resolved,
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

    if (!isPremium) {
      setShowPremiumModal(true);
      return;
    }

    setIsEntering(true);
    try {
      const { supabase } = await import('@/lib/supabase-client');

      const { error } = await supabase.from('challenge_entries').insert({
        user_id: user.id,
        challenge_id: challengeId,
      });

      if (error) {
        if (error.message.includes('Premium requis')) {
          setShowPremiumModal(true);
        } else {
          alert('Erreur lors de l\'entrée dans le challenge: ' + error.message);
        }
        return;
      }

      setHasEntered(true);
      await fetchChallengeData();
      await fetchLeaderboard();
      setActiveTab('matches');
    } catch (error: any) {
      console.error('Error entering challenge:', error);
      if (error?.message?.includes('Premium requis')) {
        setShowPremiumModal(true);
      } else {
        alert('Erreur lors de l\'entrée dans le challenge');
      }
    } finally {
      setIsEntering(false);
    }
  };

  const handleValidateMatch = async (matchId: string, homeScore: number, awayScore: number) => {
    if (!userGrid || !hasEntered) return;

    try {
      const { supabase } = await import('@/lib/supabase-client');

      // Check if match has started
      const challengeMatch = matches.find(m => m.id === matchId);
      if (challengeMatch) {
        const kickoff = new Date(challengeMatch.match.match_date);
        const now = new Date();
        if (now >= kickoff) {
          alert('Pronostic fermé : le match a déjà commencé');
          return;
        }
      }

      const { error } = await supabase
        .from('challenge_predictions')
        .upsert({
          grid_id: userGrid.id,
          challenge_match_id: matchId,
          predicted_home_score: homeScore,
          predicted_away_score: awayScore,
          is_validated: true,
          validated_at: new Date().toISOString(),
        });

      if (error) {
        console.error('Error validating match:', error);
        alert(error.message || 'Erreur lors de la validation du pronostic');
        return;
      }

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
            isPremium={isPremium}
            onPremiumRequired={() => setShowPremiumModal(true)}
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
              <div className="relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 via-purple-500/5 to-red-500/5 rounded-3xl blur-xl" />
                <div className="relative glassmorphism border border-amber-500/30 bg-amber-500/5 rounded-3xl p-8 text-center">
                  <Lock size={48} className="mx-auto mb-4 text-amber-400" />
                  <h3 className="text-xl font-bold text-white mb-2">Classement Verrouillé</h3>
                  <p className="text-white/70 text-sm mb-6 leading-relaxed">
                    Entre dans le challenge pour apparaître au classement et commencer à gagner des points
                  </p>
                  <button
                    onClick={() => setActiveTab('info')}
                    className="px-8 py-4 bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white font-bold rounded-xl hover:shadow-2xl hover:shadow-amber-500/30 transition-all active:scale-95 group relative overflow-hidden"
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
                    <span className="relative">Voir les infos et entrer</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <Trophy size={20} className="text-amber-400" />
                      <span className="text-white font-bold text-lg">
                        {leaderboard.length} participant{leaderboard.length > 1 ? 's' : ''}
                      </span>
                    </div>
                    {isLiveConnected && (
                      <div className="flex items-center gap-1.5 px-2.5 py-1 bg-gradient-to-r from-emerald-500/20 to-green-500/20 border border-emerald-500/30 rounded-lg">
                        <Radio size={12} className="text-emerald-400 animate-pulse" />
                        <span className="text-emerald-400 text-xs font-bold">LIVE</span>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={fetchLeaderboard}
                    disabled={isRefreshingLeaderboard}
                    className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-500/20 to-blue-500/20 hover:from-purple-500/30 hover:to-blue-500/30 border border-purple-500/30 rounded-xl transition-all active:scale-95 disabled:opacity-50"
                  >
                    <RefreshCw
                      size={16}
                      className={`text-purple-400 ${isRefreshingLeaderboard ? 'animate-spin' : ''}`}
                    />
                    <span className="text-purple-400 text-sm font-medium">Actualiser</span>
                  </button>
                </div>

                {leaderboard.length === 0 ? (
                  <div className="glassmorphism border border-white/10 rounded-2xl p-8 text-center">
                    <Users size={40} className="mx-auto mb-3 text-white/40" />
                    <div className="text-white/60 text-sm">
                      Aucun participant dans ce challenge
                    </div>
                  </div>
                ) : (
                  <>
                    {leaderboard.slice(0, 3).length > 0 && (
                      <div className="relative overflow-hidden mb-8">
                        <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 via-purple-500/5 to-transparent rounded-3xl blur-xl" />
                        <div className="relative glassmorphism border border-amber-500/30 rounded-3xl p-6">
                          <div className="text-center mb-6">
                            <div className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-500/20 to-orange-500/20 rounded-full border border-amber-500/30">
                              <Trophy size={20} className="text-amber-400" />
                              <span className="text-amber-400 font-bold text-sm">TOP 3</span>
                            </div>
                          </div>

                          <div className="flex items-end justify-center gap-4 mb-4">
                            {leaderboard[1] && (
                              <div className="flex-1 max-w-[120px]">
                                <div className="relative">
                                  <div className="absolute inset-0 bg-gradient-to-br from-gray-300/10 to-gray-500/10 rounded-2xl blur-lg" />
                                  <div className="relative glassmorphism border border-gray-400/30 rounded-2xl p-4 text-center bg-gradient-to-br from-gray-300/10 to-gray-500/10">
                                    <div className="w-16 h-16 mx-auto mb-3 rounded-xl bg-gradient-to-br from-gray-300 to-gray-500 flex items-center justify-center shadow-lg shadow-gray-500/30">
                                      <span className="text-white font-black text-2xl">2</span>
                                    </div>
                                    <div className="font-bold text-white text-sm mb-1 truncate">{leaderboard[1].username}</div>
                                    <div className="text-gray-300 font-black text-xl">{leaderboard[1].total_points}</div>
                                    <div className="text-gray-400 text-xs">pts</div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {leaderboard[0] && (
                              <div className="flex-1 max-w-[140px]">
                                <div className="relative -mt-6">
                                  <div className="absolute inset-0 bg-gradient-to-br from-amber-400/20 to-yellow-500/20 rounded-2xl blur-lg" />
                                  <div className="relative glassmorphism border-2 border-amber-400/50 rounded-2xl p-5 text-center bg-gradient-to-br from-amber-500/10 to-yellow-500/10">
                                    <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                                      <Trophy size={24} className="text-amber-400" />
                                    </div>
                                    <div className="w-20 h-20 mx-auto mb-3 rounded-xl bg-gradient-to-br from-amber-400 to-yellow-600 flex items-center justify-center shadow-2xl shadow-amber-500/50">
                                      <span className="text-white font-black text-3xl">1</span>
                                    </div>
                                    <div className="font-black text-white text-base mb-1 truncate">{leaderboard[0].username}</div>
                                    <div className="text-amber-400 font-black text-2xl">{leaderboard[0].total_points}</div>
                                    <div className="text-amber-400 text-xs font-bold">points</div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {leaderboard[2] && (
                              <div className="flex-1 max-w-[120px]">
                                <div className="relative">
                                  <div className="absolute inset-0 bg-gradient-to-br from-orange-400/10 to-orange-600/10 rounded-2xl blur-lg" />
                                  <div className="relative glassmorphism border border-orange-400/30 rounded-2xl p-4 text-center bg-gradient-to-br from-orange-400/10 to-orange-600/10">
                                    <div className="w-16 h-16 mx-auto mb-3 rounded-xl bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center shadow-lg shadow-orange-500/30">
                                      <span className="text-white font-black text-2xl">3</span>
                                    </div>
                                    <div className="font-bold text-white text-sm mb-1 truncate">{leaderboard[2].username}</div>
                                    <div className="text-orange-400 font-black text-xl">{leaderboard[2].total_points}</div>
                                    <div className="text-orange-400 text-xs">pts</div>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {leaderboard.length > 3 && (
                      <div className="space-y-3">
                        <div className="text-white/60 text-sm font-semibold px-2">Autres participants</div>
                        {leaderboard.slice(3).map((entry) => {
                          const isCurrentUser = entry.user_id === user?.id;
                          return (
                            <div
                              key={entry.user_id}
                              className={`glassmorphism border rounded-2xl p-4 flex items-center gap-4 transition-all ${
                                isCurrentUser
                                  ? 'border-purple-500/50 bg-gradient-to-r from-purple-500/10 to-purple-500/5 ring-2 ring-purple-500/20'
                                  : 'border-white/10 hover:border-white/20'
                              }`}
                            >
                              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-white/10 to-white/5 flex items-center justify-center border border-white/10">
                                <span className="text-white/60 font-bold text-lg">{entry.rank}</span>
                              </div>
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <div className="font-bold text-white">{entry.username}</div>
                                  {isCurrentUser && (
                                    <span className="px-2 py-0.5 bg-purple-500/20 border border-purple-500/30 rounded text-purple-400 text-xs font-semibold">
                                      Toi
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-white/50">
                                  {entry.predictions_count} prono{entry.predictions_count > 1 ? 's' : ''} validé{entry.predictions_count > 1 ? 's' : ''}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className={`text-2xl font-black ${entry.total_points > 0 ? 'text-purple-400' : 'text-white/30'}`}>
                                  {entry.total_points}
                                </div>
                                <div className="text-xs text-white/50">pts</div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {leaderboard.length <= 3 && leaderboard.find(e => e.user_id === user?.id) && (
                      <div className="p-4 bg-gradient-to-r from-purple-500/10 to-blue-500/10 border border-purple-500/30 rounded-xl text-center">
                        <p className="text-purple-400 text-sm font-medium">
                          Continue à valider tes pronostics pour grimper au classement !
                        </p>
                      </div>
                    )}
                  </>
                )}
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

      {showPremiumModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="relative w-full max-w-md">
            <div className="absolute inset-0 bg-gradient-to-br from-amber-500/20 via-purple-500/20 to-red-500/20 rounded-3xl blur-xl" />
            <div className="relative glassmorphism border-2 border-amber-500/50 rounded-3xl p-8">
              <button
                onClick={() => setShowPremiumModal(false)}
                className="absolute top-4 right-4 w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center transition-all"
              >
                <X size={20} className="text-white" />
              </button>

              <div className="text-center">
                <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center shadow-2xl shadow-amber-500/50">
                  <Crown size={40} className="text-white" />
                </div>

                <h2 className="text-3xl font-black text-white mb-3">
                  Premium Requis
                </h2>
                <p className="text-white/70 text-base mb-8 leading-relaxed">
                  Les challenges hebdomadaires sont une fonctionnalité exclusive réservée aux membres Premium. Passez Premium pour débloquer cette fonctionnalité et bien plus encore.
                </p>

                <div className="space-y-3 mb-8">
                  <div className="flex items-center gap-3 p-4 bg-gradient-to-r from-amber-500/10 to-orange-500/10 border border-amber-500/30 rounded-xl">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center flex-shrink-0">
                      <Trophy size={20} className="text-white" />
                    </div>
                    <div className="text-left">
                      <div className="text-white font-bold text-sm">Challenges exclusifs</div>
                      <div className="text-white/60 text-xs">Participez aux challenges hebdomadaires</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 p-4 bg-gradient-to-r from-purple-500/10 to-blue-500/10 border border-purple-500/30 rounded-xl">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-400 to-blue-600 flex items-center justify-center flex-shrink-0">
                      <Star size={20} className="text-white" />
                    </div>
                    <div className="text-left">
                      <div className="text-white font-bold text-sm">Récompenses premium</div>
                      <div className="text-white/60 text-xs">Gagnez des cagnottes exclusives</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 p-4 bg-gradient-to-r from-emerald-500/10 to-green-500/10 border border-emerald-500/30 rounded-xl">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-emerald-400 to-green-600 flex items-center justify-center flex-shrink-0">
                      <Zap size={20} className="text-white" />
                    </div>
                    <div className="text-left">
                      <div className="text-white font-bold text-sm">Fonctionnalités avancées</div>
                      <div className="text-white/60 text-xs">Accès à tous les modes de jeu</div>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setShowPremiumModal(false);
                    router.push('/profil');
                  }}
                  className="w-full py-4 bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white font-bold text-lg rounded-xl hover:shadow-2xl hover:shadow-amber-500/50 transition-all active:scale-95 flex items-center justify-center gap-2 group relative overflow-hidden"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
                  <Crown size={24} className="relative" />
                  <span className="relative">Passer Premium</span>
                </button>

                <button
                  onClick={() => setShowPremiumModal(false)}
                  className="mt-3 text-white/50 hover:text-white text-sm transition-colors"
                >
                  Peut-être plus tard
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
