'use client';

import {
  type FormEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, MotionConfig, motion, useAnimation } from 'framer-motion';
import {
  AlertCircle,
  ArrowBigUp,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

const BG_IMAGE_SRC = '/admin-login-bg.webp';
const REMEMBER_EMAIL_KEY = 'reefite_admin_last_email';
const GENERIC_ERROR = 'Email atau password salah.';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_FAILED_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 15;
const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const TYPEWRITER_PHRASES = [
  'Kelola stok dan harga harian dengan rapi.',
  'Pantau pesanan masuk secara langsung.',
  'Unduh laporan penjualan siap cetak.',
  'Silakan masukkan kredensial akun Anda.',
] as const;

type AuthStatus = 'idle' | 'loading' | 'success' | 'error';

interface TypewriterTextProps {
  phrases: readonly string[];
  paused?: boolean;
}

function TypewriterText({ phrases, paused = false }: TypewriterTextProps) {
  const [displayed, setDisplayed] = useState('');
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReducedMotion(mq.matches);
    syncMotion();
    mq.addEventListener('change', syncMotion);

    const onVisibility = () => setPageHidden(document.visibilityState === 'hidden');
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      mq.removeEventListener('change', syncMotion);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setDisplayed(phrases[0] ?? '');
      setIsBusy(false);
      return;
    }

    if (paused || pageHidden || phrases.length === 0) return;

    const currentPhrase = phrases[phraseIndex] ?? '';
    let timer: ReturnType<typeof setTimeout>;

    if (!isDeleting && displayed.length === currentPhrase.length) {
      setIsBusy(false);
      timer = setTimeout(() => setIsDeleting(true), 2500);
    } else if (isDeleting && displayed.length === 0) {
      setIsBusy(false);
      timer = setTimeout(() => {
        setIsDeleting(false);
        setPhraseIndex((prev) => (prev + 1) % phrases.length);
      }, 360);
    } else if (isDeleting) {
      setIsBusy(true);
      timer = setTimeout(() => {
        setDisplayed((prev) => prev.slice(0, -1));
      }, 22);
    } else {
      setIsBusy(true);
      const prevChar = currentPhrase[displayed.length - 1] ?? '';
      const isPauseChar = prevChar === '.' || prevChar === ',' || prevChar === ':';
      const deterministicDelay = isPauseChar
        ? 145
        : prevChar === ' '
          ? 34
          : 34 + ((displayed.length * 13) % 22);

      timer = setTimeout(() => {
        setDisplayed(currentPhrase.slice(0, displayed.length + 1));
      }, deterministicDelay);
    }

    return () => clearTimeout(timer);
  }, [displayed, isDeleting, pageHidden, paused, phraseIndex, phrases, reducedMotion]);

  return (
    <p className="min-h-[2.6rem] text-sm leading-relaxed text-slate-500 sm:min-h-[1.5rem] dark:text-slate-400">
      <span className="sr-only">{phrases[0] ?? ''}</span>
      <span aria-hidden="true">
        {displayed}
        {!reducedMotion && (
          <motion.span
            animate={isBusy ? { opacity: 1 } : { opacity: [1, 1, 0, 0] }}
            transition={
              isBusy
                ? { duration: 0.1 }
                : { duration: 0.9, repeat: Infinity, ease: 'linear', times: [0, 0.45, 0.5, 1] }
            }
            className="ml-[2px] inline-block h-[0.95em] w-[2px] translate-y-[0.14em] rounded-full bg-[#B8890D] dark:bg-[#F5C242]"
          />
        )}
      </span>
    </p>
  );
}

function FallbackPattern() {
  const patternId = useId();
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 size-full text-slate-900/[0.045] dark:text-white/[0.04]"
    >
      <defs>
        <pattern id={patternId} width="28" height="28" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="1.2" fill="currentColor" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  );
}

function formatWibClock(date: Date): string {
  try {
    return `${date.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta',
    })} WIB`;
  } catch {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')} WIB`;
  }
}

export function AdminLoginForm({ slug }: { slug: string }) {
  const router = useRouter();
  const shakeControls = useAnimation();

  const titleId = useId();
  const emailId = useId();
  const emailHintId = useId();
  const passwordId = useId();
  const capsHintId = useId();
  const rememberId = useId();
  const errorId = useId();

  const mountedRef = useRef(true);
  const submittingRef = useRef(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [status, setStatus] = useState<AuthStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [bgLoaded, setBgLoaded] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);
  const [clockLabel, setClockLabel] = useState('');

  const safeSlug = slug.trim().replace(/^\/+|\/+$/g, '');
  const trimmedEmail = email.trim();
  const isEmailValid = EMAIL_RE.test(trimmedEmail);
  const showEmailError = emailTouched && trimmedEmail.length > 0 && !isEmailValid;
  const isLoading = status === 'loading';
  const isSuccess = status === 'success';
  const isBusy = isLoading || isSuccess;

  useEffect(() => {
    mountedRef.current = true;

    try {
      const saved = window.localStorage.getItem(REMEMBER_EMAIL_KEY);
      if (saved) {
        setEmail(saved);
        setRememberEmail(true);
      }
    } catch {
      // Abaikan jika penyimpanan browser tidak tersedia.
    }

    const syncOnline = () => setIsOffline(!navigator.onLine);
    syncOnline();
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);

    const updateClock = () => setClockLabel(formatWibClock(new Date()));
    updateClock();
    const clockTimer = setInterval(updateClock, 30_000);

    const img = bgImgRef.current;
    if (img?.complete) {
      if (img.naturalWidth > 0) setBgLoaded(true);
      else setBgFailed(true);
    }

    return () => {
      mountedRef.current = false;
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
      clearInterval(clockTimer);
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = setTimeout(() => {
      setCooldownLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [cooldownLeft]);

  const triggerShake = useCallback(() => {
    void shakeControls.start({
      x: [0, -7, 7, -5, 5, -2, 0],
      transition: { duration: 0.36, ease: EASE_OUT },
    });
  }, [shakeControls]);

  const reportFailure = useCallback(
    (message: string, options?: { clearPassword?: boolean; focusTarget?: 'email' | 'password'; countAttempt?: boolean }) => {
      if (!mountedRef.current) return;
      submittingRef.current = false;
      setError(message);
      setStatus('error');

      if (options?.clearPassword) {
        setPassword('');
      }

      if (options?.countAttempt) {
        setFailedAttempts((prev) => {
          const next = prev + 1;
          if (next >= MAX_FAILED_ATTEMPTS) {
            setCooldownLeft(COOLDOWN_SECONDS);
            return 0;
          }
          return next;
        });
      }

      triggerShake();

      if (options?.focusTarget === 'email') {
        emailInputRef.current?.focus();
      } else if (options?.focusTarget === 'password') {
        passwordInputRef.current?.focus();
      }
    },
    [triggerShake],
  );

  function handlePasswordKeyEvent(e: KeyboardEvent<HTMLInputElement>) {
    if (typeof e.getModifierState === 'function') {
      setCapsLock(e.getModifierState('CapsLock'));
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submittingRef.current || isBusy || cooldownLeft > 0) return;

    setEmailTouched(true);

    if (!trimmedEmail) {
      reportFailure('Email wajib diisi.', { focusTarget: 'email' });
      return;
    }

    if (!EMAIL_RE.test(trimmedEmail)) {
      reportFailure('Format email belum valid.', { focusTarget: 'email' });
      return;
    }

    if (!password) {
      reportFailure('Password wajib diisi.', { focusTarget: 'password' });
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOffline(true);
      reportFailure('Koneksi terputus. Periksa jaringan lalu coba lagi.');
      return;
    }

    submittingRef.current = true;
    setError(null);
    setStatus('loading');

    try {
      const supabase = createClient();

      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (authError || !data.user) {
        const lowerMsg = (authError?.message ?? '').toLowerCase();
        const isNetworkError = authError?.status === 0 || lowerMsg.includes('fetch') || lowerMsg.includes('network');

        if (isNetworkError) {
          reportFailure('Gagal terhubung ke server. Periksa koneksi Anda lalu coba lagi.');
          return;
        }

        reportFailure(GENERIC_ERROR, {
          clearPassword: true,
          focusTarget: 'password',
          countAttempt: true,
        });
        return;
      }

      // Validasi role ketat: bukan admin -> logout paksa & tampilkan pesan generik (tidak membocorkan keberadaan portal).
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .maybeSingle();

      if (profileError || !profile || profile.role !== 'admin') {
        try {
          await supabase.auth.signOut();
        } catch {
          // Pastikan state UI tetap reset walaupun request signOut gagal.
        }
        reportFailure(GENERIC_ERROR, {
          clearPassword: true,
          focusTarget: 'password',
          countAttempt: true,
        });
        return;
      }

      try {
        if (rememberEmail) {
          window.localStorage.setItem(REMEMBER_EMAIL_KEY, trimmedEmail);
        } else {
          window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
        }
      } catch {
        // Abaikan kegagalan penyimpanan lokal.
      }

      if (!mountedRef.current) return;
      setFailedAttempts(0);
      setCooldownLeft(0);
      setStatus('success');

      const targetPath = safeSlug ? `/${safeSlug}/dashboard` : '/dashboard';
      redirectTimerRef.current = setTimeout(() => {
        router.replace(targetPath);
        router.refresh();
      }, 420);
    } catch {
      reportFailure('Terjadi gangguan saat memproses masuk. Silakan coba lagi.');
    }
  }

  const remainingBeforeCooldown = Math.max(0, MAX_FAILED_ATTEMPTS - failedAttempts);
  const submitDisabled = isBusy || cooldownLeft > 0 || !trimmedEmail || !password;

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative flex min-h-dvh w-full flex-col overflow-x-clip bg-[#F7F8FA] text-[#141A21] dark:bg-[#0F1419] dark:text-white">
        {/* Garis aksen atas selaras identitas Reefite */}
        <div aria-hidden="true" className="relative z-20 flex h-[3px] w-full shrink-0">
          <div className="h-full w-2/3 bg-[#141A21]/15 dark:bg-white/[0.08]" />
          <div className="h-full w-1/3 bg-[#F5C242]" />
        </div>

        {/* Latar belakang foto admin (atau fallback grid halus bila gambar gagal dimuat) */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          {!bgFailed && (
            <img
              ref={bgImgRef}
              src={BG_IMAGE_SRC}
              alt=""
              loading="eager"
              decoding="async"
              onLoad={() => setBgLoaded(true)}
              onError={() => setBgFailed(true)}
              className={`size-full object-cover object-[74%_18%] transition-opacity duration-500 ${
                bgLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}

          {(bgFailed || !bgLoaded) && <FallbackPattern />}

          {/* Scrim arah kiri -> kanan agar sisi form terbaca jelas & wajah admin tetap natural */}
          {!bgFailed && (
            <>
              <div className="absolute inset-0 bg-gradient-to-r from-[#F7F8FA]/82 via-[#F7F8FA]/30 to-transparent dark:from-[#0F1419]/88 dark:via-[#0F1419]/42 dark:to-[#0F1419]/10" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/10 lg:from-black/45 lg:via-transparent lg:to-transparent" />
            </>
          )}
        </div>

        {/* Konten utama */}
        <div className="container-page relative z-10 flex flex-1 items-center py-8 sm:py-12">
          <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Kolom kiri: Kartu Login */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, ease: EASE_OUT }}
              className="mx-auto w-full max-w-[420px] lg:col-span-5 lg:mx-0 lg:max-w-none xl:col-span-4"
            >
              <motion.form
                onSubmit={handleSubmit}
                animate={shakeControls}
                initial={{ x: 0 }}
                noValidate
                aria-labelledby={titleId}
                className="rounded-3xl border border-black/[0.08] bg-white p-6 shadow-[0_24px_56px_-24px_rgba(20,26,33,0.28)] sm:p-8 dark:border-white/[0.08] dark:bg-[#141B22] dark:shadow-[0_28px_64px_-24px_rgba(0,0,0,0.65)]"
              >
                {/* Baris atas: Badge Ikon Beranimasi + Kembali */}
                <div className="mb-6 flex items-center justify-between gap-3">
                  <motion.div
                    initial={false}
                    animate={
                      isSuccess
                        ? { scale: [1, 1.08, 1] }
                        : status === 'error'
                          ? { rotate: [0, -8, 8, 0] }
                          : { scale: 1, rotate: 0 }
                    }
                    transition={{ duration: 0.32, ease: EASE_OUT }}
                    className={`grid size-11 place-items-center rounded-2xl border transition-colors duration-200 ${
                      isSuccess
                        ? 'border-[#F5C242] bg-[#F5C242] text-[#141A21]'
                        : status === 'error'
                          ? 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                          : 'border-[#F5C242]/30 bg-[#F5C242]/12 text-[#B8890D] dark:border-[#F5C242]/25 dark:bg-[#F5C242]/12 dark:text-[#F5C242]'
                    }`}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      {isSuccess ? (
                        <motion.span
                          key="icon-ok"
                          initial={{ opacity: 0, scale: 0.65 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.65 }}
                          transition={{ duration: 0.18 }}
                        >
                          <ShieldCheck className="size-5" />
                        </motion.span>
                      ) : status === 'error' ? (
                        <motion.span
                          key="icon-err"
                          initial={{ opacity: 0, scale: 0.65 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.65 }}
                          transition={{ duration: 0.18 }}
                        >
                          <ShieldAlert className="size-5" />
                        </motion.span>
                      ) : (
                        <motion.span
                          key="icon-lock"
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.8 }}
                          transition={{ duration: 0.18 }}
                        >
                          <Lock className="size-5" />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.div>

                  <Link
                    href="/"
                    className="group inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F7F8FA] px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-black/[0.16] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400 dark:hover:border-white/[0.16] dark:hover:text-white"
                  >
                    <ArrowLeft className="size-3 transition-transform duration-200 group-hover:-translate-x-0.5" />
                    <span>Beranda</span>
                  </Link>
                </div>

                {/* Eyebrow + Judul + Animasi Mengetik */}
                <div className="mb-6 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-[#F5C242]" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B8890D] dark:text-[#F5C242]">
                      Akses Pengelola
                    </span>
                  </div>

                  <h1
                    id={titleId}
                    className="font-display text-2xl font-bold tracking-tight text-[#141A21] sm:text-[26px] dark:text-white"
                  >
                    Masuk
                  </h1>

                  <TypewriterText phrases={TYPEWRITER_PHRASES} paused={isSuccess} />
                </div>

                {/* Input Fields */}
                <div className="space-y-4">
                  {/* Email */}
                  <div>
                    <label
                      htmlFor={emailId}
                      className="mb-1.5 block text-xs font-semibold text-[#141A21] dark:text-slate-200"
                    >
                      Email
                    </label>
                    <div className="group relative">
                      <Mail
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400 transition-all duration-200 group-focus-within:scale-105 group-focus-within:text-[#B8890D] dark:text-slate-500 dark:group-focus-within:text-[#F5C242]"
                      />
                      <input
                        ref={emailInputRef}
                        id={emailId}
                        type="email"
                        inputMode="email"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        placeholder="nama@contoh.com"
                        value={email}
                        disabled={isBusy}
                        onBlur={() => setEmailTouched(true)}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (status === 'error') {
                            setStatus('idle');
                            setError(null);
                          }
                        }}
                        aria-invalid={showEmailError || undefined}
                        aria-describedby={showEmailError ? emailHintId : undefined}
                        className={`w-full rounded-2xl border bg-[#F7F8FA] py-2.5 pr-10 pl-10 text-sm text-[#141A21] transition outline-none placeholder:text-slate-400 focus:bg-white focus:ring-4 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-[#1E2732] ${
                          showEmailError
                            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15 dark:border-rose-500/60'
                            : 'border-black/[0.08] focus:border-[#B8890D] focus:ring-[#F5C242]/20 dark:border-white/[0.08] dark:focus:border-[#F5C242] dark:focus:ring-[#F5C242]/15'
                        }`}
                        required
                      />
                      <AnimatePresence>
                        {isEmailValid && (
                          <motion.span
                            key="email-ok"
                            initial={{ opacity: 0, scale: 0.6 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.6 }}
                            transition={{ duration: 0.16, ease: EASE_OUT }}
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-emerald-600 dark:text-emerald-400"
                          >
                            <CheckCircle2 className="size-4" />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <AnimatePresence initial={false}>
                      {showEmailError && (
                        <motion.p
                          id={emailHintId}
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.16 }}
                          className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                        >
                          Periksa kembali penulisan alamat email Anda.
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Password */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor={passwordId}
                        className="text-xs font-semibold text-[#141A21] dark:text-slate-200"
                      >
                        Password
                      </label>
                      <AnimatePresence initial={false}>
                        {capsLock && (
                          <motion.span
                            id={capsHintId}
                            initial={{ opacity: 0, x: 6 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 6 }}
                            transition={{ duration: 0.16 }}
                            className="inline-flex items-center gap-1 rounded-full bg-[#F5C242]/18 px-2 py-0.5 text-[10px] font-semibold text-[#8A6506] dark:bg-[#F5C242]/15 dark:text-[#F5C242]"
                          >
                            <ArrowBigUp className="size-3" />
                            Caps Lock aktif
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>

                    <div className="group relative">
                      <KeyRound
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400 transition-all duration-200 group-focus-within:scale-105 group-focus-within:text-[#B8890D] dark:text-slate-500 dark:group-focus-within:text-[#F5C242]"
                      />
                      <input
                        ref={passwordInputRef}
                        id={passwordId}
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="Masukkan password"
                        value={password}
                        disabled={isBusy}
                        onKeyDown={handlePasswordKeyEvent}
                        onKeyUp={handlePasswordKeyEvent}
                        onBlur={() => setCapsLock(false)}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (status === 'error') {
                            setStatus('idle');
                            setError(null);
                          }
                        }}
                        aria-describedby={capsLock ? capsHintId : undefined}
                        className="w-full rounded-2xl border border-black/[0.08] bg-[#F7F8FA] py-2.5 pr-11 pl-10 text-sm text-[#141A21] transition outline-none placeholder:text-slate-400 focus:border-[#B8890D] focus:bg-white focus:ring-4 focus:ring-[#F5C242]/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242] dark:focus:bg-[#1E2732] dark:focus:ring-[#F5C242]/15"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        disabled={isBusy}
                        aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                        aria-pressed={showPassword}
                        className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-xl text-slate-400 transition hover:bg-black/[0.05] hover:text-[#141A21] disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-500 dark:hover:bg-white/[0.06] dark:hover:text-white"
                      >
                        <AnimatePresence mode="wait" initial={false}>
                          {showPassword ? (
                            <motion.span
                              key="eye-off"
                              initial={{ opacity: 0, rotate: -20, scale: 0.75 }}
                              animate={{ opacity: 1, rotate: 0, scale: 1 }}
                              exit={{ opacity: 0, rotate: 20, scale: 0.75 }}
                              transition={{ duration: 0.14 }}
                            >
                              <EyeOff className="size-4" />
                            </motion.span>
                          ) : (
                            <motion.span
                              key="eye-on"
                              initial={{ opacity: 0, rotate: 20, scale: 0.75 }}
                              animate={{ opacity: 1, rotate: 0, scale: 1 }}
                              exit={{ opacity: 0, rotate: -20, scale: 0.75 }}
                              transition={{ duration: 0.14 }}
                            >
                              <Eye className="size-4" />
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </button>
                    </div>
                  </div>

                  {/* Baris Remember Email & Status Koneksi */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <label
                      htmlFor={rememberId}
                      className="inline-flex cursor-pointer items-center gap-2 select-none"
                    >
                      <span className="relative flex size-4 items-center justify-center">
                        <input
                          id={rememberId}
                          type="checkbox"
                          checked={rememberEmail}
                          disabled={isBusy}
                          onChange={(e) => setRememberEmail(e.target.checked)}
                          className="peer sr-only"
                        />
                        <span className="flex size-4 items-center justify-center rounded-md border border-black/[0.16] bg-[#F7F8FA] transition peer-checked:border-[#F5C242] peer-checked:bg-[#F5C242] peer-focus-visible:ring-2 peer-focus-visible:ring-[#F5C242]/40 dark:border-white/[0.18] dark:bg-[#171F28] dark:peer-checked:border-[#F5C242] dark:peer-checked:bg-[#F5C242]">
                          {rememberEmail && <Check className="size-3 stroke-[3] text-[#141A21]" />}
                        </span>
                      </span>
                      <span className="text-xs text-slate-600 dark:text-slate-400">
                        Ingat email
                      </span>
                    </label>

                    <AnimatePresence initial={false}>
                      {isOffline && (
                        <motion.span
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400"
                        >
                          <WifiOff className="size-3" />
                          Offline
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Alert Error / Cooldown */}
                <AnimatePresence mode="wait">
                  {cooldownLeft > 0 ? (
                    <motion.div
                      key="alert-cooldown"
                      id={errorId}
                      role="alert"
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.18 }}
                      className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-800 dark:text-amber-300"
                    >
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      <span>
                        Terlalu banyak percobaan gagal. Tunggu{' '}
                        <strong className="font-mono tabular-nums">{cooldownLeft} detik</strong>{' '}
                        sebelum mencoba lagi.
                      </span>
                    </motion.div>
                  ) : error ? (
                    <motion.div
                      key="alert-error"
                      id={errorId}
                      role="alert"
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.18 }}
                      className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-500/25 bg-rose-50 p-3 text-xs leading-relaxed text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
                    >
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      <div>
                        <p className="font-medium">{error}</p>
                        {failedAttempts >= 3 && remainingBeforeCooldown > 0 && (
                          <p className="mt-0.5 text-[11px] opacity-80">
                            Sisa percobaan sebelum jeda:{' '}
                            <span className="font-mono font-semibold tabular-nums">
                              {remainingBeforeCooldown}
                            </span>
                          </p>
                        )}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>

                {/* Tombol Submit */}
                <motion.button
                  type="submit"
                  disabled={submitDisabled}
                  whileTap={submitDisabled ? undefined : { scale: 0.97 }}
                  className="group mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#F5C242] px-5 py-3 text-sm font-bold text-[#141A21] transition hover:-translate-y-0.5 hover:bg-[#E8B32E] focus-visible:ring-4 focus-visible:ring-[#F5C242]/35 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0 disabled:hover:bg-[#F5C242]"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {isLoading ? (
                      <motion.span
                        key="cta-loading"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.14 }}
                        className="inline-flex items-center gap-2"
                      >
                        <Loader2 className="size-4 animate-spin" />
                        Memverifikasi…
                      </motion.span>
                    ) : isSuccess ? (
                      <motion.span
                        key="cta-success"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.14 }}
                        className="inline-flex items-center gap-2"
                      >
                        <Check className="size-4 stroke-[2.6]" />
                        Berhasil, membuka…
                      </motion.span>
                    ) : cooldownLeft > 0 ? (
                      <motion.span
                        key="cta-cooldown"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.14 }}
                        className="font-mono tabular-nums"
                      >
                        Coba lagi ({cooldownLeft}d)
                      </motion.span>
                    ) : (
                      <motion.span
                        key="cta-idle"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.14 }}
                        className="inline-flex items-center gap-2"
                      >
                        Masuk
                        <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.button>

                {/* Kaki kartu */}
                <div className="mt-6 flex items-center justify-between gap-2 border-t border-black/[0.06] pt-4 text-[11px] text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="size-3 text-[#B8890D] dark:text-[#F5C242]" />
                    Koneksi terenkripsi
                  </span>
                  <span className="font-mono text-[10px] tabular-nums opacity-80">
                    {clockLabel || 'WIB'}
                  </span>
                </div>
              </motion.form>
            </motion.div>

            {/* Kolom kanan: ruang terbuka agar foto admin tampil natural tanpa tertutup */}
            {!bgFailed && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.48, delay: 0.12, ease: EASE_OUT }}
                className="hidden lg:col-span-7 lg:flex lg:min-h-[520px] lg:flex-col lg:items-end lg:justify-end xl:col-span-8"
              >
                <div className="max-w-xs text-right">
                  <div className="mb-1.5 inline-flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-[#F5C242]" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/90">
                      Reefite
                    </span>
                  </div>
                  <p className="font-display text-lg font-bold tracking-tight text-white">
                    Ruang kerja operasional harian warung.
                  </p>
                  <p className="mt-1 font-mono text-xs tabular-nums text-white/75">
                    {clockLabel || 'Asia/Jakarta · WIB'}
                  </p>
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </main>
    </MotionConfig>
  );
}