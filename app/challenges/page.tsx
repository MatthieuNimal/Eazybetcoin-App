'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Trophy, Calendar, Users, Coins, Clock, Lock } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { AppLayout } from '@/components/app-layout';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface Challenge {
  id: string;
  name: string;
  description: string;
  sport: string;
  start_date: string;
  end_date: string;
  entry_price: number;
  prize_pool: number;
  status: 'upcoming' | 'active' | 'finished';
  max_participants: number | null;
  challenge_matches: { count: number }[];
  challenge_grids: { count: number }[];
}

export default function ChallengesPage() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'active' | 'upcoming' | 'finished'>('active');

  useEffect(() => {
    fetchChallenges();
  }, [activeTab]);

  const fetchChallenges = async () => {
    try {
      const response = await fetch(`/api/challenges?status=${activeTab}`);
      const data = await response.json();

      if (response.ok) {
        setChallenges(data.challenges || []);
      }
    } catch (error) {
      console.error('Error fetching challenges:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-500';
      case 'upcoming':
        return 'bg-blue-500';
      case 'finished':
        return 'bg-gray-500';
      default:
        return 'bg-gray-500';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'active':
        return 'En cours';
      case 'upcoming':
        return 'À venir';
      case 'finished':
        return 'Terminé';
      default:
        return status;
    }
  };

  const getSportEmoji = (sport: string) => {
    switch (sport.toLowerCase()) {
      case 'football':
        return '⚽';
      case 'nba':
      case 'basketball':
        return '🏀';
      case 'rugby':
        return '🏉';
      case 'tennis':
        return '🎾';
      default:
        return '🏆';
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  const getTimeRemaining = (endDate: string) => {
    const now = new Date().getTime();
    const end = new Date(endDate).getTime();
    const diff = end - now;

    if (diff <= 0) return 'Terminé';

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

    if (days > 0) return `${days}j ${hours}h`;
    return `${hours}h`;
  };

  const handleChallengeClick = (challengeId: string) => {
    router.push(`/challenges/${challengeId}`);
  };

  const isPremium = profile?.role === 'admin';

  return (
    <AppLayout>
      <div className="min-h-screen bg-gradient-to-b from-[#1a1a2e] via-[#16213e] to-[#0f1419] pb-20">
        <div className="p-4 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                <Trophy className="w-7 h-7 text-[#F5C144]" />
                Challenges
              </h1>
              <p className="text-sm text-gray-400 mt-1">
                Mode compétitif premium
              </p>
            </div>
          </div>

          {!isPremium && (
            <Card className="bg-gradient-to-r from-yellow-500/10 to-orange-500/10 border-yellow-500/30 p-4">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-yellow-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-white font-semibold">Accès Premium Requis</p>
                  <p className="text-sm text-gray-300 mt-1">
                    Les challenges sont réservés aux membres premium. Passez premium pour participer aux compétitions avec cagnotte.
                  </p>
                </div>
              </div>
            </Card>
          )}

          <div className="flex gap-2 overflow-x-auto pb-2">
            <button
              onClick={() => setActiveTab('active')}
              className={`px-4 py-2 rounded-lg font-semibold whitespace-nowrap transition-all ${
                activeTab === 'active'
                  ? 'bg-green-500 text-white'
                  : 'bg-white/10 text-gray-400 hover:bg-white/20'
              }`}
            >
              En cours
            </button>
            <button
              onClick={() => setActiveTab('upcoming')}
              className={`px-4 py-2 rounded-lg font-semibold whitespace-nowrap transition-all ${
                activeTab === 'upcoming'
                  ? 'bg-blue-500 text-white'
                  : 'bg-white/10 text-gray-400 hover:bg-white/20'
              }`}
            >
              À venir
            </button>
            <button
              onClick={() => setActiveTab('finished')}
              className={`px-4 py-2 rounded-lg font-semibold whitespace-nowrap transition-all ${
                activeTab === 'finished'
                  ? 'bg-gray-500 text-white'
                  : 'bg-white/10 text-gray-400 hover:bg-white/20'
              }`}
            >
              Terminés
            </button>
          </div>

          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="bg-white/5 border-white/10 p-4 animate-pulse">
                  <div className="h-24 bg-white/5 rounded" />
                </Card>
              ))}
            </div>
          ) : challenges.length === 0 ? (
            <Card className="bg-white/5 border-white/10 p-8 text-center">
              <Trophy className="w-12 h-12 text-gray-500 mx-auto mb-3" />
              <p className="text-gray-400">Aucun challenge {getStatusLabel(activeTab).toLowerCase()}</p>
            </Card>
          ) : (
            <div className="space-y-4">
              {challenges.map((challenge) => {
                const matchCount = challenge.challenge_matches?.[0]?.count || 0;
                const participantCount = challenge.challenge_grids?.[0]?.count || 0;

                return (
                  <Card
                    key={challenge.id}
                    onClick={() => handleChallengeClick(challenge.id)}
                    className="bg-gradient-to-br from-white/10 to-white/5 border-white/20 p-4 hover:from-white/15 hover:to-white/10 transition-all cursor-pointer"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-start gap-3 flex-1">
                        <div className="text-3xl">{getSportEmoji(challenge.sport)}</div>
                        <div className="flex-1">
                          <h3 className="text-lg font-bold text-white">{challenge.name}</h3>
                          <p className="text-sm text-gray-400 mt-1">{challenge.description}</p>
                        </div>
                      </div>
                      <Badge className={`${getStatusColor(challenge.status)} text-white border-0`}>
                        {getStatusLabel(challenge.status)}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-3 mt-4">
                      <div className="bg-black/20 rounded-lg p-3">
                        <div className="flex items-center gap-2 text-[#F5C144]">
                          <Coins className="w-4 h-4" />
                          <span className="text-xs font-semibold">Cagnotte</span>
                        </div>
                        <p className="text-white font-bold text-lg mt-1">
                          {challenge.prize_pool.toLocaleString()} €
                        </p>
                      </div>

                      <div className="bg-black/20 rounded-lg p-3">
                        <div className="flex items-center gap-2 text-blue-400">
                          <Users className="w-4 h-4" />
                          <span className="text-xs font-semibold">Participants</span>
                        </div>
                        <p className="text-white font-bold text-lg mt-1">
                          {participantCount}
                          {challenge.max_participants && ` / ${challenge.max_participants}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-4 pt-3 border-t border-white/10">
                      <div className="flex items-center gap-4 text-sm text-gray-400">
                        <div className="flex items-center gap-1">
                          <Trophy className="w-4 h-4" />
                          <span>{matchCount} matchs</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Calendar className="w-4 h-4" />
                          <span>{formatDate(challenge.start_date)}</span>
                        </div>
                      </div>
                      {challenge.status === 'active' && (
                        <div className="flex items-center gap-1 text-sm text-orange-400">
                          <Clock className="w-4 h-4" />
                          <span>{getTimeRemaining(challenge.end_date)}</span>
                        </div>
                      )}
                    </div>

                    {!isPremium && (
                      <div className="mt-3 pt-3 border-t border-white/10">
                        <div className="flex items-center gap-2 text-yellow-500">
                          <Lock className="w-4 h-4" />
                          <span className="text-sm font-semibold">Premium requis</span>
                        </div>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
