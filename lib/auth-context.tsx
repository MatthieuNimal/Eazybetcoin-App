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
        await fetchProfile(data.user.id);
      }

      return { error: null };
    } catch (err: any) {
      return { error: err.message || 'An error occurred during sign in' };
    }
  };

  const signUp = async (email: string, password: string, username: string, referrerId?: string | null) => {
    try {
      console.log('[signUp] ===== START SIGNUP =====');
      console.log('[signUp] Email:', email);
      console.log('[signUp] Username:', username);
      console.log('[signUp] Has referrerId:', !!referrerId);

      console.log('[signUp] Checking if username exists...');
      const { data: existingProfile, error: checkError } = await supabase
        .from('profiles')
        .select('username')
        .eq('username', username)
        .maybeSingle();

      if (checkError) {
        console.error('[signUp] Error checking username:', checkError);
      }

      if (existingProfile) {
        console.log('[signUp] Username already taken');
        return { error: 'Username already taken' };
      }

      console.log('[signUp] Username available, proceeding...');

      const metadata: any = { username };
      if (referrerId) {
        metadata.referrer_id = referrerId;
      }

      const redirectUrl = typeof window !== 'undefined'
        ? `${window.location.origin}/auth/callback`
        : 'https://eazybetcoin.netlify.app/auth/callback';

      console.log('[signUp] Redirect URL:', redirectUrl);
      console.log('[signUp] Metadata:', metadata);
      console.log('[signUp] Calling supabase.auth.signUp...');

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: metadata,
          emailRedirectTo: redirectUrl,
        },
      });

      console.log('[signUp] Supabase response received');
      console.log('[signUp] Error:', error?.message || 'none');
      console.log('[signUp] User created:', !!data.user);
      console.log('[signUp] User ID:', data.user?.id || 'none');
      console.log('[signUp] Session:', !!data.session);
      console.log('[signUp] User email confirmed:', data.user?.email_confirmed_at ? 'yes' : 'no');

      if (error) {
        console.error('[signUp] Supabase error details:', {
          message: error.message,
          status: error.status,
          name: error.name
        });
        return { error: error.message };
      }

      if (!data.user) {
        console.error('[signUp] No user in response data!');
        return { error: 'Failed to create user account' };
      }

      console.log('[signUp] User created successfully, waiting 2s for trigger...');
      await new Promise(resolve => setTimeout(resolve, 2000));

      console.log('[signUp] Checking if profile was created by trigger...');
      const { data: profileCheck, error: profileCheckError } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', data.user.id)
        .maybeSingle();

      if (profileCheckError) {
        console.error('[signUp] Error checking profile:', profileCheckError);
      }

      if (!profileCheck) {
        console.warn('[signUp] Profile NOT created by trigger, creating fallback profile via API...');

        if (!data.session?.access_token) {
          console.error('[signUp] No session available to create profile. User needs to confirm email first.');
          return {
            error: null,
            data: { user: data.user }
          };
        }

        try {
          const response = await fetch('/api/auth/create-profile', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              userId: data.user.id,
              username,
              referrerId: referrerId || null,
              accessToken: data.session.access_token,
            }),
          });

          const result = await response.json();

          if (!response.ok) {
            console.error('[signUp] API fallback profile creation failed:', result);
            return { error: 'User created but profile setup failed. Please contact support.' };
          }

          console.log('[signUp] Fallback profile created successfully via API');
        } catch (insertErr: any) {
          console.error('[signUp] Exception during fallback profile creation:', insertErr);
          return { error: 'User created but profile setup failed. Please contact support.' };
        }
      } else {
        console.log('[signUp] Profile exists (created by trigger)');
      }

      console.log('[signUp] Fetching complete profile for user:', data.user.id);
      await fetchProfile(data.user.id);

      console.log('[signUp] ===== SIGNUP COMPLETE =====');
      return { error: null, data: { user: data.user } };
    } catch (err: any) {
      console.error('[signUp] Exception caught:', err);
      console.error('[signUp] Stack:', err.stack);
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
