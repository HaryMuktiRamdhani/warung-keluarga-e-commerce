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
import { ThemeProvider } from '@/components/providers/ThemeProvider';
import { SITE_URL } from '@/lib/site';
import type { Profile } from '@/lib/types';

// Ditulis langsung di Server Component agar tidak melanggar batas 'use client' Next.js
const THEME_INIT_SCRIPT = `(function(){try{var k="reefite-theme";var legacy=["theme","wmz-theme","wmz_theme","kostflow-theme"];var s=localStorage.getItem(k);if(s!=="dark"&&s!=="light"){for(var i=0;i<legacy.length;i++){var v=localStorage.getItem(legacy[i]);if(v==="dark"||v==="light"){s=v;break;}}}var d=s==="dark"?true:s==="light"?false:window.matchMedia("(prefers-color-scheme: dark)").matches;var r=document.documentElement;r.classList.toggle("dark",d);r.dataset.theme=d?"dark":"light";r.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

const BRAND_NAME = 'Reefite';
const BRAND_DESCRIPTION =
  'Reefite — toko kebutuhan harian modern menyediakan sembako, makanan, minuman, dan BBM eceran. Pesan online, antar cepat ke rumah.';
const LOGO_PATH = '/reefite-icon.png';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: BRAND_NAME,
  title: {
    default: `${BRAND_NAME} — Belanja Harian & BBM Eceran`,
    template: `%s | ${BRAND_NAME}`,
  },
  description: BRAND_DESCRIPTION,
  robots: { index: true, follow: true },
  icons: {
    icon: [{ url: LOGO_PATH, type: 'image/png' }],
    shortcut: [{ url: LOGO_PATH, type: 'image/png' }],
    apple: [{ url: LOGO_PATH, type: 'image/png' }],
  },
  openGraph: {
    type: 'website',
    siteName: BRAND_NAME,
    title: `${BRAND_NAME} — Belanja Harian & BBM Eceran`,
    description: BRAND_DESCRIPTION,
    locale: 'id_ID',
    images: [
      {
        url: LOGO_PATH,
        alt: `Logo ${BRAND_NAME}`,
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: `${BRAND_NAME} — Belanja Harian & BBM Eceran`,
    description: BRAND_DESCRIPTION,
    images: [LOGO_PATH],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFF' },
    { media: '(prefers-color-scheme: dark)', color: '#0F1419' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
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
            <AuthProvider
              initialUser={user ? { id: user.id, email: user.email ?? null } : null}
              initialProfile={profile}
            >
              <CartProvider>{children}</CartProvider>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}