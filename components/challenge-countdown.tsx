'use client';

import { useEffect, useState } from 'react';
import { calculateTimeRemaining } from '@/lib/challenge-utils';
import { Clock } from 'lucide-react';

interface CountdownProps {
  endDate: string;
  compact?: boolean;
}

export function ChallengeCountdown({ endDate, compact = false }: CountdownProps) {
  const [timeLeft, setTimeLeft] = useState(calculateTimeRemaining(endDate));

  useEffect(() => {
    const updateCountdown = () => {
      setTimeLeft(calculateTimeRemaining(endDate));
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);

    return () => clearInterval(interval);
  }, [endDate]);

  if (timeLeft.total <= 0) {
    return (
      <div className="text-orange-500 font-semibold flex items-center gap-2">
        <Clock size={16} />
        <span>Terminé</span>
      </div>
    );
  }

  if (compact) {
    return (
      <div className="text-white font-bold flex items-center gap-1.5">
        <Clock size={14} className="text-orange-400" />
        <span className="text-xs">{timeLeft.formatted}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <Clock size={20} className="text-orange-400" />
      <div className="flex gap-2">
        {timeLeft.days > 0 && (
          <div className="text-center px-3 py-2 rounded-lg bg-white/5">
            <div className="text-xl font-bold text-white">{timeLeft.days}</div>
            <div className="text-xs text-white/50">jour{timeLeft.days > 1 ? 's' : ''}</div>
          </div>
        )}
        <div className="text-center px-3 py-2 rounded-lg bg-white/5">
          <div className="text-xl font-bold text-white">{timeLeft.hours}</div>
          <div className="text-xs text-white/50">h</div>
        </div>
        <div className="text-center px-3 py-2 rounded-lg bg-white/5">
          <div className="text-xl font-bold text-white">{timeLeft.minutes}</div>
          <div className="text-xs text-white/50">min</div>
        </div>
        <div className="text-center px-3 py-2 rounded-lg bg-white/5">
          <div className="text-xl font-bold text-white">{timeLeft.seconds}</div>
          <div className="text-xs text-white/50">sec</div>
        </div>
      </div>
    </div>
  );
}
