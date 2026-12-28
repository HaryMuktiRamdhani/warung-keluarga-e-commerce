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
    <div className="flex min-h-dvh w-full items-center justify-center bg-[#0B0F14] px-4">
      <div className="h-[440px] w-full max-w-[440px] animate-pulse rounded-[28px] border border-white/10 bg-white/[0.04]" />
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