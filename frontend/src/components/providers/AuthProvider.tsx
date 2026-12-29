'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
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

const PROFILE_CACHE_KEY = 'reefite_profile_cache_v1';
const PROFILE_CACHE_TTL_MS = 5 * 60 * 1000;

interface CachedProfileEntry {
  userId: string;
  profile: Profile;
  ts: number;
}

function readProfileCache(userId: string): Profile | null {
  try {
    const raw = sessionStorage.getItem(PROFILE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedProfileEntry;
    if (
      parsed.userId !== userId ||
      Date.now() - parsed.ts > PROFILE_CACHE_TTL_MS
    ) {
      return null;
    }
    return parsed.profile;
  } catch {
    return null;
  }
}

function writeProfileCache(userId: string, profile: Profile | null) {
  try {
    if (!profile) {
      sessionStorage.removeItem(PROFILE_CACHE_KEY);
      return;
    }
    const entry: CachedProfileEntry = {
      userId,
      profile,
      ts: Date.now(),
    };
    sessionStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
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

  const fetchedUserIdRef = useRef<string | null>(initialProfile?.id ?? null);
  const prevUserIdRef = useRef<string | null>(initialUser?.id ?? null);

  const loadProfile = useCallback(async (userId: string, force = false) => {
    if (!force) {
      if (fetchedUserIdRef.current === userId) return;
      const cached = readProfileCache(userId);
      if (cached) {
        fetchedUserIdRef.current = userId;
        setProfile(cached);
        return;
      }
    }

    fetchedUserIdRef.current = userId;
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, phone, address, role, avatar_url')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        fetchedUserIdRef.current = null;
        return;
      }

      const resolved = (data as Profile | null) ?? null;
      setProfile(resolved);
      writeProfileCache(userId, resolved);
    } catch {
      fetchedUserIdRef.current = null;
    }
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

      const prevId = prevUserIdRef.current;
      const nextId = next?.id ?? null;
      prevUserIdRef.current = nextId;

      setUser((prev) =>
        prev?.id === next?.id &&
        prev?.app_metadata?.provider === next?.app_metadata?.provider
          ? prev
          : next
      );

      if (!next) {
        fetchedUserIdRef.current = null;
        setProfile(null);
        writeProfileCache('', null);
      } else {
        void loadProfile(next.id);
      }

      // Hindari router.refresh() saat token refresh / pindah tab jika user tidak berubah
      if (event === 'SIGNED_OUT') {
        setTimeout(() => router.refresh(), 0);
      } else if (event === 'SIGNED_IN' && prevId !== nextId && prevId !== null) {
        setTimeout(() => router.refresh(), 0);
      }
    });

    return () => data.subscription.unsubscribe();
  }, [router, loadProfile]);

  const signOut = useCallback(async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    fetchedUserIdRef.current = null;
    prevUserIdRef.current = null;
    writeProfileCache('', null);
    setUser(null);
    setProfile(null);
    router.replace('/');
    router.refresh();
  }, [router]);

  const refreshProfile = useCallback(async () => {
    if (user) await loadProfile(user.id, true);
  }, [user, loadProfile]);

  const value = useMemo(
    () => ({ user, profile, signOut, refreshProfile }),
    [user, profile, signOut, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}