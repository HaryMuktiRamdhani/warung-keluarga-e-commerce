"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Home, ShoppingBag, Sparkles } from "lucide-react";

export default function NotFound() {
  const router = useRouter();

  return (
    <section className="relative flex min-h-[75vh] items-center justify-center overflow-hidden px-4 py-16">
      {/* Cahaya latar lembut */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 size-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-warung-green/15 blur-3xl" />

      <div className="container-page relative flex max-w-2xl flex-col items-center text-center">
        {/* Badge Kode Error */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="inline-flex items-center gap-2 rounded-full border border-warung-yellow/30 bg-warung-yellow/10 px-4 py-1.5 text-xs font-bold tracking-wider text-warung-yellow uppercase"
        >
          <Sparkles className="size-3.5" /> Error 404 • Nyasar Nih
        </motion.div>

        {/* Ilustrasi Maskot Kucing Bad Mood + Angka 404 */}
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45, delay: 0.08 }}
          className="relative mt-6 flex items-center justify-center"
        >
          {/* Angka 404 Besar di Belakang */}
          <span
            aria-hidden="true"
            className="select-none font-display text-[110px] font-black leading-none tracking-tighter text-warung-green/15 sm:text-[150px]"
          >
            404
          </span>

          {/* SVG Kucing Warung Cemberut */}
          <motion.svg
            viewBox="0 0 240 200"
            className="absolute size-48 sm:size-56 drop-shadow-xl"
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
            role="img"
            aria-label="Kucing berekspresi cemberut karena halaman tidak ditemukan"
          >
            {/* Bayangan bawah */}
            <ellipse cx="120" cy="182" rx="68" ry="10" fill="rgba(0,0,0,0.28)" />

            {/* Tanda tanya & awan bad mood di atas kepala */}
            <motion.g
              animate={{ opacity: [0.55, 1, 0.55], y: [0, -3, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
            >
              <path
                d="M174 44c0-7 6-12 13-12 6 0 11 4 12 9 5 1 9 5 9 10 0 6-5 10-11 10h-22c-5 0-9-4-9-9 0-4 3-8 8-8z"
                fill="#334155"
              />
              {/* Petir kecil */}
              <path
                d="M190 54l-5 10h5l-3 9 9-12h-5l3-7z"
                fill="#facc15"
              />
            </motion.g>

            {/* Ekor kucing */}
            <motion.path
              d="M158 156c24 0 32-18 22-34"
              fill="none"
              stroke="#475569"
              strokeWidth="12"
              strokeLinecap="round"
              animate={{ d: ["M158 156c24 0 32-18 22-34", "M158 156c26 -6 30 -24 18 -36", "M158 156c24 0 32-18 22-34"] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
            />

            {/* Badan kucing */}
            <ellipse cx="120" cy="145" rx="46" ry="38" fill="#64748b" />
            {/* Perut lebih terang */}
            <ellipse cx="120" cy="152" rx="27" ry="24" fill="#cbd5e1" />

            {/* Kaki depan */}
            <rect x="92" y="164" width="18" height="18" rx="9" fill="#94a3b8" />
            <rect x="130" y="164" width="18" height="18" rx="9" fill="#94a3b8" />

            {/* Telinga kiri & kanan */}
            <path d="M76 86L66 44l38 22z" fill="#64748b" />
            <path d="M80 78l-6-22 20 12z" fill="#f59e0b" opacity="0.65" />
            <path d="M164 86l10-42-38 22z" fill="#64748b" />
            <path d="M160 78l6-22-20 12z" fill="#f59e0b" opacity="0.65" />

            {/* Kepala kucing */}
            <ellipse cx="120" cy="98" rx="50" ry="42" fill="#64748b" />
            {/* Garis loreng dahi */}
            <path d="M110 62l3 11M120 59v13M130 62l-3 11" stroke="#334155" strokeWidth="4" strokeLinecap="round" />

            {/* Mata kanan & kiri (ekspresi bad mood / setengah merem) */}
            <circle cx="99" cy="98" r="9" fill="#0f172a" />
            <circle cx="96" cy="95" r="2.6" fill="#ffffff" />
            <circle cx="141" cy="98" r="9" fill="#0f172a" />
            <circle cx="138" cy="95" r="2.6" fill="#ffffff" />

            {/* Kelopak mata cemberut / alis menukik */}
            <path d="M87 86l24 8" stroke="#334155" strokeWidth="5" strokeLinecap="round" />
            <path d="M153 86l-24 8" stroke="#334155" strokeWidth="5" strokeLinecap="round" />

            {/* Hidung & mulut cemberut */}
            <path d="M115 109h10l-5 6z" fill="#f43f5e" />
            <path
              d="M107 123c6-6 20-6 26 0"
              fill="none"
              stroke="#0f172a"
              strokeWidth="3.5"
              strokeLinecap="round"
            />

            {/* Kumis */}
            <path d="M80 107l-16-4M80 113l-17 1M160 107l16-4M160 113l17 1" stroke="#cbd5e1" strokeWidth="2.5" strokeLinecap="round" />
          </motion.svg>
        </motion.div>

        {/* Judul & Pesan Ramah */}
        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.16 }}
          className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl"
        >
          Waduh, Halamannya Lagi Ngambek!
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.22 }}
          className="mt-3 max-w-md text-sm leading-relaxed text-warung-gray sm:text-base"
        >
          Halaman yang kamu cari nggak ketemu, sudah dipindahkan, atau mungkin lagi
          dalam tahap pengembangan. Yuk balik belanja kebutuhan harianmu!
        </motion.p>

        {/* Tombol Aksi */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.28 }}
          className="mt-8 flex flex-wrap items-center justify-center gap-3"
        >
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-warung-green px-6 py-3 text-sm font-bold text-white shadow-soft transition hover:-translate-y-0.5 hover:bg-warung-green-dark"
          >
            <Home className="size-4" /> Kembali ke Beranda
          </Link>

          <Link
            href="/produk"
            className="inline-flex items-center gap-2 rounded-full border border-warung-yellow/40 bg-warung-yellow/10 px-6 py-3 text-sm font-semibold text-warung-yellow transition hover:-translate-y-0.5 hover:bg-warung-yellow/20"
          >
            <ShoppingBag className="size-4" /> Lihat Produk
          </Link>

          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line bg-surface px-5 py-3 text-sm font-medium text-warung-ink/80 transition hover:-translate-y-0.5 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <ArrowLeft className="size-4" /> Halaman Sebelumnya
          </button>
        </motion.div>
      </div>
    </section>
  );
}