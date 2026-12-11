'use client';

import { useEffect, useState } from 'react';
import { PromoCard, type Promo } from '@/components/ui/PromoCard';
import { apiFetch } from '@/lib/api';
import type { PromoCoupon } from '@/lib/types';

export function PromoHighlightList() {
  const [items, setItems] = useState<Promo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<PromoCoupon[]>('/api/promos')
      .then((data) => {
        const mapped: Promo[] = data
          .filter((c) => c.image_url) // hanya tampilkan promo yang memiliki gambar banner
          .slice(0, 3) // maksimal 3 kartu di beranda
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

  if (loading) {
    return (
      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((n) => (
          <div key={n} className="card h-72 animate-pulse bg-warung-paper-dim" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <p className="mt-12 text-center text-sm text-warung-gray">
        Belum ada promo berlangsung saat ini.
      </p>
    );
  }

  return (
    <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((promo) => (
        <PromoCard key={promo.id} promo={promo} />
      ))}
    </div>
  );
}