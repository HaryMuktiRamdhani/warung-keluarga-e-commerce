import { notFound, redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin/AdminShell';
import { createClient } from '@/lib/supabase/server';

export const preferredRegion = 'sin1';

/** Penjaga utama area admin (sisi server): harus login DAN role = admin, selain itu 404. */
export default async function AdminPanelLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ adminSlug: string }>;
}) {
  const { adminSlug } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${adminSlug}`);

  const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'admin') notFound();

  return (
    <AdminShell slug={adminSlug} adminName={profile.full_name || user.email || 'Admin'}>
      {children}
    </AdminShell>
  );
}