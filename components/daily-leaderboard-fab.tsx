"use client";

import { useState } from "react";
import { Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DailyLeaderboardModal } from "./daily-leaderboard-modal";

export function DailyLeaderboardFAB() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <Button
        onClick={() => setModalOpen(true)}
        className="fixed right-6 top-1/2 -translate-y-1/2 z-40 flex items-center gap-2
                   bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-600 hover:to-orange-600
                   text-white font-bold px-4 py-6 rounded-full shadow-2xl
                   transition-all duration-300 hover:scale-110 hover:shadow-yellow-500/50
                   border-2 border-yellow-300/30"
        size="lg"
      >
        <Trophy className="w-5 h-5" />
        <span className="hidden sm:inline">Classement du jour</span>
      </Button>

      <DailyLeaderboardModal open={modalOpen} onOpenChange={setModalOpen} />
    </>
  );
}
