'use client';

import { createContext, useContext, useEffect, useState, ReactNode, useRef, useCallback } from 'react';
import { supabase } from './supabase-client';
import type { User } from '@supabase/supabase-js';
import type { Profile } from './supabase-client';
import { useCacheStore } from './store';

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, username: string, referrerId?: string | null) => Promise<{ error: string | null; data?: { user: User | null } }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateTokensOptimistic: (amount: number) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const refreshTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const fetchProfile = useCallback(async (userId: string, forceRefresh: boolean = false, useCache: boolean = true) => {
    try {
      console.log(`[fetchProfile] Fetching profile for user ${userId}, forceRefresh: ${forceRefresh}, useCache: ${useCache}`);

      if (!forceRefresh && useCache) {
        // CRITICAL: Pass userId to validate cache belongs to this user
        const cachedProfile = useCacheStore.getState().getProfileCache(userId);
        if (cachedProfile) {
          console.log('[fetchProfile] Using cached profile for user:', userId);
          setProfile(cachedProfile);
          return;
        }
      }

      console.log('[fetchProfile] Fetching from API for user:', userId);
      // CRITICAL: Always filter by userId to get only this user's profile
      const query = supabase
        .from('profiles')
        .select('*')
        .eq('id', userId);

      const { data, error } = await query.maybeSingle();

      if (error) {
        console.error('[fetchProfile] Error:', error);
        return;
      }

      if (data) {
        console.log(`[fetchProfile] Loaded profile for ${data.username} (${userId})`);
        console.log('[fetchProfile] Setting profile state...');
        setProfile({ ...data });
        // CRITICAL: Store userId with cached data
        useCacheStore.getState().setProfileCache(data, userId);
        console.log('[fetchProfile] Profile state and cache updated');
      } else {
        console.log('[fetchProfile] No profile data returned for user:', userId);
      }
    } catch (err) {
      console.error('[fetchProfile] Exception:', err);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    console.log('[refreshProfile] Called, user:', user?.id);

    if (refreshTimeoutRef.current) {
      console.log('[refreshProfile] Debouncing - clearing previous timeout');
      clearTimeout(refreshTimeoutRef.current);
    }

    refreshTimeoutRef.current = setTimeout(async () => {
      if (user) {
        console.log('[refreshProfile] Executing refresh after debounce');
        await fetchProfile(user.id, true, false);
      } else {
        console.log('[refreshProfile] No user to refresh');
      }
    }, 500);
  }, [user]);

  const updateTokensOptimistic = useCallback((amount: number) => {
    if (profile) {
      const newTokens = profile.tokens + amount;
      console.log(`[Optimistic Update] Current: ${profile.tokens}, Adding: ${amount}, New: ${newTokens}`);
      setProfile({
        ...profile,
        tokens: newTokens
      });
    }
  }, [profile]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchProfile(session.user.id);
      }
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      (async () => {
        setUser(session?.user ?? null);
        if (session?.user) {
          await fetchProfile(session.user.id);
        } else {
          setProfile(null);
        }
        setLoading(false);
      })();
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        return { error: error.message };
      }

      if (data.user) {
        // Process referral rewards on first login if applicable
        try {
          const { data: tempProfile } = await supabase
            .from('profiles')
            .select('referrer_id, referral_reward_claimed')
            .eq('id', data.user.id)
            .maybeSingle();

          if (tempProfile?.referrer_id && !tempProfile?.referral_reward_claimed) {
            const { data: rewardData, error: rewardError } = await supabase
              .rpc('process_referral_rewards_on_login', { p_user_id: data.user.id });

            if (!rewardError && rewardData?.success) {
              console.log('Referral rewards processed on login:', rewardData);
            }
          }
        } catch (rewardErr) {
          console.error('Exception processing referral rewards:', rewardErr);
        }

        await fetchProfile(data.user.id);
      }

      return { error: null };
    } catch (err: any) {
      return { error: err.message || 'An error occurred during sign in' };
    }
  };

  const signUp = async (email: string, password: string, username: string, referrerId?: string | null) => {
    try {
      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('username')
        .eq('username', username)
        .maybeSingle();

      if (existingProfile) {
        return { error: 'Username already taken' };
      }

      const metadata: any = { username };
      if (referrerId) {
        metadata.referrer_id = referrerId;
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: metadata,
        },
      });

      if (error) {
        return { error: error.message };
      }

      if (data.user) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        await fetchProfile(data.user.id);
      }

      return { error: null, data: { user: data.user } };
    } catch (err: any) {
      return { error: err.message || 'An error occurred during sign up' };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    // CRITICAL: Clear all caches to prevent profile leaking between sessions
    useCacheStore.getState().clearCache();
    sessionStorage.removeItem('eazybet_session_active');
    localStorage.clear(); // Clear any localStorage that might persist user data
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn, signUp, signOut, refreshProfile, updateTokensOptimistic }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
