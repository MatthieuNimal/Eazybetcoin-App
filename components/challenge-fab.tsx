'use client';

import { useState } from 'react';
import { Trophy, Grid3x3, Users, X, Target } from 'lucide-react';

interface ChallengeFabProps {
  onNavigate: (tab: 'matches' | 'info' | 'leaderboard') => void;
  predictionsCount: number;
  totalMatches: number;
}

export function ChallengeFab({ onNavigate, predictionsCount, totalMatches }: ChallengeFabProps) {
  const [isOpen, setIsOpen] = useState(false);

  const toggleMenu = () => setIsOpen(!isOpen);

  const handleNavigate = (tab: 'matches' | 'info' | 'leaderboard') => {
    onNavigate(tab);
    setIsOpen(false);
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 transition-opacity"
          onClick={() => setIsOpen(false)}
        />
      )}

      <div className="fixed bottom-24 right-4 z-50">
        {isOpen && (
          <div className="mb-4 space-y-3 animate-in slide-in-from-bottom-5 duration-200">
            <button
              onClick={() => handleNavigate('matches')}
              className="w-full flex items-center gap-3 p-4 glassmorphism border border-[#30363D] hover:border-[#C1322B]/50 rounded-xl transition-all active:scale-95 group"
            >
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#C1322B] to-[#E63946] flex items-center justify-center">
                <Grid3x3 className="text-white" size={20} />
              </div>
              <div className="flex-1 text-left">
                <div className="text-white font-semibold text-sm">Mes Pronos</div>
                <div className="text-white/50 text-xs">
                  {predictionsCount}/{totalMatches} validés
                </div>
              </div>
            </button>

            <button
              onClick={() => handleNavigate('leaderboard')}
              className="w-full flex items-center gap-3 p-4 glassmorphism border border-[#30363D] hover:border-[#C1322B]/50 rounded-xl transition-all active:scale-95 group"
            >
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center">
                <Users className="text-white" size={20} />
              </div>
              <div className="flex-1 text-left">
                <div className="text-white font-semibold text-sm">Classement</div>
                <div className="text-white/50 text-xs">Voir ma position</div>
              </div>
            </button>

            <button
              onClick={() => handleNavigate('info')}
              className="w-full flex items-center gap-3 p-4 glassmorphism border border-[#30363D] hover:border-[#C1322B]/50 rounded-xl transition-all active:scale-95 group"
            >
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center">
                <Target className="text-white" size={20} />
              </div>
              <div className="flex-1 text-left">
                <div className="text-white font-semibold text-sm">Infos & Règles</div>
                <div className="text-white/50 text-xs">Détails du challenge</div>
              </div>
            </button>
          </div>
        )}

        <button
          onClick={toggleMenu}
          className={`w-16 h-16 rounded-full flex items-center justify-center shadow-2xl transition-all active:scale-95 ${
            isOpen
              ? 'bg-red-500 rotate-90'
              : 'bg-gradient-to-br from-[#C1322B] to-[#E63946] hover:shadow-[#C1322B]/30'
          }`}
        >
          {isOpen ? (
            <X className="text-white" size={28} />
          ) : (
            <Trophy className="text-white" size={28} />
          )}
        </button>

        {!isOpen && predictionsCount < totalMatches && (
          <div className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 rounded-full flex items-center justify-center text-white text-xs font-bold border-2 border-[#0D1117]">
            {totalMatches - predictionsCount}
          </div>
        )}
      </div>
    </>
  );
}
