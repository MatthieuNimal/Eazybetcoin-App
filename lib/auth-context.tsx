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
  signUp: (email: string, password: string, username: string, referrerId?: string | null) => Promise<{ error: string | null; data?: { user: any; needsEmailConfirmation?: boolean } }>;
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
        // CRITICAL: Profile doesn't exist - create it immediately
        console.error('[fetchProfile] ⚠️ CRITICAL: No profile found for user:', userId);
        console.log('[fetchProfile] Creating profile automatically to prevent app crash...');

        // Get user metadata for username and referrer
        const { data: { user } } = await supabase.auth.getUser();
        const username = user?.user_metadata?.username || `user_${userId.substring(0, 8)}`;
        const referrerId = user?.user_metadata?.referrer_id || null;

        const { data: newProfile, error: createError } = await supabase
          .from('profiles')
          .insert({
            id: userId,
            username: username,
            referrer_id: referrerId,
            tokens: 1000,
            diamonds: 0,
          })
          .select()
          .single();

        if (createError) {
          console.error('[fetchProfile] ❌ Failed to create profile:', createError);
          // Force logout to prevent app crash
          console.log('[fetchProfile] Forcing logout due to profile creation failure...');
          await supabase.auth.signOut();
          setUser(null);
          setProfile(null);
          useCacheStore.getState().clearCache();
          sessionStorage.removeItem('eazybet_session_active');
          localStorage.clear();
          return;
        }

        console.log('[fetchProfile] ✅ Profile created successfully:', newProfile);
        setProfile(newProfile);
        useCacheStore.getState().setProfileCache(newProfile, userId);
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
        await fetchProfile(data.user.id);
      }

      return { error: null };
    } catch (err: any) {
      return { error: err.message || 'An error occurred during sign in' };
    }
  };

  const signUp = async (email: string, password: string, username: string, referrerId?: string | null) => {
    try {
      // Use API route to ensure emailRedirectTo is set correctly
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          username,
          referrerId,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        return { error: result.error || 'Registration failed' };
      }

      // Return data including needsEmailConfirmation flag
      return {
        error: null,
        data: {
          user: result.user,
          needsEmailConfirmation: result.needsEmailConfirmation,
        },
      };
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
