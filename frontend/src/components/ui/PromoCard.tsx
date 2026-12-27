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
    <div className="flex min-w-12 flex-col items-center rounded-xl border border-line bg-[#F7F8FA] px-2.5 py-1.5 dark:bg-[#111820]">
      <span className="font-mono text-base font-bold tabular-nums text-[#141A21] dark:text-[#F5C242]">
        {String(value).padStart(2, '0')}
      </span>
      <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</span>
    </div>
  );
}

export function PromoCard({ promo }: { promo: Promo }) {
  const t = useCountdown(promo.expiresAt);
  const expired = t !== null && t.total <= 0;

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-soft transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 hover:border-[#F5C242]/50 hover:shadow-soft-lg">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F7F8FA] dark:bg-[#111820]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={promo.image}
          alt={promo.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="size-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
        />
        <span className="absolute left-3 top-3 rounded-full bg-[#F5C242] px-3 py-1 text-[11px] font-bold text-[#141A21] shadow-xs">
          {TYPE_LABELS[promo.type]}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h3 className="font-display text-base font-semibold leading-snug text-[#141A21] dark:text-white">
          {promo.title}
        </h3>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">{promo.description}</p>
        <div className="mt-auto min-h-[52px] pt-2">
          {t === null ? null : expired ? (
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Promo telah berakhir</span>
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
