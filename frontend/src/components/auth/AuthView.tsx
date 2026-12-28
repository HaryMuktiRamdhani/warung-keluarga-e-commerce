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
  Lock,
  Mail,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { useTheme } from '@/components/providers/ThemeProvider';

type AuthMode = 'login' | 'register' | 'forgot';

interface FeedbackState {
  type: 'error' | 'success' | 'info';
  message: string;
}

const BRAND_NAME = 'Reefite';
const LOGO_SRC = '/reefite-icon.png';
const BG_IMAGE_SRC = '/reefite-auth-bg.jpg';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PANEL_MOTION = {
  initial: { opacity: 0, y: 10 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: { duration: 0.16, ease: [0.4, 0, 1, 1] as const },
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
    return 'Email atau kata sandi belum cocok. Periksa kembali lalu coba lagi.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email belum diverifikasi. Cek kotak masuk atau folder spam email kamu.';
  }
  if (lower.includes('user already registered') || lower.includes('already exists')) {
    return 'Email ini sudah terdaftar. Silakan masuk lewat tab Masuk.';
  }
  if (lower.includes('password should be at least')) {
    return 'Kata sandi minimal 6 karakter.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Terlalu banyak percobaan dalam waktu singkat. Tunggu sebentar lalu coba lagi.';
  }
  if (lower.includes('provider is not enabled')) {
    return 'Login Google belum diaktifkan di pengaturan autentikasi server.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Koneksi ke server bermasalah. Pastikan internet stabil lalu coba lagi.';
  }
  return message || 'Terjadi kendala saat memproses permintaan. Coba beberapa saat lagi.';
}

function getPasswordStrength(password: string) {
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  if (password.length === 0) {
    return { score: 0, label: '', color: 'bg-transparent', text: '' };
  }
  if (score <= 1) {
    return {
      score: 1,
      label: 'Lemah',
      color: 'bg-rose-500',
      text: 'text-rose-500 dark:text-rose-400',
    };
  }
  if (score <= 2) {
    return {
      score: 2,
      label: 'Cukup',
      color: 'bg-amber-500',
      text: 'text-amber-600 dark:text-amber-400',
    };
  }
  if (score === 3) {
    return {
      score: 3,
      label: 'Baik',
      color: 'bg-[#F5C242]',
      text: 'text-amber-700 dark:text-[#F5C242]',
    };
  }
  return {
    score: 4,
    label: 'Kuat',
    color: 'bg-emerald-500',
    text: 'text-emerald-600 dark:text-emerald-400',
  };
}

function GoogleIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px] shrink-0"
    >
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

const INPUT_BASE =
  'w-full rounded-xl border border-slate-900/[0.12] bg-white/85 py-3 pl-10 pr-4 text-base text-[#141A21] placeholder:text-slate-400 transition-[border-color,background-color,box-shadow] duration-200 focus:border-[#D9A314] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/[0.12] dark:bg-white/[0.05] dark:text-slate-100 dark:placeholder:text-slate-400/75 dark:focus:border-[#F5C242] dark:focus:bg-white/[0.08] dark:focus:ring-[#F5C242]/20 sm:text-sm';

const LABEL_BASE =
  'mb-1.5 block text-xs font-semibold tracking-wide text-slate-700 dark:text-slate-200';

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

  const year = mounted ? new Date().getFullYear() : 2026;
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
        message: 'Tautan autentikasi tidak valid atau sudah kedaluwarsa. Silakan coba masuk lagi.',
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
      setFeedback({
        type: 'error',
        message: 'Nama lengkap minimal terdiri dari 2 karakter.',
      });
      return;
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setFeedback({ type: 'error', message: 'Masukkan alamat email yang valid.' });
      return;
    }
    if (cleanPhone && cleanPhone.replace(/\D/g, '').length < 9) {
      setFeedback({
        type: 'error',
        message: 'Nomor WhatsApp tampak belum lengkap (minimal 9 digit).',
      });
      return;
    }
    if (password.length < 6) {
      setFeedback({
        type: 'error',
        message: 'Kata sandi minimal 6 karakter agar akunmu aman.',
      });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({
        type: 'error',
        message: 'Konfirmasi kata sandi tidak sama dengan kata sandi.',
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

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setFeedback({
          type: 'error',
          message: 'Email ini sudah terdaftar. Silakan masuk melalui tab Masuk.',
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
        message: `Pendaftaran berhasil! Kami mengirim tautan konfirmasi ke ${cleanEmail}. Cek inbox atau spam sebelum masuk.`,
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
        message: `Jika email ${cleanEmail} terdaftar, tautan reset kata sandi telah dikirim. Cek kotak masuk atau folder spam.`,
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'Gagal mengirim tautan reset kata sandi. Coba beberapa saat lagi.',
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
        message: 'Gagal membuka halaman login Google. Coba lagi.',
      });
      setGoogleLoading(false);
    }
  };

  const headingText =
    mode === 'login'
      ? `Masuk ke ${BRAND_NAME}`
      : mode === 'register'
      ? `Buat Akun ${BRAND_NAME}`
      : 'Reset Kata Sandi';

  const subtitleText =
    mode === 'login'
      ? 'Belanja kebutuhan harian dan pantau pesananmu lebih cepat.'
      : mode === 'register'
      ? 'Daftar gratis untuk menyimpan alamat, favorit, dan riwayat belanja.'
      : 'Masukkan email akunmu dan kami akan kirimkan tautan pemulihan.';

  const displayName = profile?.full_name || user?.email || 'Pelanggan';

  return (
    <div className="relative flex min-h-dvh w-full flex-col overflow-x-clip bg-[#F4F6F9] dark:bg-[#0B0F14]">
      {/* Background penuh bergaya KostFlow (stationary saat mobile scroll) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        {!bgFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={BG_IMAGE_SRC}
            alt=""
            onError={() => setBgFailed(true)}
            className="h-full w-full scale-[1.02] object-cover object-center transition-transform duration-700"
          />
        ) : (
          <div className="h-full w-full bg-[radial-gradient(circle_at_18%_25%,rgba(245,194,66,0.28),transparent_42%),radial-gradient(circle_at_82%_72%,rgba(16,185,129,0.20),transparent_45%),linear-gradient(135deg,#0B0F14_0%,#141A21_55%,#0F172A_100%)]" />
        )}

        {/* Overlay adaptif: cerah frosted di Light Mode, moody architectural vignette di Dark Mode */}
        <div className="absolute inset-0 bg-gradient-to-b from-white/55 via-slate-100/45 to-slate-200/65 backdrop-blur-[2px] dark:from-[#080C12]/65 dark:via-[#0F1419]/42 dark:to-[#080C12]/80 dark:backdrop-blur-[1px]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(245,194,66,0.12)_0%,transparent_58%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(245,194,66,0.08)_0%,transparent_62%)]" />
      </div>

      {/* Bar navigasi atas mengambang (Kembali + Toggle Tema Circular KostFlow) */}
      <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-5 sm:px-6 sm:pt-7">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-white/75 bg-white/75 px-4 py-2 text-xs font-semibold text-[#141A21] shadow-[0_8px_24px_-8px_rgba(15,23,42,0.2)] backdrop-blur-xl transition-all duration-200 hover:-translate-x-0.5 hover:bg-white dark:border-white/[0.12] dark:bg-[#111720]/70 dark:text-slate-100 dark:shadow-[0_8px_28px_-8px_rgba(0,0,0,0.55)] dark:hover:bg-[#161E2A]/85 sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={2} />
          <span>Kembali</span>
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
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/75 bg-white/75 text-[#141A21] shadow-[0_8px_24px_-8px_rgba(15,23,42,0.2)] backdrop-blur-xl transition-all duration-200 hover:scale-105 hover:bg-white active:scale-95 dark:border-white/[0.12] dark:bg-[#111720]/70 dark:text-[#F5C242] dark:shadow-[0_8px_28px_-8px_rgba(0,0,0,0.55)] dark:hover:bg-[#161E2A]/85"
        >
          {mounted ? (
            isDark ? (
              <Sun className="h-[18px] w-[18px]" strokeWidth={1.9} />
            ) : (
              <Moon className="h-[18px] w-[18px]" strokeWidth={1.9} />
            )
          ) : (
            <span className="h-[18px] w-[18px]" aria-hidden="true" />
          )}
        </button>
      </header>

      {/* Area tengah: Kartu glassmorphic mengambang */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-10">
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full max-w-[440px] overflow-hidden rounded-[28px] border border-white/80 bg-white/78 p-6 shadow-[0_24px_70px_-18px_rgba(15,23,42,0.26)] backdrop-blur-2xl dark:border-white/[0.13] dark:bg-[#10161F]/72 dark:shadow-[0_28px_90px_-16px_rgba(0,0,0,0.78)] sm:p-8"
        >
          {/* Garis cahaya amber tipis di tepi atas kartu (menyatu dengan lampu rak background) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[#F5C242]/80 to-transparent"
          />

          {/* Header logo + judul */}
          <div className="flex flex-col items-center text-center">
            <div className="relative mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#F5C242]/35 bg-gradient-to-br from-[#F5C242]/20 via-white/70 to-amber-500/15 shadow-[0_10px_28px_-10px_rgba(245,158,11,0.5)] dark:border-[#F5C242]/25 dark:from-[#F5C242]/18 dark:via-[#171F28]/80 dark:to-amber-600/15 dark:shadow-[0_12px_32px_-8px_rgba(245,194,66,0.3)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={LOGO_SRC}
                alt={`Logo ${BRAND_NAME}`}
                width={46}
                height={46}
                loading="eager"
                decoding="async"
                className="h-11 w-11 object-contain [filter:drop-shadow(0_2px_6px_rgba(217,119,6,0.32))] dark:[filter:drop-shadow(0_2px_10px_rgba(245,194,66,0.38))]"
              />
            </div>

            <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white">
              {headingText}
            </h1>
            <p className="mt-1.5 max-w-[32ch] text-xs leading-relaxed text-slate-600 dark:text-slate-300/85 sm:text-sm">
              {subtitleText}
            </p>
          </div>

          {/* Jika user sudah login */}
          {user ? (
            <div className="mt-6 space-y-4">
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-center">
                <CheckCircle2 className="mx-auto mb-2 h-7 w-7 text-emerald-600 dark:text-emerald-400" />
                <p className="text-sm font-semibold text-[#141A21] dark:text-white">
                  Kamu sudah masuk
                </p>
                <p className="mt-1 truncate text-xs text-slate-600 dark:text-slate-300">
                  {displayName}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  href="/"
                  className="inline-flex items-center justify-center rounded-xl bg-[#F5C242] px-4 py-2.5 text-sm font-semibold text-[#141A21] shadow-sm transition hover:bg-[#E8B32E] active:scale-[0.98]"
                >
                  Ke Beranda
                </Link>
                <Link
                  href="/profile"
                  className="inline-flex items-center justify-center rounded-xl border border-slate-900/15 bg-white/80 px-4 py-2.5 text-sm font-semibold text-[#141A21] transition hover:bg-white dark:border-white/15 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.1]"
                >
                  Profil Saya
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Tab switcher Masuk / Daftar */}
              {mode !== 'forgot' && (
                <div
                  role="tablist"
                  aria-label="Pilih mode autentikasi"
                  className="relative mt-6 grid grid-cols-2 rounded-2xl border border-slate-900/[0.08] bg-slate-900/[0.05] p-1 dark:border-white/[0.08] dark:bg-white/[0.05]"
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
                        className={`relative z-10 rounded-xl py-2.5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none ${
                          active
                            ? 'text-[#141A21] dark:text-[#141A21]'
                            : 'text-slate-600 hover:text-[#141A21] dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="reefite-auth-tab-pill"
                            transition={{
                              type: 'spring',
                              stiffness: 420,
                              damping: 32,
                            }}
                            className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-b from-[#FAD05B] to-[#F5C242] shadow-[0_6px_18px_-6px_rgba(217,119,6,0.55)]"
                          />
                        )}
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Alert feedback inline */}
              <AnimatePresence mode="wait">
                {feedback && (
                  <motion.div
                    key={`${feedback.type}-${feedback.message}`}
                    role="alert"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.18 }}
                    className={`mt-5 flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed sm:text-[13px] ${
                      feedback.type === 'error'
                        ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200'
                        : feedback.type === 'success'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200'
                    }`}
                  >
                    {feedback.type === 'error' ? (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <span>{feedback.message}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Form panels */}
              <div className="mt-5">
                <AnimatePresence mode="wait">
                  {mode === 'login' && (
                    <motion.form
                      key="form-login"
                      {...PANEL_MOTION}
                      noValidate
                      onSubmit={handleLogin}
                      className="space-y-4"
                    >
                      <div>
                        <label htmlFor="login-email" className={LABEL_BASE}>
                          Email
                        </label>
                        <div className="relative">
                          <Mail
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                            strokeWidth={1.9}
                          />
                          <input
                            id="login-email"
                            type="email"
                            autoComplete="email"
                            inputMode="email"
                            placeholder="nama@email.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            disabled={submitting || googleLoading}
                            className={INPUT_BASE}
                            required
                          />
                        </div>
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <label
                            htmlFor="login-password"
                            className="text-xs font-semibold tracking-wide text-slate-700 dark:text-slate-200"
                          >
                            Kata Sandi
                          </label>
                          <button
                            type="button"
                            onClick={() => switchMode('forgot')}
                            className="text-xs font-medium text-[#B8890D] transition-colors hover:text-[#8F6800] dark:text-[#F5C242] dark:hover:text-[#FDE047]"
                          >
                            Lupa sandi?
                          </button>
                        </div>
                        <div className="relative">
                          <Lock
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                            strokeWidth={1.9}
                          />
                          <input
                            id="login-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            placeholder="Masukkan kata sandi"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            disabled={submitting || googleLoading}
                            className={`${INPUT_BASE} pr-11`}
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
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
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
                        className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#FAD05B] to-[#F5C242] px-4 py-3 text-sm font-bold text-[#141A21] shadow-[0_10px_28px_-10px_rgba(217,119,6,0.65)] transition-all duration-200 hover:brightness-[1.04] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60"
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
                      className="space-y-3.5"
                    >
                      <div>
                        <label htmlFor="reg-name" className={LABEL_BASE}>
                          Nama Lengkap
                        </label>
                        <div className="relative">
                          <User
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                            strokeWidth={1.9}
                          />
                          <input
                            id="reg-name"
                            type="text"
                            autoComplete="name"
                            placeholder="Contoh: Budi Santoso"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            disabled={submitting || googleLoading}
                            className={INPUT_BASE}
                            required
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="reg-email" className={LABEL_BASE}>
                          Email
                        </label>
                        <div className="relative">
                          <Mail
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                            strokeWidth={1.9}
                          />
                          <input
                            id="reg-email"
                            type="email"
                            autoComplete="email"
                            inputMode="email"
                            placeholder="nama@email.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            disabled={submitting || googleLoading}
                            className={INPUT_BASE}
                            required
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="reg-phone" className={LABEL_BASE}>
                          No. WhatsApp{' '}
                          <span className="font-normal text-slate-400">
                            (opsional)
                          </span>
                        </label>
                        <div className="relative">
                          <Phone
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                            strokeWidth={1.9}
                          />
                          <input
                            id="reg-phone"
                            type="tel"
                            autoComplete="tel"
                            inputMode="tel"
                            placeholder="08xxxxxxxxxx"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            disabled={submitting || googleLoading}
                            className={INPUT_BASE}
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="reg-password" className={LABEL_BASE}>
                          Kata Sandi
                        </label>
                        <div className="relative">
                          <Lock
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                            strokeWidth={1.9}
                          />
                          <input
                            id="reg-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            placeholder="Minimal 6 karakter"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            disabled={submitting || googleLoading}
                            className={`${INPUT_BASE} pr-11`}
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
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" strokeWidth={1.9} />
                            ) : (
                              <Eye className="h-4 w-4" strokeWidth={1.9} />
                            )}
                          </button>
                        </div>

                        {/* Indikator kekuatan password */}
                        {password.length > 0 && (
                          <div className="mt-2 flex items-center gap-2">
                            <div className="grid flex-1 grid-cols-4 gap-1">
                              {[1, 2, 3, 4].map((step) => (
                                <span
                                  key={step}
                                  className={`h-1 rounded-full transition-colors duration-200 ${
                                    strength.score >= step
                                      ? strength.color
                                      : 'bg-slate-900/10 dark:bg-white/10'
                                  }`}
                                />
                              ))}
                            </div>
                            <span className={`text-[11px] font-semibold ${strength.text}`}>
                              {strength.label}
                            </span>
                          </div>
                        )}
                      </div>

                      <div>
                        <label htmlFor="reg-confirm" className={LABEL_BASE}>
                          Konfirmasi Kata Sandi
                        </label>
                        <div className="relative">
                          <ShieldCheck
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                            strokeWidth={1.9}
                          />
                          <input
                            id="reg-confirm"
                            type={showConfirmPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            placeholder="Ulangi kata sandi"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            disabled={submitting || googleLoading}
                            className={`${INPUT_BASE} pr-11`}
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
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            {showConfirmPassword ? (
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
                        className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#FAD05B] to-[#F5C242] px-4 py-3 text-sm font-bold text-[#141A21] shadow-[0_10px_28px_-10px_rgba(217,119,6,0.65)] transition-all duration-200 hover:brightness-[1.04] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60"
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
                      className="space-y-4"
                    >
                      <div>
                        <label htmlFor="forgot-email" className={LABEL_BASE}>
                          Email Terdaftar
                        </label>
                        <div className="relative">
                          <Mail
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                            strokeWidth={1.9}
                          />
                          <input
                            id="forgot-email"
                            type="email"
                            autoComplete="email"
                            inputMode="email"
                            placeholder="nama@email.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            disabled={submitting}
                            className={INPUT_BASE}
                            required
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#FAD05B] to-[#F5C242] px-4 py-3 text-sm font-bold text-[#141A21] shadow-[0_10px_28px_-10px_rgba(217,119,6,0.65)] transition-all duration-200 hover:brightness-[1.04] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Mengirim tautan...</span>
                          </>
                        ) : (
                          <span>Kirim Tautan Reset</span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="inline-flex w-full items-center justify-center gap-1.5 py-1 text-xs font-semibold text-slate-600 transition-colors hover:text-[#141A21] dark:text-slate-300 dark:hover:text-white"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Kembali ke halaman Masuk</span>
                      </button>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>

              {/* Pemisah & Login Google */}
              {mode !== 'forgot' && (
                <>
                  <div className="my-5 flex items-center gap-3">
                    <span className="h-px flex-1 bg-slate-900/10 dark:bg-white/[0.12]" />
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                      atau
                    </span>
                    <span className="h-px flex-1 bg-slate-900/10 dark:bg-white/[0.12]" />
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={submitting || googleLoading}
                    className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-900/[0.12] bg-white/90 px-4 py-2.5 text-sm font-semibold text-[#141A21] shadow-xs transition-all duration-200 hover:bg-white active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/[0.14] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.11]"
                  >
                    {googleLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Menghubungkan ke Google...</span>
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

                  {/* Footer ajakan switch tab */}
                  <p className="mt-5 text-center text-xs text-slate-600 dark:text-slate-300/85">
                    {mode === 'login' ? (
                      <>
                        Belum punya akun?{' '}
                        <button
                          type="button"
                          onClick={() => switchMode('register')}
                          className="font-bold text-[#B8890D] underline-offset-4 transition-colors hover:underline dark:text-[#F5C242]"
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
                          className="font-bold text-[#B8890D] underline-offset-4 transition-colors hover:underline dark:text-[#F5C242]"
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
        </motion.div>
      </main>

      {/* Footer mikro */}
      <footer className="relative z-10 pb-5 text-center text-[11px] font-medium text-slate-700/80 dark:text-slate-300/70">
        © {year} {BRAND_NAME} · Aman &amp; Terenkripsi
      </footer>
    </div>
  );
}