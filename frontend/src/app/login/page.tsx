import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthView } from '@/components/auth/AuthView';

export const metadata: Metadata = {
  title: 'Masuk & Daftar',
  description:
    'Masuk atau buat akun Reefite untuk belanja kebutuhan harian lebih cepat dan memantau pesananmu.',
};

function AuthFallback() {
  return (
    <div className="fixed inset-0 flex h-dvh w-full items-center justify-center overflow-hidden bg-[#F5C242] px-4 dark:bg-[#0B0F14] lg:justify-end lg:pr-[6vw] xl:pr-[9vw]">
      <div className="h-[420px] w-full max-w-[408px] animate-pulse rounded-2xl border border-[#141A21]/10 bg-white/80 dark:border-white/10 dark:bg-[#141A21]" />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthFallback />}>
      <AuthView />
    </Suspense>
  );
}