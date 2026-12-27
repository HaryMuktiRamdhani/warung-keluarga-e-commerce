'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Clock,
  Copy,
  FileQuestion,
  Fuel,
  Headphones,
  Mail,
  MapPin,
  MessageCircle,
  PackageSearch,
  Phone,
  QrCode,
  RefreshCw,
  Send,
  ShoppingBasket,
  Sparkles,
  Store,
} from 'lucide-react';
import { ContactForm } from '@/components/ui/ContactForm';
import { site, waLink } from '@/lib/site';

interface QuickTopic {
  id: string;
  title: string;
  subtitle: string;
  message: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}

const QUICK_TOPICS: QuickTopic[] = [
  {
    id: 'stok',
    title: 'Tanya Stok Barang',
    subtitle: 'Cek ketersediaan sembako / kebutuhan harian',
    message: `Halo ${site.namaWarung}, saya mau tanya ketersediaan stok barang berikut:\n- Nama barang:\n- Jumlah:`,
    icon: ShoppingBasket,
    accentClass: 'bg-emerald-500/15 text-emerald-600',
  },
  {
    id: 'pesanan',
    title: 'Status Pesanan & Antar',
    subtitle: 'Konfirmasi pengiriman atau estimasi kurir tiba',
    message: `Halo ${site.namaWarung}, saya ingin mengecek status pesanan saya:\n- Nama pemesan:\n- Kode / waktu pesanan:`,
    icon: PackageSearch,
    accentClass: 'bg-sky-500/15 text-sky-600',
  },
  {
    id: 'bbm',
    title: 'Pesan / Cek BBM Eceran',
    subtitle: 'Tanya stok Pertalite / Pertamax & pengantaran',
    message: `Halo ${site.namaWarung}, apakah stok BBM eceran tersedia hari ini?\n- Jenis BBM:\n- Jumlah liter:`,
    icon: Fuel,
    accentClass: 'bg-amber-500/15 text-amber-600',
  },
  {
    id: 'retur',
    title: 'Kendala / Tukar Barang',
    subtitle: 'Laporkan produk rusak, bocor, atau salah kirim',
    message: `Halo ${site.namaWarung}, saya ingin melaporkan kendala pada pesanan yang baru diterima:\n- Nama pemesan:\n- Kendala:`,
    icon: RefreshCw,
    accentClass: 'bg-rose-500/15 text-rose-600',
  },
  {
    id: 'supplier',
    title: 'Penawaran Supplier / Grosir',
    subtitle: 'Kerja sama pasokan barang untuk warung',
    message: `Halo ${site.namaWarung}, saya dari pihak supplier/distributor ingin menawarkan kerja sama produk:\n- Nama perusahaan/usaha:\n- Jenis produk:`,
    icon: Store,
    accentClass: 'bg-purple-500/15 text-purple-600',
  },
];

export function ContactView() {
  const [copiedField, setCopiedField] = useState<'wa' | 'email' | null>(null);

  const waDigits = site.whatsapp.replace(/\D/g, '');
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(
    `https://wa.me/${waDigits}`,
  )}`;

  async function handleCopy(text: string, field: 'wa' | 'email') {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2200);
    } catch {
      // Abaikan jika clipboard tidak tersedia
    }
  }

  return (
    <div className="min-h-screen pb-20">
      {/* Hero Header Kontak */}
      <section className="relative overflow-hidden border-b border-line bg-linear-to-b from-warung-green-dark via-warung-green-dark to-warung-paper pb-14 pt-24 text-white dark:to-transparent sm:pb-18 lg:pt-28">
        <div className="container-page">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-warung-yellow backdrop-blur-xs">
                  <Headphones className="size-3.5" /> Layanan Pelanggan
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                  <span className="size-2 animate-pulse rounded-full bg-emerald-400" /> Fast Response via WhatsApp
                </span>
              </div>

              <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
                Kontak {site.namaWarung}
              </h1>
              <p className="text-sm leading-relaxed text-white/80 sm:text-base">
                Ada pertanyaan seputar stok produk, pengantaran pesanan, BBM eceran, atau kerja sama warung? Pilih
                topik pesan cepat di bawah atau hubungi kami langsung.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <a
                href={waLink()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#25D366] px-5 py-3 text-sm font-bold text-white shadow-md transition hover:brightness-105"
              >
                <MessageCircle className="size-4" /> Chat WhatsApp Sekarang
              </a>
              <a
                href={`tel:${site.telepon.replace(/[^0-9+]/g, '')}`}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
              >
                <Phone className="size-4" /> Telepon Warung
              </a>
            </div>
          </div>
        </div>
      </section>

      <div className="container-page space-y-10 pt-10">
        {/* Bagian 1: Template Chat WhatsApp 1-Klik */}
        <section>
          <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
                <Sparkles className="size-3.5" /> Pintasan Chat Instan
              </p>
              <h2 className="font-display text-xl font-bold text-warung-ink sm:text-2xl">
                Pilih Topik, Langsung Terkirim ke WhatsApp
              </h2>
            </div>
            <p className="text-xs text-warung-gray">Format pesan otomatis terisi sesuai kebutuhan Anda</p>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            {QUICK_TOPICS.map((topic) => {
              const Icon = topic.icon;
              const href = `https://wa.me/${waDigits}?text=${encodeURIComponent(topic.message)}`;

              return (
                <a
                  key={topic.id}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="card group flex flex-col justify-between p-4 transition hover:-translate-y-0.5 hover:border-warung-green/50 hover:shadow-soft-lg"
                >
                  <div>
                    <div className={`flex size-10 items-center justify-center rounded-xl ${topic.accentClass}`}>
                      <Icon className="size-5" />
                    </div>
                    <h3 className="mt-3 font-display text-sm font-bold text-warung-ink group-hover:text-brand">
                      {topic.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-warung-gray">{topic.subtitle}</p>
                  </div>

                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-brand">
                    Kirim Pesan <Send className="size-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </a>
              );
            })}
          </div>
        </section>

        {/* Bagian 2: Grid Utama Saluran Kontak (Kiri) + Formulir Pesan (Kanan) */}
        <section className="grid gap-8 lg:grid-cols-12">
          {/* Kolom Kiri: Kontak Langsung, QR Code & Jam Layanan */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            {/* WhatsApp */}
            <div className="card flex items-center justify-between gap-3 p-5 transition hover:border-warung-green/40">
              <a
                href={waLink()}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-w-0 flex-1 items-center gap-4"
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#25D366]/15 text-[#25D366]">
                  <MessageCircle className="size-6" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#25D366]">Utama · Paling Cepat</p>
                  <p className="font-display text-base font-bold text-warung-ink">WhatsApp Admin</p>
                  <p className="truncate font-mono text-xs text-warung-gray">+{site.whatsapp}</p>
                </div>
              </a>
              <button
                type="button"
                onClick={() => handleCopy(`+${site.whatsapp}`, 'wa')}
                title="Salin nomor WhatsApp"
                className="btn-outline shrink-0 cursor-pointer px-3! py-2! text-xs"
              >
                {copiedField === 'wa' ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
                {copiedField === 'wa' ? 'Tersalin' : 'Salin'}
              </button>
            </div>

            {/* Telepon */}
            <a
              href={`tel:${site.telepon.replace(/[^0-9+]/g, '')}`}
              className="card flex items-center gap-4 p-5 transition hover:-translate-y-0.5 hover:border-warung-green/40"
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-warung-green/10 text-brand">
                <Phone className="size-5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-brand">Panggilan Suara</p>
                <p className="font-display text-base font-bold text-warung-ink">Telepon Warung</p>
                <p className="font-mono text-xs text-warung-gray">{site.telepon}</p>
              </div>
            </a>

            {/* Email */}
            <div className="card flex items-center justify-between gap-3 p-5 transition hover:border-warung-green/40">
              <a href={`mailto:${site.email}`} className="flex min-w-0 flex-1 items-center gap-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-warung-green/10 text-brand">
                  <Mail className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-brand">Surat Elektronik</p>
                  <p className="font-display text-base font-bold text-warung-ink">Email Resmi</p>
                  <p className="truncate text-xs text-warung-gray">{site.email}</p>
                </div>
              </a>
              <button
                type="button"
                onClick={() => handleCopy(site.email, 'email')}
                title="Salin alamat email"
                className="btn-outline shrink-0 cursor-pointer px-3! py-2! text-xs"
              >
                {copiedField === 'email' ? (
                  <Check className="size-3.5 text-emerald-500" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                {copiedField === 'email' ? 'Tersalin' : 'Salin'}
              </button>
            </div>

            {/* Kartu Scan QR WhatsApp */}
            <div className="card flex items-center gap-4 p-5">
              <div className="shrink-0 overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrUrl}
                  alt="QR code WhatsApp warung"
                  width={84}
                  height={84}
                  referrerPolicy="no-referrer"
                  className="size-20 object-contain"
                  loading="lazy"
                />
              </div>
              <div className="space-y-1">
                <p className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-warung-ink">
                  <QrCode className="size-4 text-brand" /> Scan QR WhatsApp
                </p>
                <p className="text-xs leading-relaxed text-warung-gray">
                  Sedang buka website ini dari laptop atau komputer? Arahkan kamera HP Anda ke kode QR di samping untuk
                  langsung memulai chat WhatsApp.
                </p>
              </div>
            </div>

            {/* Info Jam Layanan & Pintasan */}
            <div className="card space-y-3 border-warung-green/25 bg-warung-green/5 p-5">
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 size-4 shrink-0 text-brand" />
                <div>
                  <p className="font-display text-sm font-bold text-warung-ink">Waktu Layanan & Respon</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-warung-gray">
                    Pesan dibalas setiap hari selama jam operasional warung. Untuk kebutuhan mendesak atau pesanan antar
                    cepat, disarankan menghubungi via <strong>WhatsApp</strong>.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <Link href="/bantuan" className="btn-outline py-2! text-xs">
                  <FileQuestion className="size-3.5" /> Baca Pusat Bantuan & FAQ
                </Link>
                <Link href="/lokasi" className="btn-outline py-2! text-xs">
                  <MapPin className="size-3.5" /> Lihat Lokasi Warung
                </Link>
              </div>
            </div>
          </div>

          {/* Kolom Kanan: Formulir Pesan */}
          <div className="card p-6 sm:p-8 lg:col-span-7">
            <div className="mb-6 border-b border-line pb-5">
              <span className="text-xs font-semibold uppercase tracking-wider text-brand">Formulir Pesan</span>
              <h2 className="mt-1 font-display text-xl font-bold text-warung-ink sm:text-2xl">
                Kirim Pesan atau Masukan
              </h2>
              <p className="mt-1 text-sm text-warung-gray">
                Isi formulir di bawah ini untuk menyampaikan pertanyaan, saran produk baru yang ingin disediakan di
                warung, maupun masukan layanan.
              </p>
            </div>

            <ContactForm />
          </div>
        </section>
      </div>
    </div>
  );
}