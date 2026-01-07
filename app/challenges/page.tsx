'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trophy, Users, ArrowRight, Clock, AlertCircle, XCircle } from 'lucide-react';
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
  backfill_called?: boolean;
  backfill_matches_found?: number;
  backfill_matches_inserted?: number;
}

export default function ChallengesPage() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const [activeChallenge, setActiveChallenge] = useState<Challenge | null>(null);
  const [loading, setLoading] = useState(true);
  const [debugInfo, setDebugInfo] = useState<DebugInfo | null>(null);
  const [apiStatus, setApiStatus] = useState<'OK' | 'ERROR' | 'NO_MATCHES' | null>(null);
  const [backfilling, setBackfilling] = useState(false);

  useEffect(() => {
    if (!user) {
      router.push('/auth');
      return;
    }

    fetchActiveChallenge();
  }, [user]);

  const fetchActiveChallenge = async () => {
    try {
      const response = await fetch('/api/challenges/weekly');
      if (response.ok) {
        const data = await response.json();
        setActiveChallenge(data.challenge);
        setDebugInfo(data.debug);
        setApiStatus(data.debug?.api_status || null);
      } else {
        const errorData = await response.json();
        setDebugInfo(errorData.debug);
        setApiStatus(errorData.debug?.api_status || 'ERROR');
      }
    } catch (error) {
      console.error('Error fetching active challenge:', error);
      setApiStatus('ERROR');
    } finally {
      setLoading(false);
    }
  };

  const handleBackfill = async () => {
    setBackfilling(true);
    try {
      const response = await fetch('/api/challenges/backfill-current-week', {
        method: 'POST',
      });

      const data = await response.json();

      if (data.success) {
        setDebugInfo(prev => ({
          ...prev!,
          backfill_called: true,
          backfill_matches_found: data.debug.matches_fetched,
          backfill_matches_inserted: data.debug.matches_inserted,
        }));

        await fetchActiveChallenge();

        alert(`Backfill réussi ! ${data.debug.matches_fetched} matchs trouvés, ${data.debug.matches_inserted} insérés.`);
      } else {
        alert(`Erreur backfill: ${data.message}`);
      }
    } catch (error) {
      console.error('Backfill error:', error);
      alert('Erreur lors du backfill');
    } finally {
      setBackfilling(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#0D1117] via-[#161B22] to-[#0D1117] flex items-center justify-center">
        <div className="animate-pulse text-white/60">Chargement...</div>
      </div>
    );
  }

  const renderContent = () => {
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
      <div className="glassmorphism border border-[#30363D] rounded-2xl p-6 hover:border-[#C1322B]/30 transition-all group cursor-pointer">
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 mb-3">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-emerald-500 text-xs font-semibold">ACTIF</span>
            </div>
            <h2 className="text-xl font-bold text-white mb-2">
              {activeChallenge.name}
            </h2>
            <p className="text-white/60 text-sm line-clamp-2">
              {activeChallenge.description}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="text-center p-3 rounded-xl bg-white/5">
            <div className="flex items-center justify-center gap-1.5 mb-1">
              <Trophy size={16} className="text-amber-500" />
              <span className="text-xs text-white/50 font-medium">Cagnotte</span>
            </div>
            <div className="text-lg font-bold text-white">
              {activeChallenge.prize_pool} €
            </div>
          </div>

          <div className="text-center p-3 rounded-xl bg-white/5">
            <div className="flex items-center justify-center gap-1.5 mb-1">
              <Users size={16} className="text-blue-400" />
              <span className="text-xs text-white/50 font-medium">Joueurs</span>
            </div>
            <div className="text-lg font-bold text-white">
              {activeChallenge.participants_count || 0}
            </div>
          </div>

          <div className="text-center p-3 rounded-xl bg-white/5">
            <div className="flex items-center justify-center gap-1.5 mb-1">
              <span className="text-xs text-white/50 font-medium">Temps restant</span>
            </div>
            <div className="flex items-center justify-center">
              <ChallengeCountdown endDate={activeChallenge.end_date} compact />
            </div>
          </div>
        </div>

        {activeChallenge.matches_count !== undefined && (
          <div className="mb-4 p-3 rounded-xl bg-blue-500/10 border border-blue-500/20">
            <div className="text-center">
              <span className="text-blue-400 text-sm font-semibold">
                {activeChallenge.matches_count} matchs disponibles
              </span>
            </div>
          </div>
        )}

        <button
          onClick={() => router.push(`/challenges/${activeChallenge.id}`)}
          className="w-full py-3 bg-gradient-to-r from-[#C1322B] to-[#E63946] text-white font-bold rounded-xl hover:shadow-lg hover:shadow-[#C1322B]/20 transition-all active:scale-95 flex items-center justify-center gap-2 group-hover:gap-3"
        >
          <span>Voir le Challenge</span>
          <ArrowRight size={20} className="transition-all" />
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0D1117] via-[#161B22] to-[#0D1117] px-4 py-8 pb-32">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center">
            <Trophy size={24} className="text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Challenges</h1>
            <p className="text-white/60 text-sm">Compétition Premium</p>
          </div>
        </div>

        {renderContent()}

        <div className="mt-6 p-4 rounded-xl bg-blue-500/10 border border-blue-500/20">
          <p className="text-blue-400 text-sm">
            <span className="font-semibold">Mode indépendant:</span> Les Challenges utilisent leur propre système de points et sont séparés du jeu principal EazyBet.
          </p>
        </div>

        {process.env.NODE_ENV === 'development' && activeChallenge && (
          <div className="mt-6">
            <button
              onClick={handleBackfill}
              disabled={backfilling}
              className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 to-orange-600 text-white font-bold rounded-xl hover:shadow-lg hover:shadow-amber-500/20 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {backfilling ? 'Remplissage en cours...' : '✅ Remplir la semaine (Backfill)'}
            </button>
          </div>
        )}

        <ChallengeDebugPanel debugInfo={debugInfo} />
      </div>
    </div>
  );
}
