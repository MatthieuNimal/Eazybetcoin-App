'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase-client';
import { Trophy, TrendingUp, Calendar, LogOut, Settings, ExternalLink, Award, UserPlus, Edit, Key, Shield, HelpCircle, ChevronDown, Crown, Check, X } from 'lucide-react';
import { FriendsModal } from '@/components/friends-modal';
import { PremiumCheckoutButton } from '@/components/premium-checkout-button';

interface Achievement {
  id: string;
  title: string;
  description: string;
  reward: number;
  link: string | null;
  claimed: boolean;
}

interface UserRank {
  rank: number;
  user_id: string;
  username: string;
  avatar_url: string | null;
  score: number;
}

export default function ProfilPage() {
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [userRank, setUserRank] = useState<UserRank | null>(null);
  const [loading, setLoading] = useState(true);
  const [rankLoading, setRankLoading] = useState(true);
  const [friendsModalOpen, setFriendsModalOpen] = useState(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<string | null>(null);
  const { profile, signOut, refreshProfile } = useAuth();
  const router = useRouter();

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const payment = urlParams.get('payment');

    if (payment === 'success') {
      setPaymentStatus('success');
      refreshProfile();
      setTimeout(() => {
        setPaymentStatus(null);
        router.replace('/profil');
      }, 5000);
    } else if (payment === 'cancelled') {
      setPaymentStatus('cancelled');
      setTimeout(() => {
        setPaymentStatus(null);
        router.replace('/profil');
      }, 5000);
    }
  }, []);

  useEffect(() => {
    loadAchievements();
    loadUserRank();
  }, [profile?.id]);

  const loadUserRank = async () => {
    if (!profile?.id) {
      setRankLoading(false);
      return;
    }

    try {
      const response = await fetch(`/api/leaderboard?userId=${profile.id}`);
      const data = await response.json();

      if (data.success && data.data.user_rank) {
        setUserRank(data.data.user_rank);
      }
    } catch (error) {
      console.error('Error loading user rank:', error);
    } finally {
      setRankLoading(false);
    }
  };

  const loadAchievements = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      if (!token) {
        console.error('No auth token');
        setLoading(false);
        return;
      }

      const response = await fetch('/api/achievements', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      const data = await response.json();
      console.log('Achievements data:', data);
      if (data.achievements) {
        setAchievements(data.achievements);
      } else if (data.error) {
        console.error('API Error:', data.error);
      }
    } catch (error) {
      console.error('Erreur lors du chargement des réalisations:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleClaimReward = async (achievementId: string, link: string | null, reward: number) => {
    const achievementIndex = achievements.findIndex(a => a.id === achievementId);
    if (achievementIndex === -1 || achievements[achievementIndex].claimed) {
      return;
    }

    if (link) {
      window.open(link, '_blank');
    }

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      if (!token) {
        alert('Session expirée, veuillez vous reconnecter');
        return;
      }

      const response = await fetch('/api/achievements/claim', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ achievementId })
      });

      const data = await response.json();

      if (!response.ok) {
        if (!data.error?.includes('déjà récupéré')) {
          alert(data.error || 'Erreur lors de la réclamation');
        }
        return;
      }

      setAchievements(prev => prev.map(a =>
        a.id === achievementId ? { ...a, claimed: true } : a
      ));

      alert(`+${reward} 💰 ajoutés à votre compte !`);
      await refreshProfile();
      window.dispatchEvent(new Event('profile-updated'));
    } catch (error: any) {
      alert('Erreur lors de la réclamation de la récompense');
    }
  };

  const handleLogout = async () => {
    await signOut();
    router.push('/auth');
  };

  if (!profile) {
    return (
      <div className="max-w-2xl mx-auto px-4">
        <p className="text-white text-center">Chargement...</p>
      </div>
    );
  }

  const stats = [
    { icon: Trophy, label: 'Paris total', value: profile.total_bets, color: 'text-[#F5C144]' },
    { icon: TrendingUp, label: 'Paris gagnés', value: profile.won_bets, color: 'text-green-400' },
    { icon: Calendar, label: 'Taux de réussite', value: `${profile.total_bets > 0 ? Math.round((profile.won_bets / profile.total_bets) * 100) : 0}%`, color: 'text-[#2A84FF]' },
    { icon: Award, label: 'Classement', value: rankLoading ? '...' : userRank ? `#${userRank.rank}` : 'N/A', color: 'text-purple-400' },
  ];

  return (
    <div className="max-w-2xl mx-auto px-4">
      {paymentStatus === 'success' && (
        <div className="mb-6 bg-gradient-to-r from-green-500/20 to-emerald-500/20 border-2 border-green-500 rounded-xl p-4 animate-pulse">
          <div className="flex items-center gap-3">
            <Check className="w-6 h-6 text-green-400" />
            <div>
              <h3 className="text-white font-bold">Paiement réussi !</h3>
              <p className="text-white/70 text-sm">Votre compte est maintenant Premium. Profitez de tous les avantages !</p>
            </div>
          </div>
        </div>
      )}

      {paymentStatus === 'cancelled' && (
        <div className="mb-6 bg-gradient-to-r from-orange-500/20 to-red-500/20 border-2 border-orange-500 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <X className="w-6 h-6 text-orange-400" />
            <div>
              <h3 className="text-white font-bold">Paiement annulé</h3>
              <p className="text-white/70 text-sm">Votre paiement a été annulé. Vous pouvez réessayer à tout moment.</p>
            </div>
          </div>
        </div>
      )}

          <div className="bg-gradient-to-br from-[#1C2128] to-[#161B22] border border-[#30363D] rounded-2xl p-6 mb-6 card-shadow">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#C1322B] to-[#A02822] flex items-center justify-center text-white text-3xl font-bold">
                {profile.username?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div className="flex-1">
                <h2 className="text-2xl font-bold text-white mb-1">{profile.username}</h2>
                <p className="text-white/50">Membre depuis {new Date(profile.created_at).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</p>
              </div>
              <div className="relative">
                <button
                  onClick={() => setSettingsMenuOpen(!settingsMenuOpen)}
                  className="p-2 hover:bg-[#30363D] rounded-xl transition-colors flex items-center gap-1"
                  title="Paramètres"
                >
                  <Settings className="text-white/50" size={24} />
                  <ChevronDown className={`text-white/50 transition-transform ${settingsMenuOpen ? 'rotate-180' : ''}`} size={16} />
                </button>

                {settingsMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setSettingsMenuOpen(false)}
                    />
                    <div className="absolute right-0 top-full mt-2 w-64 bg-[#1C2128] border border-[#30363D] rounded-xl shadow-2xl overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                      <div className="py-2">
                        <button
                          onClick={() => {
                            router.push('/profil/edit');
                            setSettingsMenuOpen(false);
                          }}
                          className="w-full px-4 py-3 flex items-center gap-3 hover:bg-[#30363D] transition-colors text-left"
                        >
                          <Edit className="text-[#2A84FF]" size={20} />
                          <div>
                            <p className="text-white font-medium">Modifier le profil</p>
                            <p className="text-white/50 text-xs">Pseudo, avatar, etc.</p>
                          </div>
                        </button>

                        <button
                          onClick={() => {
                            router.push('/auth/reset-password');
                            setSettingsMenuOpen(false);
                          }}
                          className="w-full px-4 py-3 flex items-center gap-3 hover:bg-[#30363D] transition-colors text-left"
                        >
                          <Key className="text-[#F5C144]" size={20} />
                          <div>
                            <p className="text-white font-medium">Changer le mot de passe</p>
                            <p className="text-white/50 text-xs">Sécurisez votre compte</p>
                          </div>
                        </button>

                        <div className="border-t border-[#30363D] my-2"></div>

                        <button
                          onClick={() => {
                            alert('Fonctionnalité à venir');
                            setSettingsMenuOpen(false);
                          }}
                          className="w-full px-4 py-3 flex items-center gap-3 hover:bg-[#30363D] transition-colors text-left"
                        >
                          <Shield className="text-green-400" size={20} />
                          <div>
                            <p className="text-white font-medium">Confidentialité</p>
                            <p className="text-white/50 text-xs">Gérer vos préférences</p>
                          </div>
                        </button>

                        <button
                          onClick={() => {
                            alert('Contactez-nous sur support@eazybet.com');
                            setSettingsMenuOpen(false);
                          }}
                          className="w-full px-4 py-3 flex items-center gap-3 hover:bg-[#30363D] transition-colors text-left"
                        >
                          <HelpCircle className="text-purple-400" size={20} />
                          <div>
                            <p className="text-white font-medium">Aide & Support</p>
                            <p className="text-white/50 text-xs">Besoin d'assistance?</p>
                          </div>
                        </button>

                        <div className="border-t border-[#30363D] my-2"></div>

                        <button
                          onClick={() => {
                            setSettingsMenuOpen(false);
                            handleLogout();
                          }}
                          className="w-full px-4 py-3 flex items-center gap-3 hover:bg-red-500/10 transition-colors text-left"
                        >
                          <LogOut className="text-red-400" size={20} />
                          <div>
                            <p className="text-red-400 font-medium">Déconnexion</p>
                            <p className="text-white/50 text-xs">Se déconnecter du compte</p>
                          </div>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#0D1117] rounded-xl p-3 text-center">
                <p className="text-[#F5C144] text-2xl font-bold">{profile.tokens.toLocaleString()}</p>
                <p className="text-white/50 text-sm">Jetons</p>
              </div>
              <div className="bg-[#0D1117] rounded-xl p-3 text-center">
                <p className="text-[#2A84FF] text-2xl font-bold">{profile.diamonds.toLocaleString()}</p>
                <p className="text-white/50 text-sm">Diamants</p>
              </div>
            </div>
          </div>

          <button
            onClick={() => setFriendsModalOpen(true)}
            className="w-full mb-6 bg-gradient-to-r from-[#C1322B] via-[#8A2BE2] to-[#007BFF] hover:opacity-90 text-white font-bold py-4 px-6 rounded-2xl transition-opacity flex items-center justify-center gap-3 shadow-lg"
          >
            <UserPlus className="w-5 h-5" />
            + Amis & Parrainage
          </button>

          {profile.is_premium ? (
            <div className="mb-6 bg-gradient-to-r from-yellow-500/10 via-yellow-600/10 to-orange-500/10 border-2 border-yellow-500/30 rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-yellow-500 to-orange-500 flex items-center justify-center">
                    <Crown className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      Pass Premium
                      <Check className="w-5 h-5 text-green-400" />
                    </h3>
                    <p className="text-white/70 text-sm">
                      {profile.premium_until
                        ? `Actif jusqu'au ${new Date(profile.premium_until).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`
                        : 'Compte premium actif'}
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                <div className="flex items-center gap-2 text-sm text-white/80">
                  <Check className="w-4 h-4 text-green-400" />
                  <span>Accès aux challenges hebdomadaires</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-white/80">
                  <Check className="w-4 h-4 text-green-400" />
                  <span>Bonus de gains exclusifs</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-white/80">
                  <Check className="w-4 h-4 text-green-400" />
                  <span>Fonctionnalités premium à venir</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="mb-6 bg-gradient-to-br from-[#1C2128] to-[#161B22] border border-yellow-500/20 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-yellow-500/20 to-orange-500/20 flex items-center justify-center">
                  <Crown className="w-6 h-6 text-yellow-500" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white">Pass Premium</h3>
                  <p className="text-white/70 text-sm">Débloquez tous les avantages</p>
                </div>
              </div>
              <div className="space-y-2 mb-4">
                <div className="flex items-center gap-2 text-sm text-white/70">
                  <Check className="w-4 h-4 text-yellow-500" />
                  <span>Accès aux challenges hebdomadaires</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-white/70">
                  <Check className="w-4 h-4 text-yellow-500" />
                  <span>Bonus de gains exclusifs</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-white/70">
                  <Check className="w-4 h-4 text-yellow-500" />
                  <span>Et bien plus à venir...</span>
                </div>
              </div>
              <PremiumCheckoutButton />
            </div>
          )}

          <h3 className="text-xl font-bold text-white mb-4">Statistiques</h3>

          <div className="grid grid-cols-2 gap-3 mb-6">
            {stats.map((stat, index) => {
              const Icon = stat.icon;
              const isRank = stat.label === 'Classement';
              return (
                <div
                  key={index}
                  className={`bg-gradient-to-br from-[#1C2128] to-[#161B22] border border-[#30363D] rounded-2xl p-4 card-shadow ${
                    isRank && userRank && userRank.rank <= 3 ? 'ring-2 ring-purple-500/50' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 mb-2">
                    <Icon size={20} className={stat.color} />
                    <p className="text-white/50 text-sm">{stat.label}</p>
                  </div>
                  <p className={`text-2xl font-bold ${stat.color}`}>{stat.value}</p>
                  {isRank && userRank && userRank.rank <= 3 && (
                    <p className="text-xs text-purple-400 mt-1">🏆 Top 3!</p>
                  )}
                </div>
              );
            })}
          </div>

          <h3 className="text-xl font-bold text-white mb-4">🎖️ Réalisations</h3>

          {loading ? (
            <div className="text-center py-8">
              <p className="text-white/50">Chargement...</p>
            </div>
          ) : achievements.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-white/50">Aucune réalisation disponible</p>
            </div>
          ) : (
            <div className="space-y-3 mb-32">
              {achievements.map((achievement) => (
                <div
                  key={achievement.id}
                  className={`rounded-2xl p-4 card-shadow transition-all ${
                    achievement.claimed
                      ? 'bg-gray-800/50 border border-gray-700/50 opacity-60'
                      : 'bg-gradient-to-br from-[#1C2128] to-[#161B22] border border-[#30363D]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                      achievement.claimed ? 'bg-gray-700/50' : 'bg-[#F5C144]/20'
                    }`}>
                      <Trophy className={achievement.claimed ? 'text-gray-500' : 'text-[#F5C144]'} size={24} />
                    </div>
                    <div className="flex-1">
                      <h4 className="text-white font-bold">{achievement.title}</h4>
                      <p className="text-white/50 text-sm">{achievement.description}</p>
                      <p className="text-[#F5C144] text-sm font-semibold mt-1">+{achievement.reward} 💰</p>
                    </div>
                    {achievement.claimed ? (
                      <div className="flex items-center gap-2">
                        {achievement.link && (
                          <a
                            href={achievement.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#2A84FF] hover:text-[#4A9EFF] transition-colors p-2"
                            title="Voir le lien"
                          >
                            <ExternalLink size={20} />
                          </a>
                        )}
                        <span className="text-green-400 text-sm font-semibold">🎉 Réclamée</span>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleClaimReward(achievement.id, achievement.link, achievement.reward)}
                        className="bg-[#F5C144] hover:bg-[#E5B134] text-black font-semibold px-4 py-2 rounded-xl transition-colors flex items-center gap-2"
                      >
                        Récupérer
                        {achievement.link && <ExternalLink size={16} />}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <FriendsModal
            open={friendsModalOpen}
            onClose={() => setFriendsModalOpen(false)}
          />
        </div>
  );
}
