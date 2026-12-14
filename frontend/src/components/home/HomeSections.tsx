'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FaWhatsapp } from 'react-icons/fa';
import { ArrowRight, CheckCircle2, MapPin, ShoppingBag, Sparkles, Truck } from 'lucide-react';
import { Reveal } from '@/components/ui/Reveal';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { FeatureCard } from '@/components/ui/FeatureCard';
import { StatisticCard } from '@/components/ui/StatisticCard';
import { PromoCard, type Promo } from '@/components/ui/PromoCard';
import { TestimonialCarousel } from '@/components/ui/TestimonialCarousel';
import type { Testimonial } from '@/components/ui/TestimonialCard';
import { ProductGrid } from '@/components/shop/ProductGrid';
import { apiFetch } from '@/lib/api';
import { site, waLink } from '@/lib/site';
import testimonials from '@/content/testimonials.json';
import type { Product, PromoCoupon } from '@/lib/types';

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
                delay={idx * 0.08}
                className="card relative flex flex-col items-center p-7 text-center transition hover:-translate-y-1 hover:border-warung-green/40 hover:shadow-soft-lg"
              >
                <span className="rounded-full bg-warung-yellow px-3 py-1 font-mono text-xs font-extrabold text-warung-green-dark">
                  LANGKAH {item.step}
                </span>
                <div className="mt-4 flex size-14 items-center justify-center rounded-2xl bg-warung-green/10 text-brand">
                  <Icon className="size-7" />
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-warung-ink">{item.title}</h3>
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
          <FeatureCard key={item.title} icon={item.icon} title={item.title} desc={item.desc} delay={i * 0.06} />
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
            className="inline-flex items-center gap-2 rounded-full border border-warung-green px-6 py-3 text-sm font-semibold text-brand transition hover:bg-warung-green hover:text-white"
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
    <section className="bg-warung-green-dark py-16 dark:bg-[#0e261b]">
      <div className="container-page">
        <Reveal className="grid grid-cols-2 gap-8 lg:grid-cols-4">
          {site.statistik.map((s) => (
            <StatisticCard key={s.label} label={s.label} value={s.value} suffix={s.suffix} />
          ))}
        </Reveal>
      </div>
    </section>
  );
}

export function PromoHighlightSection() {
  const [items, setItems] = useState<Promo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<PromoCoupon[]>('/api/promos')
      .then((data) => {
        const mapped: Promo[] = data
          .filter((c) => c.image_url)
          .slice(0, 3)
          .map((c) => ({
            id: c.id,
            type: c.promo_type,
            title: c.title,
            description: c.description || '',
            image: c.image_url!,
            expiresAt: c.expires_at || '',
          }));
        setItems(mapped);
      })
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="container-page py-20">
      <SectionHeading
        eyebrow="Jangan Sampai Terlewat"
        title="Promo & Voucher Berlangsung"
        description="Belanja kebutuhan harian lebih hemat dengan penawaran spesial minggu ini."
      />
      {loading ? (
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="card h-72 animate-pulse bg-warung-paper-dim" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="mt-12 text-center text-sm text-warung-gray">Belum ada promo berlangsung saat ini.</p>
      ) : (
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((promo) => (
            <PromoCard key={promo.id} promo={promo} />
          ))}
        </div>
      )}
      <Reveal className="mt-10 flex justify-center">
        <Link href="/promo" className="btn-primary rounded-full! px-7! py-3.5!">
          Lihat Semua Promo & Voucher <ArrowRight className="size-4" />
        </Link>
      </Reveal>
    </section>
  );
}

export function TestimoniSection() {
  return (
    <section className="bg-warung-paper-dim py-20">
      <div className="container-page">
        <SectionHeading
          eyebrow="Kata Pelanggan"
          title="Testimoni Warga Sekitar"
          description="Cerita nyata dari pelanggan yang berbelanja setiap hari di warung kami."
        />
        <div className="mt-12">
          <TestimonialCarousel items={testimonials as Testimonial[]} />
        </div>
      </div>
    </section>
  );
}

export function CtaSection() {
  return (
    <section className="container-page py-20">
      <Reveal
        type="zoom"
        className="relative overflow-hidden rounded-3xl border border-warung-green/20 bg-warung-green px-6 py-14 text-center shadow-soft-lg dark:border-white/10 dark:bg-[#143d29] sm:px-12"
      >
        <div className="pointer-events-none absolute -right-10 -top-10 size-44 rounded-full bg-warung-yellow/20 blur-xl" />
        <div className="pointer-events-none absolute -bottom-14 -left-10 size-52 rounded-full bg-white/10 blur-xl" />

        <span className="relative inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold text-warung-yellow">
          <Sparkles className="size-3.5" /> Siap Melayani Setiap Hari
        </span>
        <h2 className="relative mt-3 font-display text-3xl font-extrabold text-white sm:text-4xl">
          Butuh Sesuatu Hari Ini?
        </h2>
        <p className="relative mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
          Hubungi kami langsung lewat WhatsApp untuk cek stok, tanya harga, atau mampir ke {site.alamat}.
        </p>

        <div className="relative mt-8 flex flex-wrap items-center justify-center gap-3">
          <a
            href={waLink()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-warung-yellow px-7 py-3.5 text-sm font-extrabold text-warung-green-dark shadow-soft transition-transform hover:-translate-y-0.5"
          >
            <FaWhatsapp className="size-4" /> Hubungi via WhatsApp
          </a>
          <Link
            href="/lokasi"
            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-xs transition-transform hover:-translate-y-0.5 hover:bg-white/20"
          >
            <MapPin className="size-4" /> Lihat Lokasi Warung
          </Link>
        </div>
      </Reveal>
    </section>
  );
}