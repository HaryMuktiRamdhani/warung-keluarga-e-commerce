'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  Sun,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { useTheme } from '@/components/providers/ThemeProvider';

type AuthMode = 'login' | 'register' | 'forgot';

interface FeedbackState {
  type: 'error' | 'success';
  message: string;
}

const BRAND_NAME = 'Reefite';
const LOGO_SRC = '/reefite-icon.png';
const BG_IMAGE_SRC = '/reefite-auth-bg.webp';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PANEL_MOTION = {
  initial: { opacity: 0, y: 6 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: 0.14, ease: [0.4, 0, 1, 1] as const },
  },
};

function getSafeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/';
  if (raw.startsWith('/login') || raw.startsWith('/register')) return '/';
  return raw;
}

function getInitialMode(rawMode: string | null): AuthMode {
  if (rawMode === 'register' || rawMode === 'daftar' || rawMode === 'signup') {
    return 'register';
  }
  if (rawMode === 'forgot' || rawMode === 'reset') {
    return 'forgot';
  }
  return 'login';
}

function mapSupabaseError(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Email atau kata sandi belum cocok.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email belum diverifikasi. Cek inbox atau spam kamu.';
  }
  if (lower.includes('user already registered') || lower.includes('already exists')) {
    return 'Email ini sudah terdaftar. Silakan masuk lewat tab Masuk.';
  }
  if (lower.includes('password should be at least')) {
    return 'Kata sandi minimal 6 karakter.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
  }
  if (lower.includes('provider is not enabled')) {
    return 'Login Google belum diaktifkan di server Supabase.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Koneksi bermasalah. Pastikan internet stabil lalu coba lagi.';
  }
  return message || 'Terjadi kendala saat memproses permintaan.';
}

function getPasswordStrength(password: string) {
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  if (!password) return { score: 0, label: '', bar: 'bg-transparent', text: '' };
  if (score <= 1) {
    return { score: 1, label: 'Lemah', bar: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400' };
  }
  if (score <= 2) {
    return { score: 2, label: 'Cukup', bar: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400' };
  }
  if (score === 3) {
    return { score: 3, label: 'Baik', bar: 'bg-[#F5C242]', text: 'text-amber-700 dark:text-[#F5C242]' };
  }
  return { score: 4, label: 'Kuat', bar: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-400' };
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.45c-.24 1.26-.96 2.33-2.04 3.04l3.3 2.56c1.92-1.77 3.03-4.38 3.03-7.48 0-.72-.06-1.42-.19-2.09H12z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.75 0 5.06-.91 6.75-2.46l-3.3-2.56c-.91.61-2.08.97-3.45.97-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64A10 10 0 0 0 12 22z"
      />
      <path
        fill="#4A90E2"
        d="M6.3 13.75a5.98 5.98 0 0 1 0-3.5V7.61H2.89a10 10 0 0 0 0 8.78l3.41-2.64z"
      />
      <path
        fill="#FBBC05"
        d="M12 6.05c1.5 0 2.84.51 3.9 1.52l2.92-2.92C17.05 2.99 14.75 2 12 2a10 10 0 0 0-9.11 5.61L6.3 10.25c.8-2.41 3.05-4.2 5.7-4.2z"
      />
    </svg>
  );
}

const INPUT_CLASS =
  'h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-[13.5px] text-[#141A21] placeholder:text-slate-400 transition-colors focus:border-[#141A21] focus:outline-none focus:ring-2 focus:ring-[#141A21]/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/15 dark:bg-[#0D1218] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#F5C242] dark:focus:ring-[#F5C242]/20';

const LABEL_CLASS =
  'mb-1 block text-[12px] font-semibold text-[#141A21] dark:text-slate-200';

export function AuthView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile } = useAuth();
  const { isDark, mounted, toggleTheme } = useTheme();

  const safeNext = useMemo(
    () => getSafeNextPath(searchParams.get('next')),
    [searchParams]
  );

  const [mode, setMode] = useState<AuthMode>(() =>
    getInitialMode(searchParams.get('mode'))
  );
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [bgFailed, setBgFailed] = useState(false);

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  useEffect(() => {
    const paramMode = searchParams.get('mode');
    if (paramMode) {
      setMode(getInitialMode(paramMode));
    }
    const errParam = searchParams.get('error');
    if (errParam === 'auth_callback') {
      setFeedback({
        type: 'error',
        message: 'Tautan autentikasi tidak valid atau kedaluwarsa. Coba masuk lagi.',
      });
    }
  }, [searchParams]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setFeedback(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setFeedback({ type: 'error', message: 'Masukkan alamat email yang valid.' });
      return;
    }
    if (!password) {
      setFeedback({ type: 'error', message: 'Kata sandi wajib diisi.' });
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        setFeedback({ type: 'error', message: mapSupabaseError(error.message) });
        return;
      }

      router.replace(safeNext);
      router.refresh();
    } catch {
      setFeedback({
        type: 'error',
        message: 'Tidak dapat terhubung ke layanan login. Coba lagi.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.replace(/[^\d+]/g, '').trim();

    if (cleanName.length < 2) {
      setFeedback({ type: 'error', message: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setFeedback({ type: 'error', message: 'Masukkan alamat email yang valid.' });
      return;
    }
    if (cleanPhone && cleanPhone.replace(/\D/g, '').length < 9) {
      setFeedback({
        type: 'error',
        message: 'Nomor WhatsApp minimal 9 digit.',
      });
      return;
    }
    if (password.length < 6) {
      setFeedback({ type: 'error', message: 'Kata sandi minimal 6 karakter.' });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({
        type: 'error',
        message: 'Konfirmasi kata sandi tidak sama.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        safeNext
      )}`;

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: cleanName,
            ...(cleanPhone ? { phone: cleanPhone } : {}),
          },
          emailRedirectTo: callbackUrl,
        },
      });

      if (error) {
        setFeedback({ type: 'error', message: mapSupabaseError(error.message) });
        return;
      }

      if (
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        setFeedback({
          type: 'error',
          message: 'Email ini sudah terdaftar. Silakan masuk lewat tab Masuk.',
        });
        return;
      }

      if (data.session) {
        router.replace(safeNext);
        router.refresh();
        return;
      }

      setFeedback({
        type: 'success',
        message: `Akun dibuat. Cek inbox/spam ${cleanEmail} untuk konfirmasi.`,
      });
      setPassword('');
      setConfirmPassword('');
    } catch {
      setFeedback({
        type: 'error',
        message: 'Gagal memproses pendaftaran. Silakan coba lagi.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setFeedback({
        type: 'error',
        message: 'Masukkan email yang terdaftar untuk menerima tautan reset.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        '/profile'
      )}`;
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo,
      });

      if (error) {
        setFeedback({ type: 'error', message: mapSupabaseError(error.message) });
        return;
      }

      setFeedback({
        type: 'success',
        message: `Tautan reset dikirim ke ${cleanEmail} jika terdaftar. Cek inbox/spam.`,
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'Gagal mengirim tautan reset kata sandi.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setFeedback(null);
    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        safeNext
      )}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account',
          },
        },
      });

      if (error) {
        setFeedback({ type: 'error', message: mapSupabaseError(error.message) });
        setGoogleLoading(false);
      }
    } catch {
      setFeedback({
        type: 'error',
        message: 'Gagal membuka login Google. Coba lagi.',
      });
      setGoogleLoading(false);
    }
  };

  const headingText =
    mode === 'login'
      ? 'Masuk ke akun'
      : mode === 'register'
      ? 'Buat akun baru'
      : 'Reset kata sandi';

  const subtitleText =
    mode === 'login'
      ? 'Belanja kebutuhan harian & pantau pesananmu.'
      : mode === 'register'
      ? 'Simpan alamat, favorit, dan riwayat belanja.'
      : 'Kami kirim tautan pemulihan ke email terdaftar.';

  const displayName = profile?.full_name || user?.email || 'Pelanggan';

  return (
    <div className="fixed inset-0 h-dvh w-full overflow-hidden bg-[#F5C242] dark:bg-[#0B0F14]">
      {/* Layer 1: Background studio kuning penuh dengan foto kurir paket & belanjaan */}
      <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
        {!bgFailed && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={BG_IMAGE_SRC}
            alt=""
            onError={() => setBgFailed(true)}
            className="h-full w-full object-cover object-[22%_20%] transition-[filter] duration-300 dark:brightness-[0.68] dark:contrast-[1.06] dark:saturate-[0.8]"
          />
        )}

        {/* Scrim ringan khusus mobile agar card terbaca jelas & dark mode agar tidak silau */}
        <div className="absolute inset-0 bg-[#F5C242]/35 lg:bg-transparent dark:bg-[#0B0F14]/50 dark:lg:bg-gradient-to-r dark:lg:from-[#0B0F14]/15 dark:lg:via-[#0B0F14]/35 dark:lg:to-[#0B0F14]/80" />
      </div>

      {/* Layer 2: Tombol navigasi atas mengambang (tidak memakan tinggi layout) */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between px-4 pt-3.5 sm:px-6 sm:pt-4">
        <Link
          href="/"
          className="pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-full border border-[#141A21]/10 bg-white/95 px-3.5 text-xs font-semibold text-[#141A21] shadow-xs transition-colors hover:bg-white dark:border-white/15 dark:bg-[#141A21]/95 dark:text-slate-100 dark:hover:bg-[#1C242E]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.2} />
          <span>Beranda</span>
        </Link>

        <button
          type="button"
          onClick={(e) => toggleTheme(e)}
          aria-label={
            mounted
              ? isDark
                ? 'Aktifkan mode terang'
                : 'Aktifkan mode gelap'
              : 'Ganti tema'
          }
          aria-pressed={mounted ? isDark : undefined}
          className="pointer-events-auto inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#141A21]/10 bg-white/95 text-[#141A21] shadow-xs transition-transform hover:bg-white active:scale-95 dark:border-white/15 dark:bg-[#141A21]/95 dark:text-[#F5C242] dark:hover:bg-[#1C242E]"
        >
          {mounted ? (
            isDark ? (
              <Sun className="h-4 w-4" strokeWidth={2} />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={2} />
            )
          ) : (
            <span className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Layer 3: Area card — tengah di mobile/tablet, kanan di desktop (kurir kiri bebas penuh) */}
      <main className="relative z-10 flex h-full w-full items-center justify-center px-4 py-14 sm:px-6 lg:justify-end lg:py-6 lg:pr-[6vw] xl:pr-[9vw]">
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="no-scrollbar max-h-[calc(100dvh-2.5rem)] w-full max-w-[408px] overflow-y-auto rounded-2xl border border-[#141A21]/[0.09] bg-white p-5 shadow-[0_18px_45px_-16px_rgba(20,26,33,0.22)] dark:border-white/10 dark:bg-[#141A21] dark:shadow-[0_22px_60px_-14px_rgba(0,0,0,0.75)] sm:p-6"
        >
          {/* Brand bar ringkas sejajar (tidak makan tinggi vertikal) */}
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white"
              aria-label={`Beranda ${BRAND_NAME}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={LOGO_SRC}
                alt={`Logo ${BRAND_NAME}`}
                width={30}
                height={30}
                loading="eager"
                decoding="async"
                className="h-[30px] w-[30px] shrink-0 object-contain"
              />
              <span>{BRAND_NAME}</span>
            </Link>

            {!user && mode !== 'forgot' && (
              <div
                role="tablist"
                aria-label="Pilih mode autentikasi"
                className="inline-grid grid-cols-2 rounded-lg bg-slate-100 p-0.5 dark:bg-[#0D1218]"
              >
                {(
                  [
                    { key: 'login', label: 'Masuk' },
                    { key: 'register', label: 'Daftar' },
                  ] as const
                ).map((tab) => {
                  const active = mode === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => switchMode(tab.key)}
                      className={`relative rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-white text-[#141A21] shadow-xs dark:bg-[#222B36] dark:text-white'
                          : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-4">
            <h1 className="font-display text-xl font-bold leading-tight tracking-tight text-[#141A21] dark:text-white">
              {headingText}
            </h1>
            <p className="mt-0.5 text-[12.5px] leading-snug text-slate-500 dark:text-slate-400">
              {subtitleText}
            </p>
          </div>

          {user ? (
            <div className="mt-5 space-y-3">
              <div className="flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-50 px-3.5 py-3 dark:border-emerald-400/25 dark:bg-emerald-500/10">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#141A21] dark:text-white">
                    Kamu sudah masuk
                  </p>
                  <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                    {displayName}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  href="/"
                  className="inline-flex h-10 items-center justify-center rounded-lg bg-[#141A21] px-4 text-xs font-bold text-white transition hover:bg-[#1F2937] dark:bg-[#F5C242] dark:text-[#141A21] dark:hover:bg-[#E8B32E]"
                >
                  Ke Beranda
                </Link>
                <Link
                  href="/profile"
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-[#141A21] transition hover:bg-slate-50 dark:border-white/15 dark:bg-transparent dark:text-white dark:hover:bg-white/5"
                >
                  Profil Saya
                </Link>
              </div>
            </div>
          ) : (
            <>
              <AnimatePresence mode="wait">
                {feedback && (
                  <motion.div
                    key={`${feedback.type}-${feedback.message}`}
                    role="alert"
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                    className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-[12px] leading-snug ${
                      feedback.type === 'error'
                        ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200'
                    }`}
                  >
                    {feedback.type === 'error' ? (
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{feedback.message}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="mt-4">
                <AnimatePresence mode="wait">
                  {mode === 'login' && (
                    <motion.form
                      key="form-login"
                      {...PANEL_MOTION}
                      noValidate
                      onSubmit={handleLogin}
                      className="space-y-3"
                    >
                      <div>
                        <label htmlFor="login-email" className={LABEL_CLASS}>
                          Email
                        </label>
                        <input
                          id="login-email"
                          type="email"
                          autoComplete="email"
                          inputMode="email"
                          placeholder="nama@email.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          disabled={submitting || googleLoading}
                          className={INPUT_CLASS}
                          required
                        />
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <label
                            htmlFor="login-password"
                            className="text-[12px] font-semibold text-[#141A21] dark:text-slate-200"
                          >
                            Kata Sandi
                          </label>
                          <button
                            type="button"
                            onClick={() => switchMode('forgot')}
                            className="text-[11.5px] font-medium text-slate-500 transition-colors hover:text-[#141A21] dark:text-[#F5C242] dark:hover:text-[#FDE047]"
                          >
                            Lupa sandi?
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            id="login-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            placeholder="Masukkan kata sandi"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            disabled={submitting || googleLoading}
                            className={`${INPUT_CLASS} pr-10`}
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={
                              showPassword
                                ? 'Sembunyikan kata sandi'
                                : 'Lihat kata sandi'
                            }
                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition-colors hover:text-[#141A21] dark:hover:text-white"
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" strokeWidth={1.9} />
                            ) : (
                              <Eye className="h-4 w-4" strokeWidth={1.9} />
                            )}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={submitting || googleLoading}
                        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#141A21] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#1F2937] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#F5C242] dark:text-[#141A21] dark:hover:bg-[#E8B32E]"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Memproses...</span>
                          </>
                        ) : (
                          <span>Masuk</span>
                        )}
                      </button>
                    </motion.form>
                  )}

                  {mode === 'register' && (
                    <motion.form
                      key="form-register"
                      {...PANEL_MOTION}
                      noValidate
                      onSubmit={handleRegister}
                      className="space-y-2.5"
                    >
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label htmlFor="reg-name" className={LABEL_CLASS}>
                            Nama Lengkap
                          </label>
                          <input
                            id="reg-name"
                            type="text"
                            autoComplete="name"
                            placeholder="Nama kamu"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            disabled={submitting || googleLoading}
                            className={INPUT_CLASS}
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="reg-phone" className={LABEL_CLASS}>
                            WhatsApp{' '}
                            <span className="font-normal text-slate-400">
                              (ops.)
                            </span>
                          </label>
                          <input
                            id="reg-phone"
                            type="tel"
                            autoComplete="tel"
                            inputMode="tel"
                            placeholder="08xxxxxxxx"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            disabled={submitting || googleLoading}
                            className={INPUT_CLASS}
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="reg-email" className={LABEL_CLASS}>
                          Email
                        </label>
                        <input
                          id="reg-email"
                          type="email"
                          autoComplete="email"
                          inputMode="email"
                          placeholder="nama@email.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          disabled={submitting || googleLoading}
                          className={INPUT_CLASS}
                          required
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label htmlFor="reg-password" className={LABEL_CLASS}>
                            Kata Sandi
                          </label>
                          <div className="relative">
                            <input
                              id="reg-password"
                              type={showPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              placeholder="Min. 6 char"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              disabled={submitting || googleLoading}
                              className={`${INPUT_CLASS} pr-9`}
                              required
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={
                                showPassword
                                  ? 'Sembunyikan kata sandi'
                                  : 'Lihat kata sandi'
                              }
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-[#141A21] dark:hover:text-white"
                            >
                              {showPassword ? (
                                <EyeOff className="h-3.5 w-3.5" strokeWidth={1.9} />
                              ) : (
                                <Eye className="h-3.5 w-3.5" strokeWidth={1.9} />
                              )}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label htmlFor="reg-confirm" className={LABEL_CLASS}>
                            Ulangi Sandi
                          </label>
                          <div className="relative">
                            <input
                              id="reg-confirm"
                              type={showConfirmPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              placeholder="Konfirmasi"
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              disabled={submitting || googleLoading}
                              className={`${INPUT_CLASS} pr-9`}
                              required
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword((v) => !v)}
                              aria-label={
                                showConfirmPassword
                                  ? 'Sembunyikan konfirmasi kata sandi'
                                  : 'Lihat konfirmasi kata sandi'
                              }
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-[#141A21] dark:hover:text-white"
                            >
                              {showConfirmPassword ? (
                                <EyeOff className="h-3.5 w-3.5" strokeWidth={1.9} />
                              ) : (
                                <Eye className="h-3.5 w-3.5" strokeWidth={1.9} />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {password.length > 0 && (
                        <div className="flex items-center gap-2 pt-0.5">
                          <div className="grid flex-1 grid-cols-4 gap-1">
                            {[1, 2, 3, 4].map((step) => (
                              <span
                                key={step}
                                className={`h-1 rounded-full transition-colors ${
                                  strength.score >= step
                                    ? strength.bar
                                    : 'bg-slate-200 dark:bg-white/10'
                                }`}
                              />
                            ))}
                          </div>
                          <span className={`text-[10.5px] font-semibold ${strength.text}`}>
                            {strength.label}
                          </span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={submitting || googleLoading}
                        className="mt-0.5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#141A21] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#1F2937] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#F5C242] dark:text-[#141A21] dark:hover:bg-[#E8B32E]"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Mendaftarkan...</span>
                          </>
                        ) : (
                          <span>Daftar Sekarang</span>
                        )}
                      </button>
                    </motion.form>
                  )}

                  {mode === 'forgot' && (
                    <motion.form
                      key="form-forgot"
                      {...PANEL_MOTION}
                      noValidate
                      onSubmit={handleForgotPassword}
                      className="space-y-3"
                    >
                      <div>
                        <label htmlFor="forgot-email" className={LABEL_CLASS}>
                          Email Terdaftar
                        </label>
                        <input
                          id="forgot-email"
                          type="email"
                          autoComplete="email"
                          inputMode="email"
                          placeholder="nama@email.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          disabled={submitting}
                          className={INPUT_CLASS}
                          required
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#141A21] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#1F2937] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#F5C242] dark:text-[#141A21] dark:hover:bg-[#E8B32E]"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Mengirim...</span>
                          </>
                        ) : (
                          <span>Kirim Tautan Reset</span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="inline-flex w-full items-center justify-center gap-1.5 py-1 text-xs font-semibold text-slate-500 transition-colors hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Kembali ke Masuk</span>
                      </button>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>

              {mode !== 'forgot' && (
                <>
                  <div className="my-3.5 flex items-center gap-3">
                    <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                    <span className="text-[11px] font-medium text-slate-400">
                      atau
                    </span>
                    <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={submitting || googleLoading}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-[13px] font-semibold text-[#141A21] transition-colors hover:bg-slate-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/15 dark:bg-[#0D1218] dark:text-slate-100 dark:hover:bg-[#1B232E]"
                  >
                    {googleLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Menghubungkan...</span>
                      </>
                    ) : (
                      <>
                        <GoogleIcon />
                        <span>
                          {mode === 'login'
                            ? 'Masuk dengan Google'
                            : 'Daftar dengan Google'}
                        </span>
                      </>
                    )}
                  </button>

                  <p className="mt-3.5 text-center text-[12px] text-slate-500 dark:text-slate-400">
                    {mode === 'login' ? (
                      <>
                        Belum punya akun?{' '}
                        <button
                          type="button"
                          onClick={() => switchMode('register')}
                          className="font-semibold text-[#141A21] underline decoration-[#F5C242] decoration-2 underline-offset-4 hover:opacity-80 dark:text-[#F5C242] dark:decoration-[#F5C242]/60"
                        >
                          Daftar sekarang
                        </button>
                      </>
                    ) : (
                      <>
                        Sudah punya akun?{' '}
                        <button
                          type="button"
                          onClick={() => switchMode('login')}
                          className="font-semibold text-[#141A21] underline decoration-[#F5C242] decoration-2 underline-offset-4 hover:opacity-80 dark:text-[#F5C242] dark:decoration-[#F5C242]/60"
                        >
                          Masuk di sini
                        </button>
                      </>
                    )}
                  </p>
                </>
              )}
            </>
          )}
        </motion.section>
      </main>
    </div>
  );
}