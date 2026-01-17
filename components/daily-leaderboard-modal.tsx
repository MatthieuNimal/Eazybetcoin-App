"use client";

import { useState, useEffect, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Trophy, TrendingUp, Clock, Sparkles, Gift, Check } from "lucide-react";
import { supabase } from "@/lib/supabase-client";
import { toast } from "sonner";
import { useUserStore } from "@/lib/store";

interface LeaderboardEntry {
  rank: number;
  user_id: string;
  username: string;
  avatar_url: string | null;
  total_diamonds_gained: number;
}

interface DailyLeaderboardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface DailyRewardStatus {
  status: 'claimable' | 'already_claimed' | 'not_eligible' | 'loading';
  rank: number | null;
  reward_tokens: number;
  day_key?: string;
  claimed_at?: string;
  message?: string;
}

export function DailyLeaderboardModal({ open, onOpenChange }: DailyLeaderboardModalProps) {
  const [activeTab, setActiveTab] = useState<"today" | "yesterday">("today");
  const [todayLeaderboard, setTodayLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [yesterdayLeaderboard, setYesterdayLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [secondsUntilReset, setSecondsUntilReset] = useState(0);
  const [recentGains, setRecentGains] = useState<Set<string>>(new Set());
  const [rewardStatus, setRewardStatus] = useState<DailyRewardStatus>({
    status: 'loading',
    rank: null,
    reward_tokens: 0,
  });
  const [claimingReward, setClaimingReward] = useState(false);
  const { addCoins } = useUserStore();

  const fetchLeaderboard = useCallback(async (day?: string) => {
    try {
      const url = day
        ? `/api/daily-leaderboard?day=${day}&limit=100`
        : `/api/daily-leaderboard?limit=100`;

      const response = await fetch(url);
      const data = await response.json();

      if (data.success) {
        if (day) {
          setYesterdayLeaderboard(data.leaderboard);
        } else {
          setTodayLeaderboard(data.leaderboard);
          setSecondsUntilReset(data.seconds_until_reset);
        }
      }
    } catch (error) {
      console.error('[DAILY_LEADERBOARD] Error fetching leaderboard:', error);
    }
  }, []);

  const fetchYesterdayDate = useCallback(() => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return yesterday.toISOString().split('T')[0];
  }, []);

  const fetchRewardStatus = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();

      const headers: HeadersInit = {
        'Content-Type': 'application/json',
      };

      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }

      const response = await fetch('/api/daily-reward/status', {
        credentials: 'include',
        headers,
      });
      const data = await response.json();

      if (response.ok) {
        setRewardStatus({
          status: data.status,
          rank: data.rank,
          reward_tokens: data.reward_tokens,
          day_key: data.day_key,
          claimed_at: data.claimed_at,
          message: data.message,
        });
      } else {
        console.error('[DAILY_REWARD] API error:', response.status, data);

        if (response.status === 401) {
          setRewardStatus({
            status: 'not_eligible',
            rank: null,
            reward_tokens: 0,
            day_key: data.day_key,
            message: `Erreur d'authentification (401) - ${data.error_code || 'UNAUTHORIZED'}`,
          });
        } else {
          setRewardStatus({
            status: 'not_eligible',
            rank: null,
            reward_tokens: 0,
            day_key: data.day_key,
            message: `Erreur ${data.error_code || 'API'} (${response.status})`,
          });
        }
      }
    } catch (error) {
      console.error('[DAILY_REWARD] Error fetching reward status:', error);
      setRewardStatus({
        status: 'not_eligible',
        rank: null,
        reward_tokens: 0,
        message: 'Impossible de charger la récompense',
      });
    }
  }, []);

  const claimReward = async () => {
    if (claimingReward) {
      console.log('[DAILY_REWARD] Already claiming, ignoring duplicate click');
      return;
    }

    console.log('[DAILY_REWARD] Starting claim process...');
    setClaimingReward(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();

      if (!session?.access_token) {
        console.error('[DAILY_REWARD] No session token available');
        toast.error('Non authentifié');
        return;
      }

      const headers: HeadersInit = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
      };

      console.log('[DAILY_REWARD] Sending claim request...');
      const response = await fetch('/api/daily-reward/claim', {
        method: 'POST',
        credentials: 'include',
        headers,
      });

      console.log('[DAILY_REWARD] Response status:', response.status);
      const data = await response.json();
      console.log('[DAILY_REWARD] Response data:', data);

      if (response.ok && data.status === 'claimed') {
        // Credit tokens in UI store
        addCoins(data.reward_tokens);

        toast.success(`Récompense réclamée ! +${data.reward_tokens} jetons`, {
          description: `Classé #${data.rank} hier`,
        });

        console.log('[DAILY_REWARD] Claim successful! Updating UI...');

        // Update status immediately
        setRewardStatus({
          status: 'already_claimed',
          rank: data.rank,
          reward_tokens: data.reward_tokens,
          day_key: data.day_key,
          message: 'Récompense réclamée avec succès'
        });

        // Refresh the status from backend to confirm persistence
        console.log('[DAILY_REWARD] Refreshing status from backend...');
        await fetchRewardStatus();
        console.log('[DAILY_REWARD] Status refreshed successfully');

        // Refresh user profile from backend to ensure sync
        try {
          const profileResponse = await fetch('/api/user/profile');
          if (profileResponse.ok) {
            const profileData = await profileResponse.json();
            if (profileData.profile) {
              // Set absolute value instead of adding
              const currentCoins = useUserStore.getState().coins;
              const dbCoins = profileData.profile.tokens;
              if (dbCoins !== currentCoins) {
                addCoins(dbCoins - currentCoins);
              }
            }
          }
        } catch (error) {
          console.error('[DAILY_REWARD] Error refreshing profile:', error);
        }
      } else if (data.status === 'already_claimed') {
        toast.info('Récompense déjà réclamée');
        setRewardStatus({
          status: 'already_claimed',
          rank: data.rank,
          reward_tokens: data.reward_tokens,
        });
      } else if (data.status === 'not_eligible') {
        toast.error(data.message || 'Non éligible pour une récompense');
        setRewardStatus({
          status: 'not_eligible',
          rank: data.rank || null,
          reward_tokens: 0,
          message: data.message
        });
      } else if (data.status === 'error') {
        toast.error(data.message || 'Erreur lors de la réclamation');
        console.error('[DAILY_REWARD] API error:', data);
      } else {
        toast.error('Erreur inattendue lors de la réclamation');
        console.error('[DAILY_REWARD] Unexpected status:', data);
      }
    } catch (error) {
      console.error('[DAILY_REWARD] Error claiming reward:', error);
      toast.error('Erreur de connexion');
    } finally {
      setClaimingReward(false);
    }
  };

  useEffect(() => {
    if (open) {
      setLoading(true);
      Promise.all([
        fetchLeaderboard(),
        fetchLeaderboard(fetchYesterdayDate()),
        fetchRewardStatus(),
      ]).finally(() => {
        setLoading(false);
      });
    }
  }, [open, fetchLeaderboard, fetchYesterdayDate, fetchRewardStatus]);

  useEffect(() => {
    if (!open || secondsUntilReset <= 0) return;

    const interval = setInterval(() => {
      setSecondsUntilReset((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(interval);
  }, [open, secondsUntilReset]);

  useEffect(() => {
    if (!open) return;

    const parisTime = new Date().toLocaleString('en-US', {
      timeZone: 'Europe/Paris',
    });
    const parisDate = new Date(parisTime);
    const todayKey = parisDate.toISOString().split('T')[0];

    const subscription = supabase
      .channel('daily_diamond_ledger_changes')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'daily_diamond_ledger',
          filter: `day_key=eq.${todayKey}`,
        },
        (payload) => {
          const newEntry = payload.new as { user_id: string; amount: number };

          setRecentGains((prev) => {
            const newSet = new Set(prev);
            newSet.add(newEntry.user_id);
            return newSet;
          });

          setTimeout(() => {
            setRecentGains((prev) => {
              const newSet = new Set(prev);
              newSet.delete(newEntry.user_id);
              return newSet;
            });
          }, 3000);

          setTimeout(() => {
            fetchLeaderboard();
          }, 300);
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [open, fetchLeaderboard]);

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const renderLeaderboard = (entries: LeaderboardEntry[], isYesterday = false) => {
    if (loading) {
      return (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-yellow-400"></div>
        </div>
      );
    }

    if (entries.length === 0) {
      return (
        <div className="text-center py-12 text-gray-400">
          <Trophy className="w-12 h-12 mx-auto mb-3 opacity-50" />
          <p className="font-semibold">Aucun joueur pour le moment</p>
          {!isYesterday && <p className="text-sm mt-2">Soyez le premier à gagner des diamants aujourd'hui !</p>}
          {isYesterday && (
            <div className="mt-4 bg-white/5 border border-white/10 rounded-lg p-4 max-w-md mx-auto">
              <p className="text-sm text-gray-300">
                Aucune activité hier – aucun classement disponible
              </p>
              <p className="text-xs text-gray-400 mt-2">
                Les récompenses sont basées uniquement sur l'activité du jour précédent
              </p>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-2 max-h-[500px] overflow-y-auto">
        {entries.map((entry) => {
          const hasRecentGain = recentGains.has(entry.user_id);
          const medalColors: Record<number, string> = {
            1: "text-yellow-400",
            2: "text-gray-300",
            3: "text-orange-400",
          };

          return (
            <div
              key={entry.user_id}
              className={`
                flex items-center justify-between p-3 rounded-lg
                transition-all duration-300
                ${hasRecentGain ? 'bg-yellow-500/20 scale-105' : 'bg-white/5 hover:bg-white/10'}
              `}
            >
              <div className="flex items-center gap-3 flex-1">
                <div className="w-8 text-center">
                  {entry.rank <= 3 ? (
                    <Trophy className={`w-6 h-6 ${medalColors[entry.rank]}`} />
                  ) : (
                    <span className="text-gray-400 font-semibold">#{entry.rank}</span>
                  )}
                </div>

                <div className="flex items-center gap-3 flex-1">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white font-bold">
                    {entry.username.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold text-white">{entry.username}</p>
                    {entry.rank === 1 && !isYesterday && (
                      <Badge variant="outline" className="text-xs border-yellow-400 text-yellow-400">
                        Leader du jour
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-400" />
                <span className="text-xl font-bold text-blue-400">
                  +{entry.total_diamonds_gained}
                </span>
                {hasRecentGain && (
                  <TrendingUp className="w-4 h-4 text-green-400 animate-bounce" />
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const topPlayerYesterday = yesterdayLeaderboard[0];
  const hadActivityYesterday = yesterdayLeaderboard.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-hidden bg-gradient-to-br from-slate-900 to-slate-800 border-slate-700">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold flex items-center gap-2 text-white">
            <Trophy className="w-6 h-6 text-yellow-400" />
            Classement Journalier
          </DialogTitle>
        </DialogHeader>

        {topPlayerYesterday && activeTab === "today" && hadActivityYesterday && (
          <div className="bg-gradient-to-r from-yellow-500/10 to-orange-500/10 border border-yellow-500/30 rounded-lg p-4 mb-4">
            <p className="text-sm text-gray-300 mb-1">Champion d'hier</p>
            <div className="flex items-center gap-3">
              <Trophy className="w-6 h-6 text-yellow-400" />
              <div>
                <p className="font-bold text-white">{topPlayerYesterday.username}</p>
                <p className="text-sm text-yellow-400">
                  +{topPlayerYesterday.total_diamonds_gained} diamants gagnés
                </p>
              </div>
            </div>
          </div>
        )}

        {activeTab === "today" && (
          <div className={`
            rounded-lg p-4 mb-4 border-2
            ${rewardStatus.status === 'loading' ? 'bg-white/5 border-white/10' : ''}
            ${rewardStatus.status === 'claimable' ? 'bg-gradient-to-r from-green-500/10 to-emerald-500/10 border-green-500/50' : ''}
            ${rewardStatus.status === 'already_claimed' ? 'bg-gradient-to-r from-blue-500/10 to-cyan-500/10 border-blue-500/30' : ''}
            ${rewardStatus.status === 'not_eligible' ? 'bg-white/5 border-white/10' : ''}
          `}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 flex-1">
                <Gift className={`w-6 h-6 ${
                  rewardStatus.status === 'loading' ? 'text-gray-400 animate-pulse' :
                  rewardStatus.status === 'claimable' ? 'text-green-400' :
                  rewardStatus.status === 'already_claimed' ? 'text-blue-400' :
                  'text-gray-400'
                }`} />
                <div className="flex-1">
                  <p className="font-bold text-white mb-1">Récompense d'hier</p>

                  {rewardStatus.status === 'loading' && (
                    <p className="text-sm text-gray-400">Chargement...</p>
                  )}

                  {rewardStatus.status !== 'loading' && (
                    <>
                      {!hadActivityYesterday && rewardStatus.status === 'not_eligible' && (
                        <p className="text-sm text-gray-400">
                          Aucune activité hier – aucune récompense distribuée
                        </p>
                      )}
                      {hadActivityYesterday && rewardStatus.rank && (
                        <p className="text-sm text-gray-300">
                          Tu étais classé <span className="font-bold text-yellow-400">#{rewardStatus.rank}</span> hier
                        </p>
                      )}
                      {hadActivityYesterday && !rewardStatus.rank && rewardStatus.status === 'not_eligible' && (
                        <p className="text-sm text-gray-400">
                          Tu n'étais pas classé hier
                        </p>
                      )}
                      {rewardStatus.reward_tokens > 0 && (
                        <p className="text-sm font-semibold text-green-400">
                          +{rewardStatus.reward_tokens} jetons
                        </p>
                      )}
                      {rewardStatus.message && hadActivityYesterday && (
                        <p className="text-xs text-gray-400 mt-1">{rewardStatus.message}</p>
                      )}

                      {process.env.NODE_ENV === 'development' && (
                        <p className="text-xs text-gray-500 mt-2 font-mono">
                          debug: day_key={rewardStatus.day_key || 'N/A'} | status={rewardStatus.status} | reward={rewardStatus.reward_tokens} | rank={rewardStatus.rank || 'N/A'}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div>
                {rewardStatus.status === 'loading' && (
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-gray-400"></div>
                )}
                {rewardStatus.status === 'claimable' && (
                  <Button
                    onClick={claimReward}
                    disabled={claimingReward}
                    className="bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 text-white font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {claimingReward ? (
                      <div className="flex items-center gap-2">
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        <span>Réclamation...</span>
                      </div>
                    ) : (
                      'Réclamer'
                    )}
                  </Button>
                )}
                {rewardStatus.status === 'already_claimed' && (
                  <div className="flex items-center gap-2 text-blue-400">
                    <Check className="w-5 h-5" />
                    <span className="font-semibold">Réclamée</span>
                  </div>
                )}
                {rewardStatus.status === 'not_eligible' && (
                  <span className="text-sm text-gray-400">Non éligible</span>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="bg-white/5 rounded-lg p-3 mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-blue-400" />
            <span className="text-sm text-gray-300">Reset dans</span>
          </div>
          <span className="text-lg font-mono font-bold text-blue-400">
            {formatTime(secondsUntilReset)}
          </span>
        </div>

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "today" | "yesterday")} className="w-full">
          <TabsList className="grid w-full grid-cols-2 bg-white/10">
            <TabsTrigger value="today" className="data-[state=active]:bg-blue-500 data-[state=active]:text-white">
              Aujourd'hui
            </TabsTrigger>
            <TabsTrigger value="yesterday" className="data-[state=active]:bg-blue-500 data-[state=active]:text-white">
              Hier
            </TabsTrigger>
          </TabsList>

          <TabsContent value="today" className="mt-4">
            {renderLeaderboard(todayLeaderboard)}
          </TabsContent>

          <TabsContent value="yesterday" className="mt-4">
            {renderLeaderboard(yesterdayLeaderboard, true)}
          </TabsContent>
        </Tabs>

        <div className="text-center text-xs text-gray-400 mt-4 pt-4 border-t border-white/10">
          Le classement se base sur les diamants gagnés dans la journée (timezone Paris)
        </div>
      </DialogContent>
    </Dialog>
  );
}
