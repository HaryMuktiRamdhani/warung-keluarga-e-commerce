import { redirect } from 'next/navigation';
import { AdminLoginForm } from '@/components/admin/AdminLoginForm';
import { createClient } from '@/lib/supabase/server';

export default async function AdminLoginPage({ params }: { params: Promise<{ adminSlug: string }> }) {
  const { adminSlug } = await params;

  // Sudah login sebagai admin -> langsung ke dashboard.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
    if (profile?.role === 'admin') redirect(`/${adminSlug}/dashboard`);
  }

  return <AdminLoginForm slug={adminSlug} />;
}
