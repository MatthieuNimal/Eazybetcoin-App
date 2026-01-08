'use client';

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/lib/auth-context';
import { earnTokens } from '@/lib/api-client';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import { AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase-client';

interface TapToEarnModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface FloatingText {
  id: number;
  x: number;
  y: number;
}

interface FlyingCoin {
  id: number;
  startX: number;
  startY: number;
}

export function TapToEarnModal({ open, onOpenChange }: TapToEarnModalProps) {
  const [tapCount, setTapCount] = useState(0);
  const [activeTaps, setActiveTaps] = useState(0);
  const [floatingTexts, setFloatingTexts] = useState<FloatingText[]>([]);
  const [rotationKey, setRotationKey] = useState(0);
  const [flyingCoins, setFlyingCoins] = useState<FlyingCoin[]>([]);
  const [isCollecting, setIsCollecting] = useState(false);
  const [showButton, setShowButton] = useState(true);
  const [tokensEarnedToday, setTokensEarnedToday] = useState(0);
  const [tokensRemainingToday, setTokensRemainingToday] = useState(21000);
  const [maxTokensPerDay, setMaxTokensPerDay] = useState(21000);
  const [isLimitReached, setIsLimitReached] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const { refreshProfile, updateTokensOptimistic, profile } = useAuth();

  useEffect(() => {
    if (open) {
      fetchTapStats();
    }
  }, [open]);

  const fetchTapStats = async () => {
    try {
      setIsLoading(true);

      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        console.warn('No session token found');
        setTokensEarnedToday(0);
        setTokensRemainingToday(21000);
        setIsLimitReached(false);
        setIsLoading(false);
        return;
      }

      const response = await fetch('/api/user/tap-earn', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
      });

      if (response.ok) {
        const result = await response.json();
        const data = result.data || result;
        setTokensEarnedToday(data.tokens_earned_today || 0);
        setTokensRemainingToday(data.tokens_remaining_today || 21000);
        setMaxTokensPerDay(data.max_tokens_per_day || 21000);
        setIsLimitReached(data.is_limit_reached || false);
        setErrorMessage('');
        console.log('[fetchTapStats] Stats loaded:', data);
      } else {
        console.error('Failed to fetch tap stats:', response.status);
        setTokensEarnedToday(0);
        setTokensRemainingToday(21000);
        setIsLimitReached(false);
      }
    } catch (error) {
      console.error('Error fetching tap stats:', error);
      setTokensEarnedToday(0);
      setTokensRemainingToday(21000);
      setIsLimitReached(false);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTaps >= 3 || isLimitReached || isLoading) return;

    setTapCount((prev) => prev + 1);
    setActiveTaps((prev) => prev + 1);
    setRotationKey((prev) => prev + 1);

    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const newFloatingText: FloatingText = {
      id: Date.now() + Math.random(),
      x,
      y,
    };

    setFloatingTexts((prev) => [...prev, newFloatingText]);

    const ripple = document.createElement('div');
    ripple.className = 'tap-ripple';
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    e.currentTarget.appendChild(ripple);
    setTimeout(() => ripple.remove(), 600);

    setTimeout(() => {
      setFloatingTexts((prev) => prev.filter((text) => text.id !== newFloatingText.id));
    }, 800);

    setTimeout(() => {
      setActiveTaps((prev) => Math.max(0, prev - 1));
    }, 300);
  };

  const handleCollect = async () => {
    if (isCollecting || tapCount === 0) return;

    setIsCollecting(true);
    setShowButton(false);
    setErrorMessage('');

    const tokensToEarn = tapCount * 1;

    try {
      console.log(`[Tap-to-Earn] Starting collection: ${tapCount} taps = ${tokensToEarn} tokens`);
      console.log('[Tap-to-Earn] Current profile tokens:', profile?.tokens);

      const result = await earnTokens(tapCount);
      console.log('[Tap-to-Earn] ===== API RESULT =====');
      console.log('[Tap-to-Earn] Result:', JSON.stringify(result));
      console.log('[Tap-to-Earn] Result type:', typeof result);
      console.log('[Tap-to-Earn] Result keys:', result ? Object.keys(result) : 'null');

      if (result && result.tokens_earned_today !== undefined) {
        console.log('[Tap-to-Earn] Updating stats:', {
          earned: result.tokens_earned_today,
          remaining: result.tokens_remaining_today,
        });
        setTokensEarnedToday(result.tokens_earned_today);
        setTokensRemainingToday(result.tokens_remaining_today);
        if (result.tokens_remaining_today <= 0) {
          setIsLimitReached(true);
        }
      } else {
        console.error('[Tap-to-Earn] Invalid result structure:', result);
      }

      console.log('[Tap-to-Earn] Refreshing profile...');
      await refreshProfile();
      console.log('[Tap-to-Earn] Profile refreshed, new balance should be:', result?.new_balance);

      const coinCount = 5;
      const newCoins: FlyingCoin[] = [];

      for (let i = 0; i < coinCount; i++) {
        newCoins.push({
          id: Date.now() + Math.random() + i,
          startX: 0,
          startY: 0,
        });
      }

      setFlyingCoins(newCoins);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tokens-earned', {
          detail: { amount: tokensToEarn }
        }));
      }

      await new Promise(resolve => setTimeout(resolve, 1500));

      setFlyingCoins([]);
      setIsCollecting(false);
      setTapCount(0);
      setShowButton(true);
      onOpenChange(false);

      console.log('[Tap-to-Earn] Collection complete');
    } catch (error: any) {
      console.error('[Tap-to-Earn] ===== ERROR CAUGHT =====');
      console.error('[Tap-to-Earn] Error object:', error);
      console.error('[Tap-to-Earn] Error message:', error.message);
      console.error('[Tap-to-Earn] Error stack:', error.stack);

      if (error.message && error.message.includes('Limite quotidienne atteinte')) {
        console.log('[Tap-to-Earn] Daily limit reached, showing error message');
        setErrorMessage(error.message);
        setIsLimitReached(true);
        await fetchTapStats();
      } else {
        console.log('[Tap-to-Earn] Other error occurred');
        setErrorMessage(error.message || 'Une erreur est survenue');
      }

      setIsCollecting(false);
      setShowButton(true);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 border-2 border-slate-700/50 text-white max-w-md backdrop-blur-xl shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-3xl font-bold text-center bg-gradient-to-r from-yellow-200 via-yellow-400 to-yellow-200 bg-clip-text text-transparent">
            Gagnez des Jetons
          </DialogTitle>
          <p className="text-slate-400 text-center text-sm mt-2">
            Tapez rapidement pour accumuler des récompenses
          </p>
          {!isLoading && (
            <div className="mt-4 p-3 bg-gradient-to-r from-purple-500/10 to-blue-500/10 border border-purple-500/30 rounded-xl">
              <div className="flex items-center justify-between mb-2">
                <span className="text-slate-300 text-xs font-semibold">Tap-to-Earn aujourd&apos;hui :</span>
                <span className={`text-sm font-bold ${isLimitReached ? 'text-red-400' : 'text-purple-400'}`}>
                  {tokensEarnedToday.toLocaleString()} / {maxTokensPerDay.toLocaleString()}
                </span>
              </div>
              <div className="w-full h-2 bg-slate-700/50 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    isLimitReached
                      ? 'bg-gradient-to-r from-red-500 to-orange-500'
                      : 'bg-gradient-to-r from-purple-500 to-blue-500'
                  }`}
                  style={{ width: `${Math.min((tokensEarnedToday / maxTokensPerDay) * 100, 100)}%` }}
                />
              </div>
              {!isLimitReached && tokensRemainingToday < 1000 && (
                <p className="text-amber-400 text-xs mt-2 text-center">
                  Plus que {tokensRemainingToday.toLocaleString()} jetons disponibles aujourd&apos;hui
                </p>
              )}
            </div>
          )}
        </DialogHeader>

        <div className="py-10">
          {errorMessage && (
            <div className="mb-6 p-4 bg-gradient-to-r from-red-500/10 to-orange-500/10 border border-red-500/30 rounded-xl">
              <div className="flex items-start gap-3">
                <AlertCircle size={20} className="text-red-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-red-400 text-sm font-semibold mb-1">Limite quotidienne atteinte</p>
                  <p className="text-slate-300 text-xs leading-relaxed">{errorMessage}</p>
                </div>
              </div>
            </div>
          )}

          {isLimitReached && !errorMessage && (
            <div className="mb-6 p-4 bg-gradient-to-r from-red-500/10 to-orange-500/10 border border-red-500/30 rounded-xl">
              <div className="flex items-start gap-3">
                <AlertCircle size={20} className="text-red-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-red-400 text-sm font-semibold mb-1">Limite quotidienne atteinte</p>
                  <p className="text-slate-300 text-xs leading-relaxed">
                    Tu as gagné le maximum de <span className="font-bold">{maxTokensPerDay.toLocaleString()} jetons</span> aujourd&apos;hui via Tap-to-Earn. Reviens demain ou continue à gagner des jetons grâce aux paris.
                  </p>
                </div>
              </div>
            </div>
          )}

          <motion.div
            className="text-center mb-8 relative"
            animate={{
              scale: tapCount > 0 ? [1, 1.05, 1] : 1,
            }}
            transition={{ duration: 0.3 }}
          >
            <div className="absolute inset-0 blur-2xl bg-yellow-400/20 rounded-full"></div>
            <p className="text-6xl font-black bg-gradient-to-br from-yellow-300 via-yellow-400 to-orange-500 bg-clip-text text-transparent drop-shadow-lg relative z-10">
              {tapCount}
            </p>
            <p className="text-slate-400 mt-3 text-sm font-medium tracking-wide uppercase relative z-10">
              Jetons gagnés
            </p>
          </motion.div>

          <motion.div
            onClick={handleTap}
            className={`relative mx-auto w-56 h-56 rounded-full select-none flex items-center justify-center overflow-visible ${
              isLimitReached || isLoading ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
            }`}
            style={{
              userSelect: 'none',
            }}
            whileHover={!isLimitReached && !isLoading ? {
              scale: 1.02,
            } : {}}
            whileTap={!isLimitReached && !isLoading ? {
              scale: 0.98,
            } : {}}
          >
            <div className={`absolute inset-0 rounded-full blur-2xl ${
              isLimitReached ? 'bg-gradient-to-br from-red-400/20 via-orange-400/10 to-red-400/20' : 'bg-gradient-to-br from-yellow-400/30 via-orange-400/20 to-red-400/30 animate-pulse'
            }`}></div>

            <motion.div
              key={rotationKey}
              className="absolute inset-0 rounded-full flex items-center justify-center bg-gradient-to-br from-white to-slate-100 p-8 shadow-2xl"
              style={{
                boxShadow: '0 0 0 4px rgba(245, 193, 68, 0.2), 0 20px 60px rgba(0, 0, 0, 0.5)',
              }}
              initial={{
                scale: 1,
              }}
              animate={{
                rotateZ: 360,
                scale: [1, 1.1, 1],
                boxShadow: [
                  '0 0 0 4px rgba(245, 193, 68, 0.2), 0 20px 60px rgba(0, 0, 0, 0.5)',
                  '0 0 0 8px rgba(245, 193, 68, 0.5), 0 0 80px rgba(245, 193, 68, 0.6), 0 20px 80px rgba(0, 0, 0, 0.5)',
                  '0 0 0 4px rgba(245, 193, 68, 0.2), 0 20px 60px rgba(0, 0, 0, 0.5)',
                ],
              }}
              transition={{
                duration: 0.3,
                ease: 'easeInOut',
              }}
            >
              <Image
                src="/Logo EZBC .png"
                alt="EZBC Logo"
                width={160}
                height={160}
                className="pointer-events-none drop-shadow-lg"
                priority
              />
            </motion.div>

            <AnimatePresence>
              {floatingTexts.map((text) => (
                <motion.div
                  key={text.id}
                  className="absolute text-3xl font-black pointer-events-none"
                  style={{
                    left: text.x,
                    top: text.y,
                    background: 'linear-gradient(135deg, #FDE047, #FACC15, #F59E0B)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    filter: 'drop-shadow(0 0 12px rgba(245, 193, 68, 0.9))',
                  }}
                  initial={{
                    opacity: 1,
                    y: 0,
                    scale: 0.8,
                  }}
                  animate={{
                    opacity: 0,
                    y: -50,
                    scale: 1.4,
                  }}
                  exit={{
                    opacity: 0,
                  }}
                  transition={{
                    duration: 0.8,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                >
                  +1
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>

          <motion.p
            className="text-center text-slate-400 mt-8 text-sm font-medium"
            animate={!isLimitReached ? {
              opacity: [0.5, 1, 0.5],
            } : {}}
            transition={{
              duration: 2,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          >
            {isLimitReached
              ? 'Limite quotidienne atteinte - Reviens demain !'
              : 'Tapez sur le logo pour gagner des jetons'}
          </motion.p>

          {tapCount > 0 && showButton && (
            <motion.div
              className="flex justify-center mt-6"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              <motion.button
                onClick={handleCollect}
                className="relative px-6 py-3 text-white font-bold text-sm rounded-full overflow-hidden shadow-lg"
                style={{
                  background: 'linear-gradient(135deg, #C1322B, #8A2BE2, #007BFF)',
                }}
                whileHover={{
                  scale: 1.05,
                  background: 'linear-gradient(135deg, #E03E34, #A040F0, #1A8FFF)',
                  boxShadow: '0 0 25px rgba(138, 43, 226, 0.7), 0 10px 30px rgba(0, 0, 0, 0.4)',
                }}
                whileTap={{
                  scale: 0.95,
                }}
                disabled={isCollecting}
              >
                <span className="relative z-10">Récupérer tes jetons</span>
              </motion.button>
            </motion.div>
          )}
        </div>

        <AnimatePresence>
          {flyingCoins.map((coin, index) => (
            <motion.div
              key={coin.id}
              className="absolute w-6 h-6 rounded-full pointer-events-none z-50"
              style={{
                background: 'linear-gradient(135deg, #FDE047, #F59E0B)',
                boxShadow: '0 0 15px rgba(245, 193, 68, 0.8)',
                left: '50%',
                bottom: '20%',
              }}
              initial={{
                opacity: 1,
                x: 0,
                y: 0,
                scale: 0.5,
              }}
              animate={{
                opacity: 0,
                x: 200 + index * 10,
                y: -250 - index * 15,
                scale: 1.2,
              }}
              exit={{
                opacity: 0,
              }}
              transition={{
                duration: 0.8,
                delay: index * 0.1,
                ease: 'easeOut',
              }}
            />
          ))}
        </AnimatePresence>

        <style jsx>{`
          .tap-ripple {
            position: absolute;
            border-radius: 50%;
            background: radial-gradient(circle, rgba(245, 193, 68, 0.8) 0%, rgba(255, 107, 0, 0.4) 50%, transparent 100%);
            width: 30px;
            height: 30px;
            animation: ripple-animation 0.6s ease-out;
            pointer-events: none;
            transform: translate(-50%, -50%);
            filter: blur(4px);
          }

          @keyframes ripple-animation {
            0% {
              transform: translate(-50%, -50%) scale(0);
              opacity: 1;
            }
            50% {
              opacity: 0.8;
            }
            100% {
              transform: translate(-50%, -50%) scale(5);
              opacity: 0;
            }
          }
        `}</style>
      </DialogContent>
    </Dialog>
  );
}
