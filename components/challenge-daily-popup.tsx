"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Trophy, Sparkles, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-client";

interface Challenge {
  id: string;
  name: string;
  prize_pool: number;
  start_date: string;
  end_date: string;
  entry_price: number;
  status: string;
}

export function ChallengeDailyPopup() {
  const [isOpen, setIsOpen] = useState(false);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  const router = useRouter();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted) {
      checkAndShowPopup();
    }
  }, [mounted]);

  const checkAndShowPopup = async () => {
    await new Promise(resolve => setTimeout(resolve, 500));

    console.log("[ChallengeDailyPopup] Checking if popup should be shown...");

    const today = new Date().toDateString();
    const lastShown = localStorage.getItem("lastChallengePopupDate");

    console.log("[ChallengeDailyPopup] Today:", today);
    console.log("[ChallengeDailyPopup] Last shown:", lastShown);

    if (lastShown === today) {
      console.log("[ChallengeDailyPopup] Popup already shown today");
      setLoading(false);
      return;
    }

    console.log("[ChallengeDailyPopup] Fetching active challenge...");
    const activeChallenge = await fetchActiveChallenge();

    console.log("[ChallengeDailyPopup] Active challenge:", activeChallenge);

    if (activeChallenge) {
      setChallenge(activeChallenge);
      setIsOpen(true);
      localStorage.setItem("lastChallengePopupDate", today);
      console.log("[ChallengeDailyPopup] Popup opened!");
    } else {
      console.log("[ChallengeDailyPopup] No active challenge found");
    }

    setLoading(false);
  };

  const fetchActiveChallenge = async (): Promise<Challenge | null> => {
    try {
      const { data, error } = await supabase
        .from("challenges")
        .select("*")
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1);

      console.log("[ChallengeDailyPopup] Supabase response:", { data, error });

      if (error) {
        console.error("[ChallengeDailyPopup] Supabase error:", error);
        return null;
      }

      if (!data || data.length === 0) {
        console.log("[ChallengeDailyPopup] No challenges in response");
        return null;
      }

      return data[0];
    } catch (error) {
      console.error("[ChallengeDailyPopup] Error fetching active challenge:", error);
      return null;
    }
  };

  const handleParticipate = () => {
    setIsOpen(false);
    router.push("/challenges");
  };

  const handleClose = () => {
    setIsOpen(false);
  };

  if (loading || !challenge) {
    return null;
  }

  const formatPrizePool = (amount: number) => {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount / 100);
  };

  const getDaysRemaining = () => {
    const endDate = new Date(challenge.end_date);
    const today = new Date();
    const diffTime = endDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays > 0 ? diffDays : 0;
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="max-w-md max-h-[90vh] p-0 overflow-y-auto border-2 border-[#FFD700] bg-gradient-to-br from-[#1a1a2e] via-[#16213e] to-[#0f3460]">
        <button
          onClick={handleClose}
          className="sticky right-4 top-4 float-right z-50 rounded-full bg-white/10 p-2 hover:bg-white/20 transition-colors"
        >
          <X className="h-4 w-4 text-white" />
        </button>

        <div className="relative">
          <div className="absolute inset-0 bg-gradient-to-b from-[#FFD700]/20 to-transparent pointer-events-none" />

          <div className="relative px-6 pt-8 pb-6 text-center">
            <div className="flex justify-center mb-4">
              <div className="relative">
                <div className="absolute inset-0 animate-ping bg-[#FFD700] rounded-full opacity-20" />
                <div className="relative bg-gradient-to-br from-[#FFD700] to-[#FFA500] p-4 rounded-full">
                  <Trophy className="h-12 w-12 text-white" />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 mb-2">
              <Sparkles className="h-5 w-5 text-[#FFD700] animate-pulse" />
              <h2 className="text-2xl font-bold text-white">
                Challenge Hebdomadaire
              </h2>
              <Sparkles className="h-5 w-5 text-[#FFD700] animate-pulse" />
            </div>

            <div className="bg-white/5 backdrop-blur-sm rounded-lg px-4 py-3 mb-6 border border-white/10">
              <p className="text-lg font-semibold text-white mb-1">
                {challenge.name}
              </p>
              <p className="text-sm text-gray-300">
                Termine dans {getDaysRemaining()} jour{getDaysRemaining() > 1 ? "s" : ""}
              </p>
            </div>

            <div className="mb-5">
              <p className="text-sm text-gray-300 mb-2">Cagnotte totale</p>
              <div className="relative inline-block">
                <div className="absolute inset-0 bg-[#FFD700]/30 blur-xl" />
                <div className="relative bg-gradient-to-r from-[#FFD700] via-[#FFA500] to-[#FFD700] text-transparent bg-clip-text">
                  <p className="text-4xl font-black tracking-tight">
                    {formatPrizePool(challenge.prize_pool)}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3 mb-2">
              <Button
                onClick={handleParticipate}
                className="w-full bg-gradient-to-r from-[#FFD700] to-[#FFA500] hover:from-[#FFA500] hover:to-[#FFD700] text-black font-bold py-5 text-base shadow-lg shadow-[#FFD700]/30 transition-all duration-300 hover:scale-105"
              >
                <Trophy className="mr-2 h-5 w-5" />
                Participer maintenant
              </Button>

              <Button
                onClick={handleClose}
                variant="ghost"
                className="w-full text-white/70 hover:text-white hover:bg-white/10 py-3"
              >
                Plus tard
              </Button>
            </div>

            {challenge.entry_price > 0 && (
              <div className="mt-3 text-xs text-gray-400">
                Entrée : {challenge.entry_price} diamants
              </div>
            )}
          </div>
        </div>

        <div className="bg-gradient-to-r from-[#FFD700]/10 via-[#FFA500]/10 to-[#FFD700]/10 px-6 py-5 border-t border-white/10">
          <div className="flex items-center justify-center gap-2 text-sm text-gray-300">
            <Sparkles className="h-4 w-4 text-[#FFD700]" />
            <span>Pronostiquez les scores, gagnez des diamants !</span>
            <Sparkles className="h-4 w-4 text-[#FFD700]" />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
