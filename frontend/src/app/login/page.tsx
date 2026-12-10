import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { LoginForm } from '@/components/auth/LoginForm';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/format';

export const metadata = { title: 'Masuk atau Daftar' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect(next);

  return (
    <div className="grid min-h-dvh place-items-center bg-gradient-to-b from-warung-green/10 to-warung-paper px-4 py-10">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-5 inline-flex items-center gap-1.5 text-sm text-warung-gray hover:text-brand">
          <ArrowLeft className="size-4" /> Kembali ke beranda
        </Link>
        <div className="card p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo_warung.svg" alt="" className="size-11 rounded-xl" />
            <div>
              <h1 className="text-xl font-bold text-brand">Warung Keluarga</h1>
              <p className="text-sm text-warung-gray">Masuk untuk mulai berbelanja</p>
            </div>
          </div>
          <LoginForm next={next} initialError={sp.error ? 'Login dengan Google gagal. Silakan coba lagi.' : null} />
        </div>
      </div>
    </div>
  );
}
