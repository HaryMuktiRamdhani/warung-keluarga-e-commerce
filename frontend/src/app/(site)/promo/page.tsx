import { PageHeading, SectionHeading } from '@/components/ui/SectionHeading';
import { PromoCard, type Promo } from '@/components/ui/PromoCard';
import { pageMeta } from '@/lib/seo';
import promos from '@/content/promos.json';

export const metadata = pageMeta('Promo', 'Promo harian, mingguan, dan bulanan yang sedang berlangsung di warung kami.', '/promo');

const GROUPS = [
  { type: 'harian', title: 'Promo Hari Ini' },
  { type: 'mingguan', title: 'Promo Mingguan' },
  { type: 'bulanan', title: 'Promo Bulanan' },
];

export default function PromoPage() {
  return (
    <section className="container-page py-14">
      <PageHeading eyebrow="Penawaran Spesial" title="Promo Warung" />
      {GROUPS.map((group) => {
        const items = (promos as Promo[]).filter((p) => p.type === group.type);
        if (items.length === 0) return null;
        return (
          <div key={group.type} className="mt-14 first:mt-10">
            <SectionHeading title={group.title} align="left" />
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((p) => (
                <PromoCard key={p.id} promo={p} />
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
