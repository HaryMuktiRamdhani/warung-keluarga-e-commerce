import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { FloatingWhatsApp } from '@/components/ui/FloatingWhatsApp';
import { BackToTop } from '@/components/ui/BackToTop';
import { LoadingScreen } from '@/components/ui/LoadingScreen';

/** Kerangka halaman customer: splash, navbar, footer, tombol WhatsApp melayang & back-to-top. */
export function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-warung-paper pb-24 text-warung-ink lg:pb-0">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-warung-green focus:px-4 focus:py-2 focus:text-warung-paper"
      >
        Lompat ke konten utama
      </a>
      <LoadingScreen />
      <Navbar />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <Footer />
      <FloatingWhatsApp />
      <BackToTop />
    </div>
  );
}
