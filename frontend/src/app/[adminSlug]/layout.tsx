import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

export const metadata: Metadata = {
  title: 'Portal',
  robots: { index: false, follow: false, nocache: true },
};

/**
 * Segmen dinamis ini hanya "hidup" bila cocok dengan NEXT_PUBLIC_ADMIN_SECRET_PATH.
 * Selain itu -> 404 biasa, sehingga path admin tidak bisa ditebak/dibedakan dari halaman yang tidak ada.
 */
export default async function AdminSlugLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ adminSlug: string }>;
}) {
  const { adminSlug } = await params;
  const secret = process.env.NEXT_PUBLIC_ADMIN_SECRET_PATH;
  if (!secret || adminSlug !== secret) notFound();
  return <>{children}</>;
}
