"use client";

import { useState, useEffect, useCallback } from "react";
import { Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DailyLeaderboardModal } from "./daily-leaderboard-modal";

export function DailyLeaderboardFAB() {
  const [modalOpen, setModalOpen] = useState(false);
  const [hasClaimableReward, setHasClaimableReward] = useState(false);

  const checkRewardStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/daily-reward/status', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        setHasClaimableReward(data.status === 'claimable');
      } else {
        setHasClaimableReward(false);
      }
    } catch (error) {
      console.error('[DAILY_LEADERBOARD_FAB] Error checking reward status:', error);
      setHasClaimableReward(false);
    }
  }, []);

  useEffect(() => {
    checkRewardStatus();
    const interval = setInterval(checkRewardStatus, 30000);

    return () => clearInterval(interval);
  }, [checkRewardStatus]);

  useEffect(() => {
    if (!modalOpen) {
      checkRewardStatus();
    }
  }, [modalOpen, checkRewardStatus]);

  return (
    <>
      <div className="fixed right-6 top-[174px] z-40">
        <Button
          onClick={() => setModalOpen(true)}
          className="relative flex items-center gap-2
                     bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-600 hover:to-orange-600
                     text-white font-bold px-4 py-6 rounded-full shadow-2xl
                     transition-all duration-300 hover:scale-110 hover:shadow-yellow-500/50
                     border-2 border-yellow-300/30"
          size="lg"
        >
          <Trophy className="w-5 h-5" />
          <span className="hidden sm:inline">Classement du jour</span>

          {hasClaimableReward && (
            <span className="absolute -top-1 -right-1 flex h-4 w-4">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-4 w-4 bg-red-500 border-2 border-white"></span>
            </span>
          )}
        </Button>
      </div>

      <DailyLeaderboardModal open={modalOpen} onOpenChange={setModalOpen} />
    </>
  );
}
