'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';

interface SplashScreenProps {
  onComplete?: () => void;
  minDuration?: number;
}

export function SplashScreen({ onComplete, minDuration = 1500 }: SplashScreenProps) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(() => {
        onComplete?.();
      }, 500);
    }, minDuration);

    return () => clearTimeout(timer);
  }, [minDuration, onComplete]);

  if (!isVisible) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden"
      style={{
        background: 'linear-gradient(150deg, #0A1628 0%, #0D2045 45%, #0A1A3A 100%)',
        animation: isVisible ? 'none' : 'fadeOut 0.5s ease-out forwards',
      }}
    >
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div style={{
          position: 'absolute',
          top: '-15%',
          left: '-15%',
          width: '65%',
          height: '65%',
          background: 'radial-gradient(ellipse, rgba(47, 107, 255, 0.45) 0%, transparent 65%)',
          filter: 'blur(50px)',
        }} />
        <div style={{
          position: 'absolute',
          top: '5%',
          left: '0%',
          width: '45%',
          height: '55%',
          background: 'linear-gradient(140deg, rgba(47, 107, 255, 0.18) 0%, transparent 55%)',
          transform: 'rotate(-25deg)',
          filter: 'blur(35px)',
        }} />
        <div style={{
          position: 'absolute',
          bottom: '5%',
          left: '10%',
          width: '50%',
          height: '30%',
          background: 'linear-gradient(140deg, rgba(47, 107, 255, 0.12) 0%, transparent 55%)',
          transform: 'rotate(-15deg)',
          filter: 'blur(40px)',
        }} />
        <div style={{
          position: 'absolute',
          bottom: '-20%',
          right: '-10%',
          width: '55%',
          height: '55%',
          background: 'radial-gradient(ellipse, rgba(15, 44, 109, 0.5) 0%, transparent 65%)',
          filter: 'blur(60px)',
        }} />
      </div>
      <style jsx>{`
        @keyframes fadeOut {
          from {
            opacity: 1;
          }
          to {
            opacity: 0;
          }
        }
        @keyframes fadeIn {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }
        @keyframes pulse {
          0%, 100% {
            transform: scale(1);
            opacity: 1;
          }
          50% {
            transform: scale(1.05);
            opacity: 0.8;
          }
        }
        @keyframes spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
        @keyframes scaleIn {
          from {
            transform: scale(0.8);
            opacity: 0;
          }
          to {
            transform: scale(1);
            opacity: 1;
          }
        }
      `}</style>

      <div className="flex flex-col items-center justify-center gap-6">
        <div
          className="relative"
          style={{
            animation: 'scaleIn 0.5s ease-out, pulse 2s ease-in-out infinite',
          }}
        >
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#C1322B] via-[#8A2BE2] to-[#007BFF] rounded-full blur-2xl opacity-50"
            style={{
              animation: 'pulse 2s ease-in-out infinite',
            }}
          />

          <div className="relative">
            <Image
              src="/logo_ezbc_ copy copy.png"
              alt="EazyBet Logo"
              width={120}
              height={120}
              className="rounded-full shadow-2xl"
              priority
            />
          </div>
        </div>

        <div className="flex flex-col items-center gap-3">
          <h1
            className="text-4xl font-bold text-white"
            style={{
              animation: 'scaleIn 0.5s ease-out 0.2s backwards',
            }}
          >
            EazyBet
          </h1>

          <p
            className="text-white/70 text-sm"
            style={{
              animation: 'scaleIn 0.5s ease-out 0.3s backwards',
            }}
          >
            Entrez dans le match et gagnez votre première crypto
          </p>

          <div
            className="flex gap-1 mt-4"
            style={{
              animation: 'scaleIn 0.5s ease-out 0.4s backwards',
            }}
          >
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="w-2 h-2 bg-gradient-to-r from-[#C1322B] via-[#8A2BE2] to-[#007BFF] rounded-full"
                style={{
                  animation: `pulse 1.5s ease-in-out infinite`,
                  animationDelay: `${i * 0.2}s`,
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
