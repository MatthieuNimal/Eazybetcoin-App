'use client';

import { useState, useEffect, useCallback, useRef, memo } from 'react';
import { Trophy, Users, Globe, Bell, UserPlus, Timer } from 'lucide-react';
import { LeaderboardList } from '@/components/leaderboard-list';
import { FriendRequestsModal } from '@/components/friend-requests-modal';
import { FriendsModal } from '@/components/friends-modal';
import { useAuth } from '@/lib/auth-context';

const SeasonCountdown = memo(function SeasonCountdown({ target }: { target: Date }) {
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  const targetRef = useRef(target.getTime());

  useEffect(() => {
    function update() {
      const diff = targetRef.current - Date.now();
      if (diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0 });
        return;
      }
      setTimeLeft({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
        minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
        seconds: Math.floor((diff % (1000 * 60)) / 1000),
      });
    }
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="mt-4 w-full px-2 py-3 rounded-2xl bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-yellow-500/10 border border-amber-500/20">
      <div className="flex items-center justify-center gap-2 mb-2">
        <Timer className="w-4 h-4 text-amber-400" />
        <span className="text-amber-400 font-bold text-sm uppercase tracking-wider">Saison 1</span>
        <span className="text-white/30 text-xs">· fin le 1 avril 00h00</span>
      </div>
      <div className="flex items-center justify-center gap-3">
        {[
          { value: timeLeft.days, label: 'jours' },
          { value: timeLeft.hours, label: 'h' },
          { value: timeLeft.minutes, label: 'min' },
          { value: timeLeft.seconds, label: 'sec' },
        ].map(({ value, label }, i) => (
          <div key={label} className="flex items-center gap-1">
            {i > 0 && <span className="text-white/30 font-bold text-lg">:</span>}
            <div className="flex flex-col items-center">
              <div className="bg-black/40 rounded-lg px-3 py-1.5 min-w-[44px] text-center">
                <span className="text-white font-black text-xl tabular-nums">
                  {String(value).padStart(2, '0')}
                </span>
              </div>
              <span className="text-white/40 text-[10px] mt-0.5">{label}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
});

const SEASON_END = new Date('2026-04-01T00:00:00');

export default function ClassementPage() {
  const [viewMode, setViewMode] = useState<'global' | 'friends'>('global');
  const [showRequestsModal, setShowRequestsModal] = useState(false);
  const [showFriendsModal, setShowFriendsModal] = useState(false);
  const [requestsCount, setRequestsCount] = useState(0);
  const [leaderboardKey, setLeaderboardKey] = useState(0);
  const { profile } = useAuth();

  const loadRequestsCount = useCallback(async () => {
    if (!profile?.id) return;

    try {
      const response = await fetch(`/api/friends/requests?userId=${profile.id}`);
      const data = await response.json();

      if (data.success) {
        setRequestsCount(data.data.count || 0);
      }
    } catch (error) {
      console.error('Error loading requests count:', error);
    }
  }, [profile?.id]);

  useEffect(() => {
    loadRequestsCount();

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadRequestsCount();
      }
    }, 120000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        loadRequestsCount();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadRequestsCount]);

  return (
    <div className="max-w-2xl mx-auto p-4 pb-24">
      <div className="flex flex-col items-center text-center mb-6 relative">
        {requestsCount > 0 && (
          <button
            onClick={() => setShowRequestsModal(true)}
            className="absolute right-0 top-0 relative p-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 transition-colors"
          >
            <Bell className="w-6 h-6 text-amber-400" />
            <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
              {requestsCount}
            </span>
          </button>
        )}
        <div className="p-4 rounded-2xl bg-gradient-to-br from-yellow-500/20 to-orange-500/20 mb-3">
          <Trophy className="w-10 h-10 text-yellow-400" />
        </div>
        <h1 className="text-2xl font-bold text-white">Classement</h1>
        <p className="text-sm text-white/50 mt-1">Top joueurs par diamants</p>

        <SeasonCountdown target={SEASON_END} />
      </div>

      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setViewMode('global')}
          className={`flex-1 py-3 px-4 rounded-xl font-semibold transition-all flex items-center justify-center gap-2 ${
            viewMode === 'global'
              ? 'bg-gradient-to-r from-[#C1322B] to-[#8A2BE2] text-white'
              : 'bg-slate-800/50 text-slate-400 hover:text-white'
          }`}
        >
          <Globe className="w-4 h-4" />
          Global
        </button>
        <button
          onClick={() => setViewMode('friends')}
          className={`relative flex-1 py-3 px-4 rounded-xl font-semibold transition-all flex items-center justify-center gap-2 ${
            viewMode === 'friends'
              ? 'bg-gradient-to-r from-[#C1322B] to-[#8A2BE2] text-white'
              : 'bg-slate-800/50 text-slate-400 hover:text-white'
          }`}
        >
          <Users className="w-4 h-4" />
          Amis
          {requestsCount > 0 && (
            <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
              {requestsCount}
            </span>
          )}
        </button>
      </div>

      <div className="mb-6">
        <button
          onClick={() => setShowFriendsModal(true)}
          className="relative w-full py-4 px-6 rounded-xl bg-gradient-to-r from-[#C1322B]/20 via-[#8A2BE2]/20 to-[#007BFF]/20 border-2 border-[#C1322B]/30 hover:border-[#C1322B]/50 transition-all flex items-center justify-center gap-3 group"
        >
          <UserPlus className="w-6 h-6 text-white group-hover:scale-110 transition-transform" />
          <span className="text-white font-bold text-lg">Amis & Parrainage</span>
          {requestsCount > 0 && (
            <span className="absolute -top-2 -right-2 w-8 h-8 bg-red-500 text-white text-sm font-bold rounded-full flex items-center justify-center shadow-lg animate-pulse">
              {requestsCount}
            </span>
          )}
        </button>
      </div>

      <LeaderboardList key={leaderboardKey} viewMode={viewMode} />

      <div className="mt-6 p-4 rounded-2xl bg-gradient-to-r from-[#C1322B]/10 to-purple-500/10 border border-[#C1322B]/20">
        <div className="flex items-start gap-3">
          <Trophy className="w-5 h-5 text-[#C1322B] mt-0.5" />
          <div className="flex-1">
            <p className="text-white font-semibold mb-1">Comment gagner des diamants?</p>
            <p className="text-sm text-white/70">
              Gagnez des paris pour accumuler des diamants et grimper dans le classement!
              Plus votre cote est élevée, plus vous gagnez de diamants.
            </p>
          </div>
        </div>
      </div>

      <FriendRequestsModal
        isOpen={showRequestsModal}
        onClose={() => setShowRequestsModal(false)}
        onRequestsChange={() => {
          loadRequestsCount();
          setLeaderboardKey(prev => prev + 1);
        }}
      />

      <FriendsModal
        open={showFriendsModal}
        onClose={() => {
          setShowFriendsModal(false);
          loadRequestsCount();
          setLeaderboardKey(prev => prev + 1);
        }}
      />
    </div>
  );
}
