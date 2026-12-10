'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { GoogleIcon } from '@/components/ui/GoogleIcon';
import { PasswordInput } from '@/components/ui/PasswordInput';

function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Email atau password salah.';
  if (m.includes('email not confirmed')) return 'Email Anda belum diverifikasi. Cek kotak masuk email Anda.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Email ini sudah terdaftar. Silakan masuk.';
  if (m.includes('password should be at least')) return 'Password minimal 8 karakter.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.';
  return message;
}

export function LoginForm({ next, initialError }: { next: string; initialError: string | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);

  const [form, setForm] = useState({ full_name: '', email: '', phone: '', password: '', confirm: '' });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  function switchMode(m: 'login' | 'register') {
    setMode(m);
    setError(null);
    setNotice(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const supabase = createClient();

    if (mode === 'register') {
      if (form.full_name.trim().length < 3) return setError('Nama lengkap minimal 3 karakter.');
      if (!/^(\+62|62|0)8[0-9]{7,12}$/.test(form.phone.replace(/[\s-]/g, ''))) {
        return setError('Nomor HP tidak valid. Contoh: 081234567890');
      }
      if (form.password.length < 8) return setError('Password minimal 8 karakter.');
      if (form.password !== form.confirm) return setError('Konfirmasi password tidak cocok.');

      setLoading(true);
      const { data, error } = await supabase.auth.signUp({
        email: form.email.trim(),
        password: form.password,
        options: {
          data: { full_name: form.full_name.trim(), phone: form.phone.replace(/[\s-]/g, '') },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        },
      });
      setLoading(false);

      if (error) return setError(translateAuthError(error.message));
      // Email yang sudah terdaftar: Supabase mengembalikan user tanpa identities.
      if (data.user && data.user.identities?.length === 0) return setError('Email ini sudah terdaftar. Silakan masuk.');
      if (data.session) {
        router.replace(next);
        router.refresh();
      } else {
        setNotice('Pendaftaran berhasil! Kami telah mengirim link verifikasi ke email Anda. Klik link tersebut lalu masuk.');
        setMode('login');
        setForm((f) => ({ ...f, password: '', confirm: '' }));
      }
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email: form.email.trim(), password: form.password });
    setLoading(false);
    if (error) return setError(translateAuthError(error.message));
    router.replace(next);
    router.refresh();
  }

  async function handleGoogle() {
    setError(null);
    setGoogleLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) {
      setGoogleLoading(false);
      setError(translateAuthError(error.message));
    }
  }

  return (
    <div>
      <div role="tablist" className="mb-5 grid grid-cols-2 rounded-xl bg-warung-paper-dim p-1">
        {(['login', 'register'] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => switchMode(m)}
            className={`rounded-lg py-2 text-sm font-semibold transition ${
              mode === m ? 'bg-surface text-brand shadow-sm' : 'text-warung-gray hover:text-warung-ink'
            }`}
          >
            {m === 'login' ? 'Masuk' : 'Daftar Akun Baru'}
          </button>
        ))}
      </div>

      <button type="button" onClick={handleGoogle} disabled={googleLoading || loading} className="btn-outline w-full !py-3">
        {googleLoading ? <Loader2 className="size-5 animate-spin" /> : <GoogleIcon />}
        Masuk / Daftar dengan Google
      </button>

      <div className="my-5 flex items-center gap-3 text-xs text-warung-gray">
        <span className="h-px flex-1 bg-line-strong" /> atau dengan email <span className="h-px flex-1 bg-line-strong" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {mode === 'register' && (
          <>
            <div>
              <label className="label" htmlFor="full_name">
                Nama Lengkap
              </label>
              <input id="full_name" className="input" autoComplete="name" value={form.full_name} onChange={set('full_name')} required />
            </div>
            <div>
              <label className="label" htmlFor="phone">
                Nomor HP
              </label>
              <input
                id="phone"
                type="tel"
                inputMode="tel"
                className="input"
                autoComplete="tel"
                placeholder="08xxxxxxxxxx"
                value={form.phone}
                onChange={set('phone')}
                required
              />
            </div>
          </>
        )}

        <div>
          <label className="label" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            className="input"
            autoComplete="email"
            placeholder="nama@email.com"
            value={form.email}
            onChange={set('email')}
            required
          />
        </div>

        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <PasswordInput
            id="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder={mode === 'register' ? 'Minimal 8 karakter' : '••••••••'}
            value={form.password}
            onChange={set('password')}
            required
          />
        </div>

        {mode === 'register' && (
          <div>
            <label className="label" htmlFor="confirm">
              Konfirmasi Password
            </label>
            <PasswordInput id="confirm" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} required />
            {form.confirm && form.confirm !== form.password && (
              <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">Password tidak cocok.</p>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 p-3 text-sm text-rose-700 dark:text-rose-300">
            <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
          </p>
        )}
        {notice && (
          <p role="status" className="flex items-start gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> {notice}
          </p>
        )}

        <button type="submit" disabled={loading || googleLoading} className="btn-primary w-full !py-3">
          {loading && <Loader2 className="size-4 animate-spin" />}
          {mode === 'login' ? 'Masuk' : 'Daftar Sekarang'}
        </button>
      </form>
    </div>
  );
}
