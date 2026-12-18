'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { Profile } from '@/lib/types';

export interface BasicUser {
  id: string;
  email: string | null;
  app_metadata?: {
    provider?: string;
    [key: string]: unknown;
  };
}

interface AuthState {
  user: BasicUser | null;
  profile: Profile | null;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
}

export function AuthProvider({
  children,
  initialUser,
  initialProfile,
}: {
  children: React.ReactNode;
  initialUser: BasicUser | null;
  initialProfile: Profile | null;
}) {
  const router = useRouter();
  const [user, setUser] = useState<BasicUser | null>(initialUser);
  const [profile, setProfile] = useState<Profile | null>(initialProfile);

  const loadProfile = useCallback(async (userId: string) => {
    const supabase = createClient();
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name, email, phone, address, role, avatar_url')
      .eq('id', userId)
      .maybeSingle();
    setProfile((data as Profile | null) ?? null);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const next: BasicUser | null = session?.user
        ? {
            id: session.user.id,
            email: session.user.email ?? null,
            app_metadata: session.user.app_metadata,
          }
        : null;
      setUser((prev) =>
        prev?.id === next?.id && prev?.app_metadata?.provider === next?.app_metadata?.provider
          ? prev
          : next
      );
      if (!next) setProfile(null);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        setTimeout(() => router.refresh(), 0);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  useEffect(() => {
    if (user && profile?.id !== user.id) {
      setTimeout(() => loadProfile(user.id), 0);
    }
  }, [user, profile?.id, loadProfile]);

  const signOut = useCallback(async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    router.replace('/');
    router.refresh();
  }, [router]);

  const refreshProfile = useCallback(async () => {
    if (user) await loadProfile(user.id);
  }, [user, loadProfile]);

  const value = useMemo(
    () => ({ user, profile, signOut, refreshProfile }),
    [user, profile, signOut, refreshProfile]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}