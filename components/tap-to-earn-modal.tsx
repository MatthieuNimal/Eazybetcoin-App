'use client';

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/lib/auth-context';
import { earnTokens } from '@/lib/api-client';
import { supabase } from '@/lib/supabase-client';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import { Clock } from 'lucide-react';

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

interface TapEarnStatus {
  tokens_earned_today: number;
  daily_limit: number;
  remaining: number;
  is_limit_reached: boolean;
  last_tap_at: string | null;
  next_reset_at: string | null;
}

export function TapToEarnModal({ open, onOpenChange }: TapToEarnModalProps) {
  const [tapCount, setTapCount] = useState(0);
  const [activeTaps, setActiveTaps] = useState(0);
  const [floatingTexts, setFloatingTexts] = useState<FloatingText[]>([]);
  const [rotationKey, setRotationKey] = useState(0);
  const [flyingCoins, setFlyingCoins] = useState<FlyingCoin[]>([]);
  const [isCollecting, setIsCollecting] = useState(false);
  const [status, setStatus] = useState<TapEarnStatus | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { refreshProfile, updateTokensOptimistic, profile } = useAuth();

  const fetchStatus = async () => {
    try {
      setIsLoadingStatus(true);

      const { data: { session } } = await supabase.auth.getSession();

      if (!session?.access_token) {
        console.error('[TAP_TO_EARN_MODAL] No session found');
        setIsLoadingStatus(false);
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
        setStatus(data);
      } else {
        console.error('[TAP_TO_EARN_MODAL] Failed to fetch status:', response.status);
      }
    } catch (error) {
      console.error('[TAP_TO_EARN_MODAL] Error fetching status:', error);
    } finally {
      setIsLoadingStatus(false);
    }
  };

  useEffect(() => {
    if (open) {
      fetchStatus();
    }
  }, [open]);

  const formatTimeUntilReset = (resetTime: string | null) => {
    if (!resetTime) return '';

    const now = new Date();
    const reset = new Date(resetTime);
    const diff = reset.getTime() - now.getTime();

    if (diff <= 0) return 'Bientôt disponible';

    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

    return `${hours}h ${minutes}m`;
  };

  const handleTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTaps >= 3 || status?.is_limit_reached || isCollecting) return;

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
    if (isCollecting || tapCount === 0 || status?.is_limit_reached) return;

    setIsCollecting(true);
    setErrorMessage(null);

    const tapsToCollect = tapCount;

    try {
      console.log(`[Tap-to-Earn] Starting collection: ${tapsToCollect} taps`);
      console.log('[Tap-to-Earn] Current profile tokens:', profile?.tokens);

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

      const result = await earnTokens(tapsToCollect);
      console.log('[Tap-to-Earn] API result:', JSON.stringify(result));

      setStatus({
        tokens_earned_today: result.tokens_earned_today || 0,
        daily_limit: result.daily_limit || 21000,
        remaining: result.remaining || 0,
        is_limit_reached: result.is_limit_reached || false,
        last_tap_at: new Date().toISOString(),
        next_reset_at: status?.next_reset_at || null,
      });
      console.log('[Tap-to-Earn] Status updated - Gauge:', result.tokens_earned_today, '/', result.daily_limit);

      console.log('[Tap-to-Earn] Refreshing profile...');
      await refreshProfile();
      console.log('[Tap-to-Earn] Profile refreshed, new balance:', result.new_balance);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tokens-earned', {
          detail: { amount: result.tokens_earned || 0 }
        }));
      }

      await new Promise(resolve => setTimeout(resolve, 1500));

      setFlyingCoins([]);
      setTapCount(0);
      setIsCollecting(false);

      console.log('[Tap-to-Earn] Collection complete');
    } catch (error: any) {
      console.error('[Tap-to-Earn] Error earning tokens:', error);
      console.error('[Tap-to-Earn] Error details:', error.message);

      let errorMsg = 'Erreur lors de la récupération des jetons';

      if (error.message?.includes('UNAUTHORIZED') || error.message?.includes('connecté')) {
        errorMsg = 'Tu dois être connecté pour gagner des jetons';
      } else if (error.message?.includes('LIMIT_REACHED') || error.message?.includes('limite')) {
        errorMsg = 'Limite quotidienne atteinte';
      } else if (error.message) {
        errorMsg = error.message;
      }

      setErrorMessage(errorMsg);
      setFlyingCoins([]);
      setIsCollecting(false);
    }
  };

  const progressPercentage = status
    ? (status.tokens_earned_today / status.daily_limit) * 100
    : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 border-2 border-slate-700/50 text-white max-w-md backdrop-blur-xl shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-3xl font-bold text-center bg-gradient-to-r from-yellow-200 via-yellow-400 to-yellow-200 bg-clip-text text-transparent">
            Gagnez des Jetons
          </DialogTitle>
          <p className="text-slate-400 text-center text-sm mt-2">
            {status?.is_limit_reached
              ? 'Limite quotidienne atteinte'
              : 'Tapez rapidement pour accumuler des récompenses'}
          </p>
        </DialogHeader>

        {isLoadingStatus ? (
          <div className="py-20 flex items-center justify-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-yellow-400"></div>
          </div>
        ) : (
          <>
            <div className="mb-6 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-300 font-medium">
                  {status?.tokens_earned_today?.toLocaleString('fr-FR') || 0} / {status?.daily_limit?.toLocaleString('fr-FR') || 21000} jetons
                </span>
                {status?.next_reset_at && (
                  <div className="flex items-center gap-1 text-slate-400">
                    <Clock className="w-3 h-3" />
                    <span className="text-xs">{formatTimeUntilReset(status.next_reset_at)}</span>
                  </div>
                )}
              </div>

              <div className="relative w-full h-3 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
                <motion.div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-yellow-400 via-orange-500 to-red-500 rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPercentage}%` }}
                  transition={{ duration: 0.5, ease: 'easeOut' }}
                />
                {progressPercentage >= 100 && (
                  <motion.div
                    className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                    animate={{
                      x: ['-100%', '100%'],
                    }}
                    transition={{
                      duration: 1.5,
                      repeat: Infinity,
                      ease: 'linear',
                    }}
                  />
                )}
              </div>

              {status?.is_limit_reached && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-center"
                >
                  <p className="text-red-400 text-sm font-semibold">
                    Limite quotidienne atteinte
                  </p>
                  <p className="text-slate-400 text-xs mt-1">
                    Revenez demain pour gagner plus de jetons
                  </p>
                </motion.div>
              )}

              {errorMessage && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-center"
                >
                  <p className="text-red-400 text-sm font-semibold">
                    {errorMessage}
                  </p>
                </motion.div>
              )}
            </div>

            <div className="py-10">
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
            className="relative mx-auto w-56 h-56 rounded-full cursor-pointer select-none flex items-center justify-center overflow-visible"
            style={{
              userSelect: 'none',
            }}
            whileHover={{
              scale: 1.02,
            }}
            whileTap={{
              scale: 0.98,
            }}
          >
            <div className="absolute inset-0 rounded-full bg-gradient-to-br from-yellow-400/30 via-orange-400/20 to-red-400/30 blur-2xl animate-pulse"></div>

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

          {!status?.is_limit_reached && (
            <motion.p
              className="text-center text-slate-400 mt-8 text-sm font-medium"
              animate={{
                opacity: [0.5, 1, 0.5],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            >
              Tapez sur le logo pour gagner des jetons
            </motion.p>
          )}

          {(tapCount > 0 || isCollecting) && !status?.is_limit_reached && (
            <motion.div
              className="flex justify-center mt-6"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              <motion.button
                onClick={handleCollect}
                className="relative px-6 py-3 text-white font-bold text-sm rounded-full overflow-hidden shadow-lg disabled:opacity-70 disabled:cursor-not-allowed"
                style={{
                  background: 'linear-gradient(135deg, #C1322B, #8A2BE2, #007BFF)',
                }}
                whileHover={!isCollecting ? {
                  scale: 1.05,
                  background: 'linear-gradient(135deg, #E03E34, #A040F0, #1A8FFF)',
                  boxShadow: '0 0 25px rgba(138, 43, 226, 0.7), 0 10px 30px rgba(0, 0, 0, 0.4)',
                } : {}}
                whileTap={!isCollecting ? {
                  scale: 0.95,
                } : {}}
                disabled={isCollecting}
              >
                {isCollecting ? (
                  <span className="relative z-10 flex items-center gap-2">
                    <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Récupération...
                  </span>
                ) : (
                  <span className="relative z-10">Récupérer tes jetons</span>
                )}
              </motion.button>
            </motion.div>
          )}
        </div>
          </>
        )}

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
