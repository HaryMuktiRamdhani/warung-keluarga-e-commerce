'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Award,
  CheckCircle2,
  Clock,
  Compass,
  Fuel,
  HeartHandshake,
  MapPin,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Target,
  Truck,
  Users,
} from 'lucide-react';
import { site, waLink } from '@/lib/site';

interface MilestoneItem {
  year: string;
  badge: string;
  title: string;
  description: string;
  highlight: string;
}

const MILESTONES: MilestoneItem[] = [
  {
    year: '2019',
    badge: 'Awal Berdiri',
    title: 'Etalase Kecil di Depan Rumah',
    description: `${site.namaWarung} mulai membuka pintu pertamanya sebagai warung keluarga sederhana yang menyediakan kebutuhan pokok harian bagi tetangga dan warga sekitar dengan pelayanan ramah dan harga bersahabat.`,
    highlight: 'Fokus pada sembako harian, jajanan anak, dan kebutuhan dapur.',
  },
  {
    year: '2021',
    badge: 'Layanan Baru',
    title: 'Hadirnya Layanan BBM Eceran',
    description:
      'Melihat kebutuhan warga dan pengendara yang sering kesulitan mencari bahan bakar di jam-jam tertentu, kami menambahkan layanan BBM eceran bertakar akurat dan aman untuk motor maupun mobil.',
    highlight: 'Takaran pas, wadah bersih tersegel, siap bantu pengendara sekitar.',
  },
  {
    year: '2024',
    badge: 'Kelengkapan Produk',
    title: 'Ekspansi Ratusan Item Kebutuhan Rumah',
    description:
      'Stok dan variasi barang terus bertambah—mulai dari beras, minyak goreng, minuman dingin, makanan instan, perlengkapan mandi, hingga kebutuhan rumah tangga—sehingga warga cukup belanja di satu tempat.',
    highlight: 'Lengkap untuk belanja harian maupun stok mingguan keluarga.',
  },
  {
    year: '2026',
    badge: 'Transformasi Digital',
    title: 'Belanja Online & Antar ke Depan Pintu',
    description: `Kini ${site.namaWarung} hadir dengan katalog digital interaktif. Pelanggan bisa mengecek stok secara real-time, memesan dari rumah, memilih bayar di tempat (COD) atau QRIS/Transfer, dan pesanan langsung diantar.`,
    highlight: 'Mudah dipesan dari HP, cepat diantar, atau tinggal ambil tanpa antre.',
  },
];

const KEUNGGULAN = [
  {
    title: 'Harga Jujur & Bersahabat',
    desc: 'Harga transparan sesuai harga warung sehari-hari tanpa biaya tersembunyi.',
    icon: HeartHandshake,
    accent: 'bg-emerald-500/15 text-emerald-600',
  },
  {
    title: 'Stok Segar & Terjaga',
    desc: 'Perputaran barang cepat sehingga sembako, makanan, dan minuman selalu dalam kondisi baik.',
    icon: ShieldCheck,
    accent: 'bg-sky-500/15 text-sky-600',
  },
  {
    title: 'Antar Cepat ke Rumah',
    desc: 'Layanan kurir warung siap mengantar belanjaan langsung ke alamat sekitar dengan aman.',
    icon: Truck,
    accent: 'bg-amber-500/15 text-amber-600',
  },
  {
    title: 'Sembako + BBM Sekaligus',
    desc: 'Praktis memesan kebutuhan dapur sekaligus BBM eceran dalam satu tempat.',
    icon: Fuel,
    accent: 'bg-rose-500/15 text-rose-600',
  },
];

export function AboutView() {
  const [activeYear, setActiveYear] = useState<string>(MILESTONES[0].year);
  const [activeTab, setActiveTab] = useState<'visi' | 'misi' | 'komitmen'>('visi');

  const currentMilestone = MILESTONES.find((m) => m.year === activeYear) ?? MILESTONES[0];

  return (
    <div className="min-h-screen pb-20">
      {/* Hero Identitas Warung */}
      <section className="relative overflow-hidden border-b border-line bg-linear-to-b from-warung-green-dark via-warung-green-dark to-warung-paper pb-14 pt-24 text-white dark:to-transparent sm:pb-20 lg:pt-28">
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-warung-yellow/10 blur-3xl" />
        <div className="pointer-events-none absolute -left-24 bottom-0 size-80 rounded-full bg-emerald-400/15 blur-3xl" />

        <div className="container-page relative">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Kiri: Narasi Identitas */}
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-warung-yellow backdrop-blur-xs">
                  <Store className="size-3.5" /> Profil & Identitas Warung
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                  <Sparkles className="size-3.5" /> Melayani Warga Sejak 2019
                </span>
              </div>

              <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
                Tentang {site.namaWarung}
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
                Lebih dari sekadar tempat berbelanja kebutuhan harian—{site.namaWarung} tumbuh dari semangat
                kekeluargaan untuk menjadi tetangga yang selalu siap sedia memenuhi kebutuhan pokok, sembako, hingga
                BBM eceran warga sekitar dengan ramah, jujur, dan terpercaya.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/produk"
                  className="inline-flex items-center gap-2 rounded-full bg-warung-yellow px-5 py-3 text-sm font-bold text-warung-green-dark shadow-md transition hover:brightness-105"
                >
                  <ShoppingBag className="size-4" /> Jelajahi Produk
                </Link>
                <Link
                  href="/lokasi"
                  className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
                >
                  <MapPin className="size-4" /> Kunjungi Warung
                </Link>
              </div>
            </div>

            {/* Kanan: 4 Kartu Sorotan Identitas */}
            <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:col-span-5">
              <div className="rounded-3xl border border-white/15 bg-white/10 p-5 backdrop-blur-md">
                <p className="font-mono text-2xl font-extrabold text-warung-yellow sm:text-3xl">2019</p>
                <p className="mt-1 font-display text-sm font-bold text-white">Tahun Berdiri</p>
                <p className="mt-0.5 text-xs text-white/70">Tumbuh bersama warga sekitar dari generasi ke generasi</p>
              </div>

              <div className="rounded-3xl border border-white/15 bg-white/10 p-5 backdrop-blur-md">
                <p className="font-mono text-2xl font-extrabold text-emerald-300 sm:text-3xl">100%</p>
                <p className="mt-1 font-display text-sm font-bold text-white">Usaha Keluarga</p>
                <p className="mt-0.5 text-xs text-white/70">Dikelola langsung dengan pelayanan hangat & ramah</p>
              </div>

              <div className="rounded-3xl border border-white/15 bg-white/10 p-5 backdrop-blur-md">
                <p className="font-mono text-2xl font-extrabold text-sky-300 sm:text-3xl">8+</p>
                <p className="mt-1 font-display text-sm font-bold text-white">Kategori Lengkap</p>
                <p className="mt-0.5 text-xs text-white/70">Sembako, jajanan, minuman, perawatan diri hingga BBM</p>
              </div>

              <div className="rounded-3xl border border-white/15 bg-white/10 p-5 backdrop-blur-md">
                <p className="font-mono text-2xl font-extrabold text-amber-300 sm:text-3xl">COD</p>
                <p className="mt-1 font-display text-sm font-bold text-white">Antar & Pickup</p>
                <p className="mt-0.5 text-xs text-white/70">Pesan dari rumah, bayar di tempat atau ambil langsung</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="container-page space-y-16 pt-12">
        {/* Bagian 1: Foto Warung + Timeline Perjalanan Interaktif */}
        <section className="grid items-center gap-8 lg:grid-cols-12">
          {/* Foto Tampak Depan Warung */}
          <div className="lg:col-span-5">
            <div className="group relative overflow-hidden rounded-3xl border border-line bg-surface p-2 shadow-soft-lg">
              <div className="relative aspect-4/3 overflow-hidden rounded-2xl bg-warung-paper-dim">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/warung.webp"
                  alt={`Foto tampak depan ${site.namaWarung}`}
                  className="size-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-linear-to-t from-black/65 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 text-white">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-warung-yellow px-3 py-0.5 text-[11px] font-bold text-warung-green-dark">
                    <MapPin className="size-3" /> Warung Keluarga
                  </span>
                  <p className="mt-1.5 font-display text-base font-bold">{site.namaWarung}</p>
                  <p className="line-clamp-1 text-xs text-white/80">{site.alamat}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Cerita & Timeline Interaktif */}
          <div className="space-y-5 lg:col-span-7">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-brand">Jejak Langkah</span>
              <h2 className="mt-1 font-display text-2xl font-bold text-warung-ink sm:text-3xl">
                Perjalanan {site.namaWarung}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-warung-gray">
                Klik tahun di bawah ini untuk menelusuri bagaimana warung keluarga kami berkembang dari etalase
                sederhana menjadi layanan belanja kebutuhan warga yang modern.
              </p>
            </div>

            {/* Selector Tahun Interaktif */}
            <div className="flex flex-wrap gap-2">
              {MILESTONES.map((m) => {
                const isSelected = m.year === activeYear;
                return (
                  <button
                    key={m.year}
                    type="button"
                    onClick={() => setActiveYear(m.year)}
                    className={`cursor-pointer rounded-2xl border px-4 py-2.5 text-left transition ${
                      isSelected
                        ? 'border-warung-green bg-warung-green text-white shadow-md'
                        : 'border-line bg-surface text-warung-ink hover:border-warung-green/50'
                    }`}
                  >
                    <span className="block font-mono text-base font-extrabold">{m.year}</span>
                    <span className={`text-[11px] ${isSelected ? 'text-white/85' : 'text-warung-gray'}`}>
                      {m.badge}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Kartu Detail Milestone Terpilih */}
            <div className="card space-y-3 border-warung-green/30 bg-warung-green/5 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-warung-yellow px-3 py-1 font-mono text-xs font-extrabold text-warung-green-dark">
                  Tahun {currentMilestone.year} · {currentMilestone.badge}
                </span>
              </div>
              <h3 className="font-display text-xl font-bold text-warung-ink">{currentMilestone.title}</h3>
              <p className="text-sm leading-relaxed text-warung-gray">{currentMilestone.description}</p>
              <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs font-medium text-warung-ink">
                <CheckCircle2 className="size-4 shrink-0 text-brand" />
                <span>{currentMilestone.highlight}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Bagian 2: Tab Interaktif Visi, Misi & Komitmen Pelayanan */}
        <section className="card overflow-hidden p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 border-b border-line pb-6 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-brand">Arah & Tujuan</span>
              <h2 className="mt-1 font-display text-2xl font-bold text-warung-ink">
                Visi, Misi & Komitmen Kami
              </h2>
            </div>

            {/* Tab Switcher */}
            <div className="inline-flex rounded-2xl border border-line bg-warung-paper-dim/60 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('visi')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
                  activeTab === 'visi' ? 'bg-warung-green text-white shadow-xs' : 'text-warung-gray hover:text-warung-ink'
                }`}
              >
                <Compass className="size-4" /> Visi
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('misi')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
                  activeTab === 'misi' ? 'bg-warung-green text-white shadow-xs' : 'text-warung-gray hover:text-warung-ink'
                }`}
              >
                <Target className="size-4" /> Misi
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('komitmen')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
                  activeTab === 'komitmen'
                    ? 'bg-warung-green text-white shadow-xs'
                    : 'text-warung-gray hover:text-warung-ink'
                }`}
              >
                <Award className="size-4" /> Komitmen
              </button>
            </div>
          </div>

          <div className="pt-6">
            {activeTab === 'visi' && (
              <div className="grid items-center gap-6 lg:grid-cols-12">
                <div className="flex size-16 items-center justify-center rounded-3xl bg-warung-green/10 text-brand lg:col-span-2">
                  <Compass className="size-8" />
                </div>
                <div className="space-y-2 lg:col-span-10">
                  <span className="text-xs font-semibold uppercase tracking-wider text-brand">Visi {site.namaWarung}</span>
                  <p className="font-display text-lg font-semibold leading-relaxed text-warung-ink sm:text-xl">
                    &ldquo;{site.visi}&rdquo;
                  </p>
                  <p className="text-sm text-warung-gray">
                    Kami percaya kemajuan teknologi harus mempermudah kehidupan warga sekitar tanpa menghilangkan
                    kehangatan sapaan dan kedekatan khas warung tetangga.
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'misi' && (
              <div className="space-y-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-brand">
                  Langkah Nyata Kami Setiap Hari
                </span>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  {site.misi.map((m, idx) => (
                    <div
                      key={m}
                      className="flex items-start gap-3 rounded-2xl border border-line bg-warung-paper-dim/40 p-4"
                    >
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-warung-green font-mono text-xs font-bold text-white">
                        {idx + 1}
                      </span>
                      <p className="text-sm leading-relaxed text-warung-ink">{m}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'komitmen' && (
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-line bg-warung-paper-dim/40 p-5">
                  <Users className="size-6 text-brand" />
                  <h3 className="mt-3 font-display text-base font-bold text-warung-ink">Ramah ke Semua Kalangan</h3>
                  <p className="mt-1 text-xs leading-relaxed text-warung-gray">
                    Melayani anak-anak, ibu rumah tangga, hingga pekerja dengan sabar, sopan, dan sepenuh hati.
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-warung-paper-dim/40 p-5">
                  <ShieldCheck className="size-6 text-brand" />
                  <h3 className="mt-3 font-display text-base font-bold text-warung-ink">Garansi Tukar Barang</h3>
                  <p className="mt-1 text-xs leading-relaxed text-warung-gray">
                    Jika ada produk kemasan rusak atau salah kirim, kami ganti baru dengan cepat tanpa ribet.
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-warung-paper-dim/40 p-5">
                  <Clock className="size-6 text-brand" />
                  <h3 className="mt-3 font-display text-base font-bold text-warung-ink">Siap Sedia Setiap Hari</h3>
                  <p className="mt-1 text-xs leading-relaxed text-warung-gray">
                    Buka dari pagi hingga malam untuk memastikan kebutuhan mendadak keluarga selalu terpenuhi.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Bagian 3: 4 Nilai Pelayanan Utama */}
        <section>
          <div className="mb-6 text-center">
            <span className="text-xs font-semibold uppercase tracking-wider text-brand">Prinsip Kerja Kami</span>
            <h2 className="mt-1 font-display text-2xl font-bold text-warung-ink sm:text-3xl">
              Nilai Pelayanan {site.namaWarung}
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {site.nilaiPelayanan.map((nilai, i) => (
              <div
                key={nilai}
                className="card group relative overflow-hidden p-6 transition hover:-translate-y-1 hover:border-warung-green/50 hover:shadow-soft-lg"
              >
                <span className="absolute right-4 top-3 font-mono text-4xl font-extrabold text-warung-green/10 transition group-hover:text-warung-green/20">
                  0{i + 1}
                </span>
                <span className="flex size-11 items-center justify-center rounded-2xl bg-warung-green font-display text-base font-bold text-white shadow-xs">
                  {i + 1}
                </span>
                <p className="mt-4 font-display text-base font-bold leading-snug text-warung-ink">{nilai}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Bagian 4: Mengapa Belanja di Warung Mamah Zihan */}
        <section>
          <div className="mb-6 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-brand">Keunggulan Layanan</span>
              <h2 className="mt-1 font-display text-2xl font-bold text-warung-ink sm:text-3xl">
                Kenapa Warga Memilih Kami?
              </h2>
            </div>
            <p className="text-xs text-warung-gray">Belanja langsung di tempat maupun online sama nyamannya</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {KEUNGGULAN.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="card p-5">
                  <div className={`flex size-11 items-center justify-center rounded-2xl ${item.accent}`}>
                    <Icon className="size-5" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-warung-ink">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-warung-gray">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Bagian 5: Ajakan Belanja & Kontak Langsung */}
        <section className="card overflow-hidden border-warung-green/30 bg-linear-to-r from-warung-green-dark to-warung-green p-7 text-white sm:p-10">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-warung-yellow">
                <Sparkles className="size-3.5" /> Siap Melayani Anda Hari Ini
              </span>
              <h2 className="font-display text-2xl font-bold sm:text-3xl">
                Butuh Sembako atau BBM Eceran Sekarang?
              </h2>
              <p className="text-sm leading-relaxed text-white/85">
                Langsung pilih barang lewat katalog online kami atau mampir ke {site.alamat}. Kami siap membantu
                kebutuhan harian keluarga Anda!
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/produk"
                className="inline-flex items-center gap-2 rounded-full bg-warung-yellow px-5 py-3 text-sm font-bold text-warung-green-dark shadow-md transition hover:brightness-105"
              >
                <ShoppingBag className="size-4" /> Mulai Belanja
              </Link>
              <a
                href={waLink()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
              >
                <MessageCircle className="size-4" /> Chat WhatsApp
              </a>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}