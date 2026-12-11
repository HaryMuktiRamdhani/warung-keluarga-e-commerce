'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, ShoppingBag, Ticket } from 'lucide-react';
import { PageHeading, SectionHeading } from '@/components/ui/SectionHeading';
import { PromoCard, type Promo } from '@/components/ui/PromoCard';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch } from '@/lib/api';
import { formatDate, formatRupiah } from '@/lib/format';
import type { PromoCoupon } from '@/lib/types';

const GROUPS = [
  { type: 'harian', title: 'Promo Hari Ini' },
  { type: 'mingguan', title: 'Promo Mingguan' },
  { type: 'bulanan', title: 'Promo Bulanan' },
];

export default function PromoPage() {
  const toast = useToast();
  const [coupons, setCoupons] = useState<PromoCoupon[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<PromoCoupon[]>('/api/promos')
      .then(setCoupons)
      .catch(() => setCoupons([]));
  }, []);

  function copyCode(code: string) {
    navigator.clipboard.writeText(code);
    setCopied(code);
    toast.success(`Kode kupon ${code} disalin!`);
    setTimeout(() => setCopied(null), 2500);
  }

  // Filter kupon yang memiliki nominal/persen diskon untuk bagian Kode Voucher
  const discountCoupons = coupons.filter((c) => c.discount_value > 0);

  return (
    <section className="container-page py-14">
      <PageHeading eyebrow="Penawaran Spesial" title="Promo & Voucher Warung" />

      {discountCoupons.length > 0 && (
        <div className="mt-10">
          <SectionHeading title="Kode Voucher Belanja Aktif" align="left" />
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {discountCoupons.map((c) => (
              <div key={c.id} className="card flex flex-col justify-between gap-4 border-2 border-dashed border-warung-green/30 p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-warung-yellow px-3 py-1 text-xs font-bold text-warung-ink">
                      <Ticket className="size-3.5" /> VOUCHER DISKON
                    </span>
                    <span className="text-xs font-semibold text-brand">
                      {c.discount_type === 'fixed' ? `Hemat ${formatRupiah(c.discount_value)}` : `Diskon ${c.discount_value}%`}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-bold">{c.title}</h3>
                  {c.description && <p className="mt-1 text-sm text-warung-gray">{c.description}</p>}
                  <p className="mt-3 text-xs text-warung-gray">
                    Min. belanja <strong>{formatRupiah(c.min_purchase)}</strong>
                    {c.max_discount ? ` · Maks. potongan ${formatRupiah(c.max_discount)}` : ''}
                    {c.expires_at ? ` · Berlaku s/d ${formatDate(c.expires_at)}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 border-t border-line pt-3">
                  <button
                    onClick={() => copyCode(c.code)}
                    className="btn-outline flex-1 justify-between py-2! font-mono text-sm font-bold"
                  >
                    <span>{c.code}</span>
                    {copied === c.code ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
                  </button>
                  <Link href="/cart" className="btn-primary py-2! text-xs">
                    <ShoppingBag className="size-3.5" /> Pakai
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {GROUPS.map((group) => {
        const items: Promo[] = coupons
          .filter((c) => c.promo_type === group.type && c.image_url)
          .map((c) => ({
            id: c.id,
            type: c.promo_type,
            title: c.title,
            description: c.description || '',
            image: c.image_url!,
            expiresAt: c.expires_at || '',
          }));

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