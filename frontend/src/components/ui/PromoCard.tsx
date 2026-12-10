'use client';

import { useCountdown } from '@/hooks/useCountdown';

export interface Promo {
  id: string;
  type: 'harian' | 'mingguan' | 'bulanan';
  title: string;
  description: string;
  image: string;
  expiresAt: string;
}

const TYPE_LABELS = { harian: 'Promo Harian', mingguan: 'Promo Mingguan', bulanan: 'Promo Bulanan' };

function TimeBox({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col items-center rounded-lg bg-warung-green/10 px-2.5 py-1.5">
      <span className="font-mono text-base font-bold text-brand">{String(value).padStart(2, '0')}</span>
      <span className="text-[10px] uppercase tracking-wide text-warung-gray">{label}</span>
    </div>
  );
}

export function PromoCard({ promo }: { promo: Promo }) {
  const t = useCountdown(promo.expiresAt);
  const expired = t !== null && t.total <= 0;

  return (
    <div className="receipt-edge-bottom flex flex-col overflow-hidden rounded-2xl bg-surface shadow-soft ring-1 ring-line">
      <div className="relative aspect-[16/10] w-full overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={promo.image} alt={promo.title} loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />
        <span className="absolute left-3 top-3 rounded-full bg-warung-yellow px-3 py-1 text-xs font-semibold text-warung-ink">
          {TYPE_LABELS[promo.type]}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5 pb-7">
        <h3 className="font-display text-base font-semibold leading-snug text-warung-ink">{promo.title}</h3>
        <p className="text-sm leading-relaxed text-warung-gray">{promo.description}</p>
        <div className="mt-auto min-h-[52px] pt-2">
          {t === null ? null : expired ? (
            <span className="text-xs font-medium text-warung-gray">Promo telah berakhir</span>
          ) : (
            <div className="flex gap-2">
              <TimeBox value={t.days} label="Hari" />
              <TimeBox value={t.hours} label="Jam" />
              <TimeBox value={t.minutes} label="Menit" />
              <TimeBox value={t.seconds} label="Detik" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
