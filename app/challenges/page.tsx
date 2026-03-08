'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Trophy, Users, ArrowRight, Clock, CircleAlert as AlertCircle, Circle as XCircle, Crown, Flame, Target, Zap } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { ChallengeCountdown } from '@/components/challenge-countdown';
import { ChallengeDebugPanel } from '@/components/challenge-debug-panel';

interface Challenge {
  id: string;
  name: string;
  description: string;
  sport: string;
  start_date: string;
  end_date: string;
  prize_pool: number;
  status: string;
  participants_count: number;
  matches_count?: number;
}

interface DebugInfo {
  api_status: 'OK' | 'ERROR' | 'NO_MATCHES';
  week_start: string;
  week_end: string;
  leagues_selected: string[];
  odds_api_request_count: number;
  matches_found_count: number;
  challenge_created: boolean;
  last_error_message: string | null;
  response_time_ms: number;
  challenge_found: boolean;
  challenge_id: string | null;
  challenge_matches_count: number;
  api_called: boolean;
  matches_from_api: number;
  matches_linked_to_challenge: number;
}

export default function ChallengesPage() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const [activeChallenge, setActiveChallenge] = useState<Challenge | null>(null);
  const [loading, setLoading] = useState(true);
  const [debugInfo, setDebugInfo] = useState<DebugInfo | null>(null);
  const [apiStatus, setApiStatus] = useState<'OK' | 'ERROR' | 'NO_MATCHES' | null>(null);
  const [participantsCount, setParticipantsCount] = useState<number>(0);
  const realtimeChannelRef = useRef<any>(null);

  useEffect(() => {
    if (!user) {
      router.push('/auth');
      return;
    }

    fetchActiveChallenge();
  }, [user]);

  // Realtime subscription for participants count updates
  useEffect(() => {
    if (!activeChallenge?.id) return;

    const setupRealtimeSubscription = async () => {
      const { supabase } = await import('@/lib/supabase-client');

      if (realtimeChannelRef.current) {
        await supabase.removeChannel(realtimeChannelRef.current);
      }

      console.log('[Challenges Page] Setting up realtime subscription for participants...');

      const channel = supabase
        .channel(`challenge-participants-${activeChallenge.id}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'challenge_entries',
            filter: `challenge_id=eq.${activeChallenge.id}`,
          },
          (payload) => {
            console.log('[Challenges Page] New participant joined:', payload);
            // Increment participants count
            setParticipantsCount((prev) => prev + 1);
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'DELETE',
            schema: 'public',
            table: 'challenge_entries',
            filter: `challenge_id=eq.${activeChallenge.id}`,
          },
          (payload) => {
            console.log('[Challenges Page] Participant left:', payload);
            // Decrement participants count
            setParticipantsCount((prev) => Math.max(0, prev - 1));
          }
        )
        .subscribe((status) => {
          console.log('[Challenges Page] Participants subscription status:', status);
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
        }
      };
      cleanup();
    };
  }, [activeChallenge?.id]);

  const fetchActiveChallenge = async () => {
    try {
      console.log('[Challenges Page] Fetching active challenge...');
      const response = await fetch('/api/challenges/weekly', {
        cache: 'no-store',
      });

      console.log('[Challenges Page] Response status:', response.status);

      if (response.ok) {
        const data = await response.json();
        console.log('[Challenges Page] Data received:', data);
        setActiveChallenge(data.challenge);
        setDebugInfo(data.debug);
        setApiStatus(data.debug?.api_status || null);
        // Initialize participants count from API
        if (data.challenge?.participants_count !== undefined) {
          setParticipantsCount(data.challenge.participants_count);
        }
      } else {
        console.error('[Challenges Page] Response not ok:', response.status);
        try {
          const errorData = await response.json();
          console.error('[Challenges Page] Error data:', errorData);
          setDebugInfo(errorData.debug);
          setApiStatus(errorData.debug?.api_status || 'ERROR');
        } catch (jsonError) {
          console.error('[Challenges Page] Failed to parse error response:', jsonError);
          setApiStatus('ERROR');
          setDebugInfo({
            api_status: 'ERROR',
            week_start: '',
            week_end: '',
            leagues_selected: [],
            odds_api_request_count: 0,
            matches_found_count: 0,
            challenge_created: false,
            last_error_message: `Server error: ${response.status} ${response.statusText}`,
            response_time_ms: 0,
            challenge_found: false,
            challenge_id: null,
            challenge_matches_count: 0,
            api_called: false,
            matches_from_api: 0,
            matches_linked_to_challenge: 0,
          });
        }
      }
    } catch (error: any) {
      console.error('[Challenges Page] Fetch error:', error);
      setApiStatus('ERROR');
      setDebugInfo({
        api_status: 'ERROR',
        week_start: '',
        week_end: '',
        leagues_selected: [],
        odds_api_request_count: 0,
        matches_found_count: 0,
        challenge_created: false,
        last_error_message: `Network error: ${error.message || 'Failed to connect to server'}`,
        response_time_ms: 0,
        challenge_found: false,
        challenge_id: null,
        challenge_matches_count: 0,
        api_called: false,
        matches_from_api: 0,
        matches_linked_to_challenge: 0,
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#0D1117] via-[#161B22] to-[#0D1117] flex items-center justify-center">
        <div className="animate-pulse text-white/60">Chargement...</div>
      </div>
    );
  }

  const isPremium = () => {
    if (!profile) return false;

    // Check is_premium flag or premium_until date
    if (profile.is_premium) {
      // If premium_until is null, it's lifetime premium
      if (!profile.premium_until) return true;
      // If premium_until exists, check if it's in the future
      return new Date(profile.premium_until) > new Date();
    }

    // Check if premium_until is set and in the future (even if is_premium is false)
    if (profile.premium_until) {
      return new Date(profile.premium_until) > new Date();
    }

    return false;
  };

  const renderContent = () => {
    // Show premium paywall first if user is not premium
    if (!isPremium()) {
      return (
        <div className="space-y-6">
          {activeChallenge && (
            <div className="relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-amber-500/10 via-yellow-500/10 to-orange-500/10 rounded-3xl blur-xl" />

              <div className="relative glassmorphism border border-amber-500/30 rounded-3xl p-8">
                <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-br from-amber-500/10 via-purple-500/10 to-transparent rounded-full blur-3xl" />

                <div className="relative">
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center shadow-lg shadow-amber-500/30">
                        <Flame size={24} className="text-white" />
                      </div>
                      <div>
                        <div className="text-amber-400 text-xs font-bold uppercase tracking-wide">Challenge de la semaine</div>
                        <div className="text-white font-bold text-lg">{activeChallenge.name}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30">
                      <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-emerald-400 text-xs font-semibold">EN COURS</span>
                    </div>
                  </div>

                  <div className="mb-6 p-6 rounded-2xl bg-gradient-to-br from-amber-500/10 via-yellow-500/10 to-orange-500/10 border border-amber-500/30 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/20 rounded-full blur-2xl" />
                    <div className="relative">
                      <div className="flex items-center justify-center gap-2 mb-3">
                        <Trophy size={24} className="text-amber-400" />
                        <span className="text-amber-400 text-sm font-bold uppercase tracking-wider">Cagnotte hebdomadaire</span>
                      </div>
                      <div className="text-center">
                        <div className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-400 mb-2">
                          {activeChallenge.prize_pool} $EZBC
                        </div>
                        <p className="text-white/60 text-xs">
                          À remporter pour les meilleurs pronostiqueurs
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 mb-6">
                    <div className="text-center p-4 rounded-xl bg-white/5 border border-white/10">
                      <div className="flex items-center justify-center gap-1.5 mb-2">
                        <Users size={16} className="text-blue-400" />
                        <span className="text-xs text-white/50 font-medium">Participants</span>
                      </div>
                      <div className="text-xl font-bold text-white">
                        {participantsCount}
                      </div>
                    </div>

                    <div className="text-center p-4 rounded-xl bg-white/5 border border-white/10">
                      <div className="flex items-center justify-center gap-1.5 mb-2">
                        <Target size={16} className="text-purple-400" />
                        <span className="text-xs text-white/50 font-medium">Matchs</span>
                      </div>
                      <div className="text-xl font-bold text-white">
                        {activeChallenge.matches_count || 0}
                      </div>
                    </div>

                    <div className="text-center p-4 rounded-xl bg-white/5 border border-white/10">
                      <div className="flex items-center justify-center gap-1.5 mb-2">
                        <Clock size={16} className="text-red-400" />
                        <span className="text-xs text-white/50 font-medium">Fin dans</span>
                      </div>
                      <div className="flex items-center justify-center">
                        <ChallengeCountdown endDate={activeChallenge.end_date} compact />
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-gradient-to-r from-amber-500/10 to-orange-500/10 border border-amber-500/30 rounded-xl text-center">
                    <p className="text-white/80 text-sm font-medium">
                      Rejoins le challenge et tente de remporter la cagnotte !
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-amber-500/10 via-purple-500/10 to-red-500/10 rounded-3xl blur-xl" />

            <div className="relative glassmorphism border-2 border-amber-500/50 rounded-3xl p-10 text-center bg-gradient-to-br from-amber-500/5 via-orange-500/5 to-red-500/5">
              <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-amber-500/10 via-purple-500/10 to-transparent rounded-full blur-3xl" />

              <div className="relative">
                <div className="w-24 h-24 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center shadow-2xl shadow-amber-500/30">
                  <Crown size={48} className="text-white" />
                </div>

                <h2 className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-orange-400 to-red-400 mb-3">
                  Premium Requis
                </h2>

                <p className="text-white/80 text-base mb-6 leading-relaxed max-w-md mx-auto">
                  Le mode Challenges est réservé aux membres Premium. Débloquez l'accès aux compétitions d'élite et participez pour remporter la cagnotte.
                </p>

                <div className="mb-8 p-6 rounded-2xl bg-gradient-to-br from-purple-500/10 via-blue-500/10 to-purple-500/10 border border-purple-500/30">
                  <div className="space-y-3 text-left max-w-sm mx-auto">
                    <div className="flex items-start gap-3">
                      <Trophy size={20} className="text-amber-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-white font-semibold text-sm">Challenges hebdomadaires exclusifs</p>
                        <p className="text-white/60 text-xs">Compétition d'élite avec cagnotte à gagner</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <Target size={20} className="text-purple-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-white font-semibold text-sm">Classement en temps réel</p>
                        <p className="text-white/60 text-xs">Suivi instantané de ta progression</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <Zap size={20} className="text-orange-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-white font-semibold text-sm">Récompenses premium</p>
                        <p className="text-white/60 text-xs">Gagne des prix en cash chaque semaine</p>
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => router.push('/profil')}
                  className="px-12 py-5 bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white font-bold text-lg rounded-xl hover:shadow-2xl hover:shadow-amber-500/40 transition-all active:scale-95 group relative overflow-hidden inline-flex items-center gap-3"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
                  <Crown size={24} className="relative" />
                  <span className="relative">Devenir Premium</span>
                  <ArrowRight size={20} className="relative transition-all group-hover:translate-x-1" />
                </button>

                <p className="text-white/40 text-xs mt-6">
                  Rejoins l'élite des pronostiqueurs EazyBet
                </p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (apiStatus === 'ERROR') {
      return (
        <div className="glassmorphism border border-red-500/30 rounded-2xl p-8 text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-red-500/10 flex items-center justify-center">
            <XCircle size={28} className="text-red-500" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">
            Erreur Technique
          </h2>
          <p className="text-white/60 text-sm">
            {debugInfo?.last_error_message || 'Une erreur est survenue lors de la récupération du challenge.'}
          </p>
        </div>
      );
    }

    if (apiStatus === 'NO_MATCHES') {
      return (
        <div className="glassmorphism border border-amber-500/30 rounded-2xl p-8 text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-amber-500/10 flex items-center justify-center">
            <AlertCircle size={28} className="text-amber-500" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">
            Aucun Match Disponible
          </h2>
          <p className="text-white/60 text-sm">
            Aucun match n'est disponible pour créer un challenge cette semaine. Revenez plus tard!
          </p>
        </div>
      );
    }

    if (!activeChallenge) {
      return (
        <div className="glassmorphism border border-[#30363D] rounded-2xl p-8 text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-white/5 flex items-center justify-center">
            <Clock size={28} className="text-white/40" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">
            Aucun Challenge Actif
          </h2>
          <p className="text-white/60 text-sm">
            Le prochain challenge sera bientôt disponible. Restez connecté!
          </p>
        </div>
      );
    }

    return (
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 via-purple-500/5 to-red-500/5 rounded-3xl blur-xl" />

        <div className="relative glassmorphism border border-amber-500/30 rounded-3xl p-8 hover:border-amber-500/50 transition-all group shadow-2xl">
          <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-amber-500/10 via-purple-500/10 to-transparent rounded-full blur-3xl" />

          <div className="relative">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center shadow-lg shadow-amber-500/30">
                  <Crown size={24} className="text-white" />
                </div>
                <div>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gradient-to-r from-amber-500/20 to-purple-500/20 border border-amber-500/30 mb-2">
                    <Crown size={12} className="text-amber-400" />
                    <span className="text-amber-400 text-xs font-bold tracking-wide">MODE PREMIUM</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-emerald-400 text-xs font-semibold">EN COURS</span>
              </div>
            </div>

            <div className="mb-6">
              <div className="flex items-center gap-2 mb-2">
                <Flame size={20} className="text-orange-500" />
                <h2 className="text-2xl font-bold text-white">
                  {activeChallenge.name}
                </h2>
              </div>
              <p className="text-white/70 text-sm leading-relaxed">
                Pronostique les matchs de la semaine et grimpe au classement pour remporter la cagnotte
              </p>
            </div>

            <div className="mb-6 p-6 rounded-2xl bg-gradient-to-br from-amber-500/10 via-yellow-500/10 to-orange-500/10 border border-amber-500/30 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/20 rounded-full blur-2xl" />
              <div className="relative">
                <div className="flex items-center justify-center gap-2 mb-3">
                  <Trophy size={24} className="text-amber-400" />
                  <span className="text-amber-400 text-sm font-bold uppercase tracking-wider">Cagnotte à gagner</span>
                </div>
                <div className="text-center">
                  <div className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-400 mb-2">
                    {activeChallenge.prize_pool} $EZBC
                  </div>
                  <p className="text-white/60 text-xs">
                    Plus tu montes au classement, plus ta récompense est élevée
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 mb-6">
              <div className="text-center p-4 rounded-xl bg-white/5 border border-white/10">
                <div className="flex items-center justify-center gap-1.5 mb-2">
                  <Users size={16} className="text-blue-400" />
                  <span className="text-xs text-white/50 font-medium">Participants</span>
                </div>
                <div className="text-xl font-bold text-white">
                  {participantsCount}
                </div>
              </div>

              <div className="text-center p-4 rounded-xl bg-white/5 border border-white/10">
                <div className="flex items-center justify-center gap-1.5 mb-2">
                  <Target size={16} className="text-purple-400" />
                  <span className="text-xs text-white/50 font-medium">Matchs</span>
                </div>
                <div className="text-xl font-bold text-white">
                  {activeChallenge.matches_count || 0}
                </div>
              </div>

              <div className="text-center p-4 rounded-xl bg-white/5 border border-white/10">
                <div className="flex items-center justify-center gap-1.5 mb-2">
                  <Clock size={16} className="text-red-400" />
                  <span className="text-xs text-white/50 font-medium">Fin dans</span>
                </div>
                <div className="flex items-center justify-center">
                  <ChallengeCountdown endDate={activeChallenge.end_date} compact />
                </div>
              </div>
            </div>

            <button
              onClick={() => router.push(`/challenges/${activeChallenge.id}`)}
              className="w-full py-4 bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white font-bold text-lg rounded-xl hover:shadow-2xl hover:shadow-amber-500/30 transition-all active:scale-95 flex items-center justify-center gap-3 group relative overflow-hidden"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
              <Zap size={20} className="relative" />
              <span className="relative">Voir le Challenge</span>
              <ArrowRight size={20} className="relative transition-all group-hover:translate-x-1" />
            </button>

            <p className="text-center text-white/40 text-xs mt-4">
              Rejoins l'élite et démontre tes compétences
            </p>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0D1117] via-[#161B22] to-[#0D1117] px-4 py-8 pb-32">
      <div className="max-w-2xl mx-auto">
        <div className="relative mb-10">
          <div className="absolute inset-0 bg-gradient-to-r from-amber-500/10 via-purple-500/10 to-red-500/10 rounded-2xl blur-xl" />
          <div className="relative flex items-center gap-4 p-6 glassmorphism border border-amber-500/30 rounded-2xl">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-red-600 flex items-center justify-center shadow-lg shadow-amber-500/30">
              <Crown size={32} className="text-white" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <h1 className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-orange-400 to-red-400">
                  Challenges
                </h1>
                <div className="px-2 py-0.5 rounded bg-gradient-to-r from-amber-500/20 to-purple-500/20 border border-amber-500/30">
                  <span className="text-amber-400 text-xs font-bold">PREMIUM</span>
                </div>
              </div>
              <p className="text-white/70 text-sm">
                Rejoins la compétition d'élite et prouve ton talent
              </p>
            </div>
          </div>
        </div>

        {renderContent()}

        <div className="mt-8 p-5 rounded-2xl bg-gradient-to-r from-purple-500/10 via-blue-500/10 to-purple-500/10 border border-purple-500/30">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-purple-500/20 flex items-center justify-center flex-shrink-0">
              <Zap size={20} className="text-purple-400" />
            </div>
            <div>
              <p className="text-purple-400 text-sm font-semibold mb-1">
                Mode 100% indépendant
              </p>
              <p className="text-white/60 text-xs leading-relaxed">
                Les Challenges utilisent leur propre système de points et récompenses, totalement séparé du jeu principal. Tes jetons et diamants ne sont pas affectés.
              </p>
            </div>
          </div>
        </div>

        <ChallengeDebugPanel debugInfo={debugInfo} />
      </div>
    </div>
  );
}
