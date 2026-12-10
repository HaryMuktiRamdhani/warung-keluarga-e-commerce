import { FaBoxOpen, FaClock, FaGasPump, FaHeart, FaMapMarkerAlt, FaStore, FaTags } from 'react-icons/fa';
import type { IconType } from 'react-icons';
import { Reveal } from './Reveal';

// Nama ikon di site.json -> komponen ikon (tanpa import * agar bundle kecil)
const ICONS: Record<string, IconType> = { FaBoxOpen, FaClock, FaGasPump, FaHeart, FaMapMarkerAlt, FaTags, FaStore };

export function FeatureCard({ icon, title, desc, delay = 0 }: { icon: string; title: string; desc: string; delay?: number }) {
  const Icon = ICONS[icon] ?? FaStore;
  return (
    <Reveal delay={delay} className="h-full">
      <div className="flex h-full flex-col gap-4 rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-line transition-transform hover:-translate-y-1">
        <span className="flex size-12 items-center justify-center rounded-xl bg-warung-green/10 text-xl text-brand">
          <Icon />
        </span>
        <h3 className="font-display text-lg font-semibold text-warung-ink">{title}</h3>
        <p className="text-sm leading-relaxed text-warung-gray">{desc}</p>
      </div>
    </Reveal>
  );
}
