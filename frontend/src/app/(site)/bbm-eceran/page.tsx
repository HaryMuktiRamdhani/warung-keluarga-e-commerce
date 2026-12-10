import { FaClock, FaGasPump, FaShieldAlt } from 'react-icons/fa';
import { Reveal } from '@/components/ui/Reveal';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { Faq } from '@/components/ui/Faq';
import { formatRupiah } from '@/lib/format';
import { pageMeta } from '@/lib/seo';
import bbm from '@/content/bbm.json';

export const metadata = pageMeta(
  'BBM Eceran',
  'Informasi harga, stok, dan jam pelayanan BBM eceran (Pertalite, Pertamax) di warung kami.',
  '/bbm-eceran',
);

const STOCK: Record<string, { label: string; className: string }> = {
  tersedia: { label: 'Tersedia', className: 'bg-warung-green/10 text-brand' },
  'hampir-habis': { label: 'Hampir Habis', className: 'bg-warung-yellow/20 text-amber-700 dark:text-amber-300' },
  habis: { label: 'Habis', className: 'bg-gray-200 dark:bg-white/15 text-gray-600 dark:text-gray-300' },
  'belum tersedia': { label: 'Belum Tersedia', className: 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300' },
};

const SAFETY = [
  'Matikan mesin kendaraan sebelum pengisian BBM.',
  'Dilarang merokok atau menyalakan api di area pengisian.',
  'Gunakan wadah yang sesuai standar untuk pembelian dalam jumlah besar.',
  'Ikuti arahan petugas selama proses pengisian berlangsung.',
];

export default function BbmEceranPage() {
  return (
    <>
      <section className="bg-warung-green-dark py-16 text-center">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <Reveal className="flex flex-col items-center gap-3">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-warung-yellow text-2xl text-warung-ink">
              <FaGasPump />
            </span>
            <h1 className="font-display text-3xl font-semibold text-warung-paper sm:text-4xl">Layanan BBM Eceran</h1>
            <p className="text-sm text-warung-paper/80 sm:text-base">
              Melayani kebutuhan bahan bakar untuk kendaraan roda dua dan roda tiga dengan takaran yang akurat.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="container-page py-16">
        <SectionHeading eyebrow="Daftar Harga" title="Jenis & Harga BBM" />
        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {bbm.jenis.map((item, i) => {
            const stock = STOCK[item.stok] ?? { label: 'Status Belum Diatur', className: 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300' };
            return (
              <Reveal key={item.id} delay={i * 0.08}>
                <div className="flex flex-col gap-4 rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-line">
                  <div className="flex items-center justify-between">
                    <span className="flex size-11 items-center justify-center rounded-xl text-lg text-white" style={{ backgroundColor: item.warna }}>
                      <FaGasPump />
                    </span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${stock.className}`}>{stock.label}</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-warung-ink">{item.nama}</h3>
                  <p className="font-mono text-2xl font-bold text-brand">
                    {formatRupiah(item.harga)}
                    <span className="ml-1 text-sm font-normal text-warung-gray">/{item.satuan}</span>
                  </p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>

      <section className="bg-warung-paper-dim py-16">
        <div className="container-page grid gap-8 lg:grid-cols-2">
          <Reveal type="left" className="flex flex-col gap-4 rounded-2xl bg-surface p-8 shadow-soft ring-1 ring-line">
            <span className="flex size-11 items-center justify-center rounded-xl bg-warung-green/10 text-lg text-brand">
              <FaClock />
            </span>
            <h2 className="font-display text-lg font-semibold text-warung-ink">Jam Pelayanan</h2>
            <ul className="flex flex-col gap-2 text-sm text-warung-gray">
              {bbm.jamPelayanan.map((j) => (
                <li key={j.hari} className="flex justify-between">
                  <span>{j.hari}</span>
                  <span className="font-mono text-warung-ink">{j.jam}</span>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal type="right" className="flex flex-col gap-4 rounded-2xl bg-surface p-8 shadow-soft ring-1 ring-line">
            <span className="flex size-11 items-center justify-center rounded-xl bg-warung-green/10 text-lg text-brand">
              <FaShieldAlt />
            </span>
            <h2 className="font-display text-lg font-semibold text-warung-ink">Informasi Keselamatan</h2>
            <ul className="flex flex-col gap-2 text-sm leading-relaxed text-warung-gray">
              {SAFETY.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
        <SectionHeading eyebrow="Sering Ditanyakan" title="FAQ BBM Eceran" />
        <div className="mt-10">
          <Faq items={bbm.faq} />
        </div>
      </section>
    </>
  );
}
