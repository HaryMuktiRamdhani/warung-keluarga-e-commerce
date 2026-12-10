'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Loader2, Lock } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { PasswordInput } from '@/components/ui/PasswordInput';

const GENERIC_ERROR = 'Email atau password salah.';

export function AdminLoginForm({ slug }: { slug: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const supabase = createClient();

    const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (authError || !data.user) {
      console.error(
        'Admin login authentication failed:',
        JSON.stringify({
          message: String(authError?.message ?? 'No user returned'),
          code: String(authError?.code ?? ''),
          status: String(authError?.status ?? ''),
        }),
      );
      setLoading(false);
      return setError(GENERIC_ERROR);
    }

    // Validasi role ketat: bukan admin -> logout paksa & tampilkan pesan generik (tidak membocorkan keberadaan portal).
    const { data: profile, error: profileError } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
    if (profileError) {
      console.error(
        'Admin login profile lookup failed:',
        JSON.stringify({
          message: String(profileError.message ?? ''),
          code: String(profileError.code ?? ''),
          details: String(profileError.details ?? ''),
          hint: String(profileError.hint ?? ''),
        }),
      );
      await supabase.auth.signOut();
      setLoading(false);
      setPassword('');
      return setError(GENERIC_ERROR);
    }

    if (!profile) {
      console.error('Admin login profile not found.');
      await supabase.auth.signOut();
      setLoading(false);
      setPassword('');
      return setError(GENERIC_ERROR);
    }

    console.error('Admin login profile role received:', String(profile.role));
    if (profile.role !== 'admin') {
      console.error('Admin login role validation failed: role is not admin.');
      await supabase.auth.signOut();
      setLoading(false);
      setPassword('');
      return setError(GENERIC_ERROR);
    }

    router.replace(`/${slug}/dashboard`);
    router.refresh();
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-warung-green-dark px-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 rounded-2xl bg-surface p-6 shadow-soft-lg sm:p-8" noValidate>
        <div className="grid size-12 place-items-center rounded-2xl bg-warung-green/10 text-brand">
          <Lock className="size-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-warung-ink">Masuk</h1>
          <p className="text-sm text-warung-gray">Silakan masukkan kredensial Anda.</p>
        </div>

        <div>
          <label htmlFor="email" className="label">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div>
          <label htmlFor="password" className="label">
            Password
          </label>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 p-3 text-sm text-rose-700 dark:text-rose-300">
            <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
          </p>
        )}

        <button type="submit" disabled={loading || !email || !password} className="btn-primary w-full py-3!">
          {loading && <Loader2 className="size-4 animate-spin" />} Masuk
        </button>
      </form>
    </div>
  );
}
