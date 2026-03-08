'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Chrome as Home, User, Trophy, Gift, Target } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';

const mainNavItems = [
  { icon: Home, label: 'Home', path: '/' },
  { icon: Trophy, label: 'Classement', path: '/classement' },
  { icon: Gift, label: 'Airdrop', path: '/airdrop' },
  { icon: User, label: 'Profil', path: '/profil' },
];

const challengeItem = { icon: Target, label: 'Challenges', path: '/challenges' };

export function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [isVisible, setIsVisible] = useState(false);
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleScroll = () => {
      setIsVisible(true);

      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }

      scrollTimeoutRef.current = setTimeout(() => {
        setIsVisible(false);
      }, 2000);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, []);

  const renderNavButton = (item: typeof mainNavItems[0], compact = false) => {
    const Icon = item.icon;
    const isActive = pathname === item.path;

    return (
      <button
        key={item.path}
        onClick={() => router.push(item.path)}
        className={`flex flex-col items-center gap-0.5 ${compact ? 'px-4 py-2' : 'px-3 py-1.5'} rounded-full transition-all active:scale-95
          ${isActive ? 'text-[#C1322B]' : 'text-white/70 hover:text-white'}`}
      >
        <div className={`${compact ? 'p-2' : 'p-1.5'} rounded-full ${isActive ? 'bg-[#C1322B]/10' : ''}`}>
          <Icon size={compact ? 24 : 22} strokeWidth={isActive ? 2.5 : 2} />
        </div>
        <span className={`${compact ? 'text-[10px]' : 'text-[9px]'} font-semibold`}>{item.label}</span>
      </button>
    );
  };

  return (
    <div
      className={`fixed bottom-0 left-0 right-0 z-50 px-4 pb-4 transition-transform duration-300 ease-in-out ${
        isVisible ? 'translate-y-0' : 'translate-y-full'
      }`}
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
    >
      <div className="max-w-2xl mx-auto flex items-center justify-center gap-3">
        {/* Main navigation pill */}
        <div className="flex-1 flex items-center justify-around px-2 py-1.5 rounded-full bg-black/40 backdrop-blur-xl border border-white/10 shadow-lg shadow-black/20">
          {mainNavItems.map((item) => renderNavButton(item))}
        </div>

        {/* Challenges pill - separated */}
        <div className="flex items-center justify-center px-2 py-1.5 rounded-full bg-black/40 backdrop-blur-xl border border-white/10 shadow-lg shadow-black/20 min-w-[80px]">
          {renderNavButton(challengeItem, true)}
        </div>
      </div>
    </div>
  );
}
