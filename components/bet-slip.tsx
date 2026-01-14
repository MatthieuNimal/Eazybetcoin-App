'use client';

import { useState, useEffect, useRef } from 'react';
import { useBetStore, useBetSlipUIStore, useUserStore } from '@/lib/store';
import { useAuth } from '@/lib/auth-context';
import { placeBet, placeCombobet } from '@/lib/api-client';
import { Coins, X, Gem, Ticket, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { motion, AnimatePresence } from 'framer-motion';
import { getTimeUntilMidnightParis } from '@/lib/timezone-utils';

export function BetSlip() {
  const { selections, removeSelection, clearSelections } = useBetStore();
  const { profile, refreshProfile } = useAuth();
  const { isExpanded, setIsExpanded } = useBetSlipUIStore();
  const { dailyTickets } = useUserStore();
  const [amount, setAmount] = useState('');
  const [isPlacing, setIsPlacing] = useState(false);
  const [error, setError] = useState('');
  const [currency, setCurrency] = useState<'tokens' | 'diamonds'>('tokens');
  const [showTicketAnimation, setShowTicketAnimation] = useState(false);
  const [timeUntilReset, setTimeUntilReset] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const previousSelectionsLength = useRef(selections.length);

  const resetBetSlip = () => {
    setAmount('');
    setError('');
    setCurrency('tokens');
    setIsPlacing(false);
    setIsExpanded(false);
  };

  useEffect(() => {
    if (selections.length === 0 && previousSelectionsLength.current > 0) {
      resetBetSlip();
    }
    previousSelectionsLength.current = selections.length;
  }, [selections.length]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(''), 100);
      return () => clearTimeout(timer);
    }
  }, [selections, amount, currency]);

  useEffect(() => {
    const updateTimer = () => {
      const time = getTimeUntilMidnightParis();
      setTimeUntilReset(time);
    };

    updateTimer();
    const intervalId = setInterval(updateTimer, 5000);

    return () => clearInterval(intervalId);
  }, []);

  if (selections.length === 0) {
    if (isExpanded) setIsExpanded(false);
    return null;
  }

  const getBetTypeLabel = (selection: typeof selections[0]) => {
    switch (selection.betType) {
      case 'home':
        return `${selection.match.homeTeam} gagne`;
      case 'draw':
        return 'Match nul';
      case 'away':
        return `${selection.match.awayTeam} gagne`;
    }
  };

  const betAmount = parseFloat(amount) || 0;
  const availableTokens = profile?.tokens || 0;
  const availableDiamonds = profile?.diamonds || 0;
  const availableBalance = currency === 'tokens' ? availableTokens : availableDiamonds;

  // RÈGLE AUTOMATIQUE : 2+ sélections = COMBO BET obligatoire
  const isCombo = selections.length > 1;
  const selection = selections[0];

  // Calcul des cotes : produit de toutes les cotes pour combo
  const comboTotalOdds = isCombo ? selections.reduce((acc, s) => acc * s.odds, 1) : 0;
  const singleOdds = isCombo ? 0 : selection?.odds || 0;
  const effectiveOdds = isCombo ? comboTotalOdds : singleOdds;

  const totalWin = Math.floor(betAmount * effectiveOdds);
  const profit = totalWin - betAmount;
  const diamondsBonus = currency === 'tokens' ? Math.floor(profit * 0.01) : 0;

  // Log du type de pari à chaque changement
  useEffect(() => {
    if (selections.length > 0) {
      console.log('[BetSlip] Type de pari:', {
        selectionsCount: selections.length,
        type: isCombo ? '🎯 COMBO BET' : '📌 SIMPLE BET',
        totalOdds: isCombo ? comboTotalOdds.toFixed(2) : singleOdds.toFixed(2),
        matches: selections.map(s => `${s.match.homeTeam} vs ${s.match.awayTeam}`)
      });
    }
  }, [selections.length, isCombo]);

  const handlePlaceBet = async () => {
    if (!betAmount || betAmount <= 0 || betAmount > availableBalance || isPlacing) {
      console.log('[BetSlip] Cannot place bet:', { betAmount, availableBalance, isPlacing });
      return;
    }

    console.log('[BetSlip] ========================================');
    console.log('[BetSlip] 🎲 PLACEMENT DU PARI');
    console.log('[BetSlip] Type:', isCombo ? '🎯 COMBO BET' : '📌 SIMPLE BET');
    console.log('[BetSlip] Nombre de sélections:', selections.length);
    console.log('[BetSlip] Montant:', betAmount, currency);
    console.log('[BetSlip] Cote totale:', effectiveOdds.toFixed(2));
    console.log('[BetSlip] Gain potentiel:', totalWin);
    console.log('[BetSlip] ========================================');

    setIsPlacing(true);
    setError('');

    setShowTicketAnimation(true);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ticket-used'));
    }

    await new Promise(resolve => setTimeout(resolve, 800));

    try {
      if (isCombo) {
        const comboSelections = selections.map(sel => ({
          matchId: sel.match.id,
          choice: (sel.betType === 'home' ? 'A' : sel.betType === 'draw' ? 'Draw' : 'B') as 'A' | 'Draw' | 'B',
          odds: sel.odds
        }));

        console.log('[BetSlip] 🎯 Appel de placeCombobet() avec', comboSelections.length, 'sélections');
        await placeCombobet(comboSelections, betAmount, currency);
        console.log('[BetSlip] ✅ Combo bet placé avec succès!');
      } else {
        const choice = selection.betType === 'home' ? 'A' : selection.betType === 'draw' ? 'Draw' : 'B';
        console.log('[BetSlip] 📌 Appel de placeBet() pour un pari simple');
        await placeBet(selection.match.id, betAmount, choice, currency);
        console.log('[BetSlip] ✅ Pari simple placé avec succès!');
      }

      console.log('[BetSlip] Bet placed successfully!');
      await refreshProfile();

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('bet-placed'));
      }

      console.log('[BetSlip] Clearing selections and resetting...');
      setShowTicketAnimation(false);
      clearSelections();
      resetBetSlip();
      console.log('[BetSlip] Reset complete!');
    } catch (err: any) {
      console.error('[BetSlip] Bet placement error:', err);
      setError(err.message || 'Erreur lors du placement du pari');
      setIsPlacing(false);
      setShowTicketAnimation(false);
    }
  };

  const handleRemoveSelection = (matchId: string) => {
    removeSelection(matchId);
  };

  if (!isExpanded) {
    return (
      <div className="fixed bottom-24 left-0 right-0 z-50 px-4 animate-fade-in">
        <div className={`max-w-2xl mx-auto rounded-2xl p-4 shadow-2xl transition-all ${
          isCombo
            ? 'bg-gradient-to-r from-green-600 to-emerald-600 border-2 border-green-400/30'
            : 'bg-gradient-to-r from-[#C1322B] to-[#8B1F1A] border border-[#F5C144]/20'
        }`}>
          <div className="flex items-center gap-3">
            <div
              onClick={() => setIsExpanded(true)}
              className="flex-1 cursor-pointer"
            >
              {isCombo ? (
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <div className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
                      <p className="text-white text-xs font-bold">🎯 PARI COMBINÉ</p>
                    </div>
                    <p className="text-white/90 font-bold text-sm">{selections.length} matchs sélectionnés</p>
                  </div>
                  <div className="text-right">
                    <p className="text-white/80 text-xs">Cote totale</p>
                    <p className="text-white font-black text-xl">
                      ×{selections.reduce((acc, s) => acc * s.odds, 1).toFixed(2)}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <p className="text-white/70 text-xs">📌 Pari simple</p>
                    <p className="text-white font-bold text-sm">{getBetTypeLabel(selections[0])}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-white/70 text-xs">Cote</p>
                    <p className="text-[#F5C144] font-bold text-lg">{selections[0].odds.toFixed(2)}</p>
                  </div>
                </div>
              )}
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                console.log('[BetSlip] User clicked X on minimized betslip');
                clearSelections();
                resetBetSlip();
              }}
              className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors"
            >
              <X size={18} className="text-white" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-end">
      <div
        onClick={() => setIsExpanded(false)}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />
      <div className="relative w-full max-w-2xl mx-auto bg-[#1A1F27] rounded-t-3xl shadow-2xl border-t border-x border-[#30363D] animate-slide-up max-h-[75vh] flex flex-col">
        <div className="flex-1 overflow-y-auto p-6 pb-32">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-white font-bold text-xl">
                {isCombo ? 'Pari combiné' : 'Votre pari'}
              </h2>
              {isCombo && (
                <p className="text-white/50 text-sm">{selections.length} sélections</p>
              )}
            </div>
            <button
              onClick={() => {
                clearSelections();
                resetBetSlip();
              }}
              className="text-white/70 hover:text-white transition-colors"
            >
              <X size={24} />
            </button>
          </div>

          {isCombo && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.3, type: "spring" }}
              className="bg-gradient-to-r from-green-500/20 to-emerald-500/20 border-2 border-green-500/60 rounded-xl p-4 mb-4 shadow-lg"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
                  <p className="text-green-400 text-base font-bold">🎯 PARI COMBINÉ</p>
                </div>
                <p className="text-green-400 text-2xl font-black">×{comboTotalOdds.toFixed(2)}</p>
              </div>
              <p className="text-green-300/80 text-xs">
                {selections.length} sélections • Toutes doivent être gagnantes
              </p>
              <div className="mt-2 pt-2 border-t border-green-500/30">
                <p className="text-green-300/60 text-xs font-medium">
                  Cotes multipliées : {selections.map(s => s.odds.toFixed(2)).join(' × ')} = {comboTotalOdds.toFixed(2)}
                </p>
              </div>
            </motion.div>
          )}

          <div className="space-y-3 mb-6">
            {selections.map((sel, index) => (
              <div
                key={`${sel.match.id}-${sel.betType}`}
                className="bg-[#0D1117] rounded-2xl p-4 transition-all duration-300 animate-fade-in"
                style={{ animationDelay: `${index * 50}ms` }}
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <p className="text-white/50 text-xs mb-1">{sel.match.league}</p>
                    <p className="text-white font-semibold text-sm">
                      {sel.match.homeTeam} vs {sel.match.awayTeam}
                    </p>
                  </div>
                  <button
                    onClick={() => handleRemoveSelection(sel.match.id)}
                    className="text-white/50 hover:text-[#C1322B] transition-colors ml-2"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-[#F5C144] font-medium text-sm">{getBetTypeLabel(sel)}</p>
                  <p className="text-[#F5C144] font-bold text-xl">@{sel.odds.toFixed(2)}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mb-6">
              <label className="text-white/70 text-sm mb-2 block">Choisir la monnaie</label>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <button
                  onClick={() => setCurrency('tokens')}
                  className={`p-4 rounded-xl border-2 transition-all ${
                    currency === 'tokens'
                      ? 'bg-[#F5C144]/20 border-[#F5C144] shadow-lg'
                      : 'bg-[#0D1117] border-[#30363D] hover:border-[#F5C144]/50'
                  }`}
                >
                  <Coins size={24} className={`mx-auto mb-2 ${currency === 'tokens' ? 'text-[#F5C144]' : 'text-white/50'}`} />
                  <p className={`text-sm font-bold ${currency === 'tokens' ? 'text-white' : 'text-white/70'}`}>
                    Jetons
                  </p>
                  <p className={`text-xs ${currency === 'tokens' ? 'text-white/70' : 'text-white/50'}`}>
                    {availableTokens.toFixed(0)}
                  </p>
                </button>
                <button
                  onClick={() => setCurrency('diamonds')}
                  className={`p-4 rounded-xl border-2 transition-all ${
                    currency === 'diamonds'
                      ? 'bg-[#2A84FF]/20 border-[#2A84FF] shadow-lg'
                      : 'bg-[#0D1117] border-[#30363D] hover:border-[#2A84FF]/50'
                  }`}
                >
                  <Gem size={24} className={`mx-auto mb-2 ${currency === 'diamonds' ? 'text-[#2A84FF]' : 'text-white/50'}`} />
                  <p className={`text-sm font-bold ${currency === 'diamonds' ? 'text-white' : 'text-white/70'}`}>
                    Diamants
                  </p>
                  <p className={`text-xs ${currency === 'diamonds' ? 'text-white/70' : 'text-white/50'}`}>
                    {availableDiamonds.toFixed(0)}
                  </p>
                </button>
              </div>

              <label className="text-white/70 text-sm mb-2 block">
                Montant à miser ({currency === 'tokens' ? 'jetons' : 'diamants'})
              </label>
              <div className={`flex items-center gap-2 bg-[#0D1117] rounded-xl p-3 border-2 mb-2 ${
                currency === 'tokens' ? 'border-[#F5C144]/30' : 'border-[#2A84FF]/30'
              }`}>
                {currency === 'tokens' ? (
                  <Coins size={20} className="text-[#F5C144]" />
                ) : (
                  <Gem size={20} className="text-[#2A84FF]" />
                )}
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Entrez votre mise"
                  min="10"
                  className="flex-1 bg-transparent text-white text-lg font-bold focus:outline-none"
                />
              </div>
              <p className="text-white/50 text-xs">
                Solde disponible : {availableBalance.toFixed(0)} {currency === 'tokens' ? 'jetons' : 'diamants'}
              </p>
            </div>

          {betAmount > 0 && (
            <>
              {currency === 'tokens' ? (
                <>
                  <div className="bg-gradient-to-r from-[#F5C144]/20 to-[#F5C144]/10 border border-[#F5C144]/30 rounded-2xl p-4 mb-3">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-white/70 text-sm">Gain total si vous gagnez</p>
                      <p className="text-[#F5C144] font-bold text-2xl">{totalWin} 💰</p>
                    </div>
                    <div className="flex items-center justify-between">
                      <p className="text-white/50 text-xs">Profit en jetons</p>
                      <p className="text-green-400 text-sm font-bold">+{profit} jetons</p>
                    </div>
                  </div>

                  <div className="bg-gradient-to-r from-[#2A84FF]/20 to-[#2A84FF]/10 border border-[#2A84FF]/30 rounded-2xl p-4 mb-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-white/70 text-sm">Bonus diamants (1% du profit)</p>
                        <p className="text-white/50 text-xs">Si vous gagnez</p>
                      </div>
                      <p className="text-[#2A84FF] font-bold text-2xl">{diamondsBonus} 💎</p>
                    </div>
                  </div>
                </>
              ) : (
                <div className="bg-gradient-to-r from-[#2A84FF]/20 to-[#2A84FF]/10 border border-[#2A84FF]/30 rounded-2xl p-4 mb-6">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-white/70 text-sm">Gain total si vous gagnez</p>
                    <p className="text-[#2A84FF] font-bold text-2xl">{totalWin} 💎</p>
                  </div>
                  <div className="flex items-center justify-between">
                    <p className="text-white/50 text-xs">Profit en diamants</p>
                    <p className="text-[#2A84FF] text-sm font-bold">+{profit} diamants</p>
                  </div>
                  <div className="mt-3 pt-3 border-t border-[#2A84FF]/20">
                    <p className="text-white/60 text-xs">Pari en diamants = gains en diamants uniquement</p>
                  </div>
                </div>
              )}
            </>
          )}

          {dailyTickets <= 0 && (
            <div className="bg-red-500/10 border border-red-500/50 rounded-xl p-3 mb-4">
              <div className="flex items-center gap-2">
                <Ticket size={16} className="text-red-400" />
                <p className="text-red-400 text-sm font-medium">Vous n'avez plus de tickets disponibles aujourd'hui</p>
              </div>
              <p className="text-red-300/70 text-xs mt-1">Limite de 5 paris par jour atteinte. Revenez demain pour parier à nouveau.</p>
            </div>
          )}

          {dailyTickets > 0 && dailyTickets <= 2 && (
            <div className="bg-yellow-500/10 border border-yellow-500/50 rounded-xl p-3 mb-4">
              <div className="flex items-center gap-2">
                <Ticket size={16} className="text-yellow-400" />
                <p className="text-yellow-400 text-sm font-medium">Il vous reste {dailyTickets} ticket{dailyTickets > 1 ? 's' : ''}</p>
              </div>
            </div>
          )}

          {error && (
            <div className="bg-red-500/10 border border-red-500/50 rounded-xl p-4 mb-4">
              <p className="text-red-400 text-sm mb-3">{error}</p>
              <button
                onClick={() => {
                  console.log('[BetSlip] User clicked cancel after error');
                  clearSelections();
                  resetBetSlip();
                }}
                className="w-full bg-white/10 hover:bg-white/20 text-white py-2 rounded-xl transition-colors text-sm font-medium"
              >
                Annuler et choisir un autre match
              </button>
            </div>
          )}
        </div>

        <div className="absolute bottom-20 left-0 right-0 p-6 bg-gradient-to-t from-[#1A1F27] via-[#1A1F27] to-transparent">
          <AnimatePresence>
            {showTicketAnimation && (
              <motion.div
                initial={{ opacity: 1, y: 0, scale: 1 }}
                animate={{
                  opacity: [1, 1, 0.5, 0],
                  y: -700,
                  scale: [1, 1.2, 0.5, 0.3],
                  x: [0, 20, 40]
                }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.8, ease: "easeInOut" }}
                className="absolute left-1/2 -translate-x-1/2 pointer-events-none z-50"
              >
                <div className="relative">
                  <Ticket
                    size={48}
                    className="text-purple-400 drop-shadow-[0_0_15px_rgba(168,85,247,0.8)]"
                    style={{
                      filter: 'drop-shadow(0 0 20px rgba(168, 85, 247, 0.9))'
                    }}
                  />
                  <motion.div
                    animate={{
                      scale: [1, 1.5, 1],
                      opacity: [0.5, 1, 0.5]
                    }}
                    transition={{
                      duration: 0.5,
                      repeat: Infinity,
                      ease: "easeInOut"
                    }}
                    className="absolute inset-0 bg-purple-500/30 rounded-full blur-xl"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <Button
            ref={buttonRef}
            onClick={handlePlaceBet}
            disabled={!betAmount || betAmount <= 0 || betAmount > availableBalance || isPlacing || dailyTickets <= 0}
            variant="eazy"
            className="w-full py-4 text-lg rounded-2xl active:scale-[0.98] font-bold"
          >
            {dailyTickets <= 0
              ? 'Pas de tickets disponibles'
              : isPlacing
                ? 'Placement en cours...'
                : isCombo
                  ? `🎯 Placer le Combo (×${comboTotalOdds.toFixed(2)})`
                  : '📌 Placer le pari'}
          </Button>

          {dailyTickets <= 0 && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-3 p-3 bg-red-500/10 border border-red-500/30 rounded-lg"
            >
              <div className="flex items-center justify-center gap-2 text-sm text-red-300">
                <Clock className="w-4 h-4" />
                <span>
                  Nouveaux tickets dans: {String(timeUntilReset.hours).padStart(2, '0')}:
                  {String(timeUntilReset.minutes).padStart(2, '0')}:
                  {String(timeUntilReset.seconds).padStart(2, '0')}
                </span>
              </div>
              <p className="text-xs text-center text-gray-400 mt-2">
                Les tickets se réinitialisent à 00h00 (heure de Paris)
              </p>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}
