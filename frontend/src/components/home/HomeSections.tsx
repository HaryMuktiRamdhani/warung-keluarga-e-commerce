'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FaWhatsapp } from 'react-icons/fa';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  MapPin,
  ShoppingBag,
  Tag,
  Truck,
} from 'lucide-react';
import { Reveal } from '@/components/ui/Reveal';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { FeatureCard } from '@/components/ui/FeatureCard';
import { StatisticCard } from '@/components/ui/StatisticCard';
import { TestimonialCarousel } from '@/components/ui/TestimonialCarousel';
import type { Testimonial } from '@/components/ui/TestimonialCard';
import { ProductGrid } from '@/components/shop/ProductGrid';
import { apiFetch } from '@/lib/api';
import { site, waLink } from '@/lib/site';
import testimonials from '@/content/testimonials.json';
import type { Product, PromoCoupon } from '@/lib/types';

const BRAND_NAME = 'Reefite';

const CARA_BELANJA = [
  {
    step: '01',
    title: 'Pilih Produk & Takaran',
    desc: 'Cari sembako, jajanan, minuman, atau takaran liter BBM eceran dan masukkan ke keranjang.',
    icon: ShoppingBag,
  },
  {
    step: '02',
    title: 'Tentukan Pickup atau Antar',
    desc: 'Pilih ambil sendiri di warung (gratis ongkir) atau diantar kurir langsung ke depan rumah.',
    icon: Truck,
  },
  {
    step: '03',
    title: 'Bayar Praktis & Terima Pesanan',
    desc: 'Selesaikan pembayaran lewat COD saat barang tiba, QRIS, atau transfer bank dengan konfirmasi cepat.',
    icon: CheckCircle2,
  },
];

interface PromoItem {
  id: string;
  type: string;
  title: string;
  description: string;
  image: string;
  expiresAt: string;
}

function formatPromoExpiry(dateStr: string): string | null {
  if (!dateStr) return null;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatPromoType(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return 'Promo';
  return clean
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function CaraBelanjaSection() {
  return (
    <section className="border-y border-line bg-warung-paper-dim py-16 sm:py-20">
      <div className="container-page">
        <SectionHeading
          eyebrow="Mudah & Cepat"
          title="3 Langkah Belanja di Warung"
          description="Tidak perlu antre lama—pesan dari HP dalam hitungan detik."
        />

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {CARA_BELANJA.map((item, idx) => {
            const Icon = item.icon;
            return (
              <Reveal
                key={item.step}
                delay={idx * 0.06}
                className="card relative flex flex-col items-center p-7 text-center transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 hover:border-[#F5C242]/50 hover:shadow-soft-lg"
              >
                <span className="rounded-full bg-[#F5C242] px-3 py-1 font-mono text-xs font-bold tabular-nums text-[#141A21]">
                  LANGKAH {item.step}
                </span>
                <div className="mt-4 flex size-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-brand">
                  <Icon className="size-7" />
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-warung-ink">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-warung-gray">{item.desc}</p>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function KeunggulanSection() {
  return (
    <section className="container-page py-20">
      <SectionHeading
        eyebrow="Kenapa Memilih Kami"
        title="Keunggulan Warung"
        description="Bukan sekadar tempat belanja, tapi bagian dari keseharian warga sekitar."
      />
      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {site.keunggulan.map((item, i) => (
          <FeatureCard
            key={item.title}
            icon={item.icon}
            title={item.title}
            desc={item.desc}
            delay={i * 0.05}
          />
        ))}
      </div>
    </section>
  );
}

export function ProdukTerlarisSection({ products }: { products: Product[] }) {
  const best = products.filter((p) => p.badge === 'best-seller').slice(0, 4);
  if (best.length === 0) return null;
  return (
    <section className="bg-warung-paper-dim py-20">
      <div className="container-page">
        <SectionHeading
          eyebrow="Favorit Pelanggan"
          title="Produk Terlaris"
          description="Produk yang paling sering dicari dan dibeli oleh pelanggan setia kami."
        />
        <div className="mt-12">
          <ProductGrid products={best} columns="four" />
        </div>
        <Reveal className="mt-10 flex justify-center">
          <Link
            href="/produk"
            className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface px-6 py-3 text-sm font-semibold text-warung-ink transition-colors hover:border-[#F5C242] hover:bg-[#F5C242] hover:text-[#141A21]"
          >
            Lihat Semua Produk <ArrowRight className="size-4" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

export function StatistikSection() {
  return (
    <section className="border-y border-line bg-warung-paper-dim py-16">
      <div className="container-page">
        <Reveal className="grid grid-cols-2 gap-8 lg:grid-cols-4">
          {site.statistik.map((s) => (
            <StatisticCard
              key={s.label}
              label={s.label}
              value={s.value}
              suffix={s.suffix}
            />
          ))}
        </Reveal>
      </div>
    </section>
  );
}

export function PromoHighlightSection() {
  const [items, setItems] = useState<PromoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;

    apiFetch<PromoCoupon[]>('/api/promos')
      .then((data) => {
        if (!active) return;
        const mapped: PromoItem[] = (Array.isArray(data) ? data : [])
          .filter((c) => Boolean(c?.image_url))
          .slice(0, 3)
          .map((c) => ({
            id: c.id,
            type: c.promo_type || 'promo',
            title: c.title,
            description: c.description || '',
            image: c.image_url!,
            expiresAt: c.expires_at || '',
          }));
        setItems(mapped);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (!loading && items.length === 0) return null;

  return (
    <section className="container-page py-16 sm:py-20">
      <SectionHeading
        eyebrow="Penawaran Spesial"
        title="Promo & Voucher Berlangsung"
        description="Belanja kebutuhan harian lebih hemat dengan penawaran pilihan minggu ini."
      />

      {loading ? (
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              <div className="aspect-[16/10] animate-pulse bg-[#ECEFF3] dark:bg-[#171F28]" />
              <div className="space-y-2.5 p-4">
                <div className="h-3 w-20 animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
                <div className="h-3 w-full animate-pulse rounded bg-[#ECEFF3] dark:bg-[#171F28]" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((promo, idx) => {
            const expiryLabel = formatPromoExpiry(promo.expiresAt);
            const showImg = Boolean(promo.image) && !imgErrors[promo.id];

            return (
              <Reveal key={promo.id} delay={idx * 0.05} className="h-full">
                <Link
                  href="/promo"
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-black/[0.07] bg-white transition-[border-color,box-shadow] duration-200 hover:border-black/[0.16] hover:shadow-soft dark:border-white/[0.08] dark:bg-[#141B22] dark:hover:border-white/[0.18]"
                >
                  {/* Media Container — object-contain agar gambar tidak ter-zoom / terpotong */}
                  <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-black/[0.05] bg-[#F7F8FA] p-3 dark:border-white/[0.06] dark:bg-[#171F28]">
                    {showImg ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={promo.image}
                        alt={promo.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setImgErrors((prev) => ({ ...prev, [promo.id]: true }))
                        }
                        className="h-full w-full rounded-lg object-contain transition-transform duration-300 ease-out group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Tag className="size-8 text-slate-300 dark:text-slate-600" />
                      </div>
                    )}

                    <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full bg-[#F5C242] px-2.5 py-0.5 text-[10px] font-semibold text-[#141A21]">
                      {formatPromoType(promo.type)}
                    </span>
                  </div>

                  {/* Body Kartu Promo */}
                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="line-clamp-2 font-display text-sm font-bold leading-snug tracking-tight text-[#141A21] transition-colors group-hover:text-[#B8890D] dark:text-white dark:group-hover:text-[#F5C242] sm:text-[15px]">
                      {promo.title}
                    </h3>

                    {promo.description && (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        {promo.description}
                      </p>
                    )}

                    <div className="mt-auto flex items-center justify-between gap-2 pt-3.5 text-[11px]">
                      {expiryLabel ? (
                        <span className="inline-flex items-center gap-1 font-medium text-slate-500 dark:text-slate-400">
                          <Calendar className="size-3 shrink-0" />
                          <span>s.d. {expiryLabel}</span>
                        </span>
                      ) : (
                        <span className="font-medium text-emerald-600 dark:text-emerald-400">
                          Promo aktif
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 font-semibold text-[#B8890D] transition-colors group-hover:text-[#141A21] dark:text-[#F5C242] dark:group-hover:text-white">
                        Lihat
                        <ArrowRight className="size-3 transition-transform duration-200 group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </div>
      )}

      <Reveal className="mt-10 flex justify-center">
        <Link
          href="/promo"
          className="inline-flex items-center gap-2 rounded-full border border-black/12 bg-white px-7 py-3 text-sm font-semibold text-[#141A21] transition-[background-color,border-color,color] duration-200 hover:border-[#F5C242] hover:bg-[#F5C242] dark:border-white/15 dark:bg-[#171F28] dark:text-white dark:hover:border-[#F5C242] dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
        >
          Lihat Semua Promo <ArrowRight className="size-4" />
        </Link>
      </Reveal>
    </section>
  );
}

export function TestimoniSection() {
  return (
    <section className="border-y border-black/[0.05] bg-[#F7F8FA] py-16 transition-[background-color,border-color] duration-200 dark:border-white/[0.06] dark:bg-[#141B22] sm:py-20">
      <div className="container-page">
        <SectionHeading
          eyebrow="Kata Pelanggan"
          title="Testimoni Warga Sekitar"
          description="Cerita nyata dari pelanggan yang berbelanja setiap hari."
        />
        <div className="mt-10">
          <TestimonialCarousel items={testimonials as Testimonial[]} />
        </div>
      </div>
    </section>
  );
}

export function CtaSection() {
  return (
    <section className="container-page py-16 sm:py-20">
      <Reveal
        type="zoom"
        className="relative overflow-hidden rounded-3xl border border-black/[0.07] bg-[#F7F8FA] px-6 py-14 text-center transition-[background-color,border-color] duration-200 dark:border-white/[0.08] dark:bg-[#141B22] sm:px-12 sm:py-16"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 h-44 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F5C242]/10 blur-3xl"
        />

        <p className="relative inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
          <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          SIAP MELAYANI SETIAP HARI
        </p>
        <h2 className="relative mt-3 font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white sm:text-4xl">
          Butuh Sesuatu Hari Ini?
        </h2>
        <p className="relative mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
          Hubungi {BRAND_NAME} lewat WhatsApp untuk cek stok, tanya harga, atau mampir ke {site.alamat}.
        </p>

        <div className="relative mt-8 flex flex-wrap items-center justify-center gap-3">
          <a
            href={waLink(`Halo ${BRAND_NAME}, saya ingin bertanya mengenai produk.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-[#F5C242] px-7 py-3.5 text-sm font-bold text-[#141A21] shadow-[0_10px_24px_-6px_rgba(245,194,66,0.45)] transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-[#E8B32E]"
          >
            <FaWhatsapp className="size-4" /> Chat WhatsApp
          </a>
          <Link
            href="/lokasi"
            className="inline-flex items-center gap-2 rounded-full border border-black/15 bg-white px-6 py-3.5 text-sm font-semibold text-[#141A21] transition-[transform,background-color,border-color] duration-200 hover:-translate-y-0.5 hover:border-black/25 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          >
            <MapPin className="size-4" /> Lihat Lokasi
          </Link>
        </div>
      </Reveal>
    </section>
  );
}