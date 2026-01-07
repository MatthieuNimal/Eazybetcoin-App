'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Trophy, Users, Clock, ArrowRight } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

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
}

export default function ChallengesPage() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const [activeChallenge, setActiveChallenge] = useState<Challenge | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeRemaining, setTimeRemaining] = useState('');

  useEffect(() => {
    if (!user) {
      router.push('/auth');
      return;
    }

    fetchActiveChallenge();
  }, [user]);

  useEffect(() => {
    if (!activeChallenge) return;

    const updateTimeRemaining = () => {
      const now = new Date();
      const end = new Date(activeChallenge.end_date);
      const diff = end.getTime() - now.getTime();

      if (diff <= 0) {
        setTimeRemaining('Terminé');
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

      if (days > 0) {
        setTimeRemaining(`Se termine dans ${days}j ${hours}h`);
      } else {
        setTimeRemaining(`Se termine dans ${hours}h`);
      }
    };

    updateTimeRemaining();
    const interval = setInterval(updateTimeRemaining, 60000);

    return () => clearInterval(interval);
  }, [activeChallenge]);

  const fetchActiveChallenge = async () => {
    try {
      const { supabase } = await import('@/lib/supabase-client');

      const { data: activeChallenge, error } = await supabase
        .from('challenges')
        .select('*')
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        console.error('Error fetching active challenge:', error);
        return;
      }

      if (!activeChallenge) {
        setActiveChallenge(null);
        return;
      }

      const { data: gridsCount } = await supabase
        .from('challenge_grids')
        .select('id', { count: 'exact' })
        .eq('challenge_id', activeChallenge.id);

      const participants_count = gridsCount?.length || 0;

      setActiveChallenge({
        ...activeChallenge,
        participants_count,
      });
    } catch (error) {
      console.error('Error fetching active challenge:', error);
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

  if (!profile?.is_premium) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#0D1117] via-[#161B22] to-[#0D1117] px-4 py-8">
        <div className="max-w-2xl mx-auto mt-20">
          <div className="glassmorphism border border-[#30363D] rounded-2xl p-8 text-center">
            <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center">
              <Lock size={36} className="text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white mb-3">
              Mode Challenges Premium
            </h1>
            <p className="text-white/60 mb-6">
              Les Challenges sont réservés aux membres Premium. Participez à des compétitions exclusives avec des cagnottes en euros.
            </p>
            <div className="space-y-3 mb-8">
              <div className="flex items-center gap-3 text-left">
                <Trophy className="text-amber-500 flex-shrink-0" size={20} />
                <span className="text-white/80 text-sm">Cagnottes en argent réel</span>
              </div>
              <div className="flex items-center gap-3 text-left">
                <Users className="text-amber-500 flex-shrink-0" size={20} />
                <span className="text-white/80 text-sm">Compétition entre Premium</span>
              </div>
              <div className="flex items-center gap-3 text-left">
                <Clock className="text-amber-500 flex-shrink-0" size={20} />
                <span className="text-white/80 text-sm">Challenges hebdomadaires</span>
              </div>
            </div>
            <button
              onClick={() => router.push('/profil')}
              className="w-full py-3 bg-gradient-to-r from-amber-500 to-orange-600 text-white font-bold rounded-xl hover:shadow-lg hover:shadow-amber-500/20 transition-all active:scale-95"
            >
              Devenir Premium
            </button>
          </div>
        </div>
      </div>
    );
  }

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

        {!activeChallenge ? (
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
        ) : (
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
                  <Clock size={16} className="text-orange-400" />
                  <span className="text-xs text-white/50 font-medium">Fin</span>
                </div>
                <div className="text-xs font-bold text-white">
                  {timeRemaining}
                </div>
              </div>
            </div>

            <button
              onClick={() => router.push(`/challenges/${activeChallenge.id}`)}
              className="w-full py-3 bg-gradient-to-r from-[#C1322B] to-[#E63946] text-white font-bold rounded-xl hover:shadow-lg hover:shadow-[#C1322B]/20 transition-all active:scale-95 flex items-center justify-center gap-2 group-hover:gap-3"
            >
              <span>Voir le Challenge</span>
              <ArrowRight size={20} className="transition-all" />
            </button>
          </div>
        )}

        <div className="mt-6 p-4 rounded-xl bg-blue-500/10 border border-blue-500/20">
          <p className="text-blue-400 text-sm">
            <span className="font-semibold">Mode indépendant:</span> Les Challenges utilisent leur propre système de points et sont séparés du jeu principal EazyBet.
          </p>
        </div>
      </div>
    </div>
  );
}
