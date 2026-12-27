import { ProfileView } from '@/components/shop/ProfileView';
import { pageMeta } from '@/lib/seo';

export const metadata = {
  ...pageMeta('Profil Saya', 'Kelola informasi akun, nomor WhatsApp, dan alamat pengiriman tersimpan.', '/profile'),
  robots: { index: false },
};

export default function ProfilePage() {
  return (
    <div className="container-page max-w-2xl pb-8 pt-20 lg:pt-24">
      <h1 className="mb-6 text-2xl font-bold text-brand sm:text-3xl">Profil & Alamat Saya</h1>
      <ProfileView />
    </div>
  );
}