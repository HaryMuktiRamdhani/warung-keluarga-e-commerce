import type { Metadata, Viewport } from 'next';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import './globals.css';
import { createClient } from '@/lib/supabase/server';
import { ToastProvider } from '@/components/providers/ToastProvider';
import { AuthProvider } from '@/components/providers/AuthProvider';
import { CartProvider } from '@/components/providers/CartProvider';
import { ThemeProvider, THEME_INIT_SCRIPT } from '@/components/providers/ThemeProvider';
import { SITE_URL, site } from '@/lib/site';
import type { Profile } from '@/lib/types';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${site.namaWarung} — Warung Kelontong & BBM Eceran`,
    template: `%s | ${site.namaWarung}`,
  },
  description:
    'Warung Mamah Zihan — warung kelontong keluarga menyediakan sembako, makanan, minuman, kebutuhan harian, dan BBM eceran untuk warga sekitar. Belanja online, antar ke rumah.',
  robots: { index: true, follow: true },
  icons: {
    icon: '/e-commerce-warung.png',
    shortcut: '/e-commerce-warung.png',
    apple: '/e-commerce-warung.png',
  },
  openGraph: { type: 'website', siteName: site.namaWarung, locale: 'id_ID' },
};

export const viewport: Viewport = {
  themeColor: '#1f5c3f',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let profile: Profile | null = null;
  if (user) {
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name, email, phone, address, role, avatar_url')
      .eq('id', user.id)
      .maybeSingle();
    profile = (data as Profile | null) ?? null;
  }

  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh antialiased">
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider initialUser={user ? { id: user.id, email: user.email ?? null } : null} initialProfile={profile}>
              <CartProvider>{children}</CartProvider>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}