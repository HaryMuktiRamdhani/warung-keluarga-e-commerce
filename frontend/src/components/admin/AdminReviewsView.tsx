'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, MessageSquareText, Star } from 'lucide-react';
import { PageHeader } from './PageHeader';
import { createClient } from '@/lib/supabase/client';
import { formatDate, orderCode } from '@/lib/format';

type ReviewRow = {
  id: string;
  order_id: string;
  user_id: string;
  rating: number;
  comment: string | null;
  tags: string[] | null;
  created_at: string;
};

export function AdminReviewsView() {
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [namesMap, setNamesMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [starFilter, setStarFilter] = useState<number>(0);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data: revData } = await supabase
        .from('order_reviews')
        .select('*')
        .order('created_at', { ascending: false });

      const rows = (revData as ReviewRow[]) ?? [];
      setReviews(rows);

      const userIds = Array.from(new Set(rows.map((r) => r.user_id).filter(Boolean)));
      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', userIds);

        const map: Record<string, string> = {};
        (profiles ?? []).forEach((p: { id: string; full_name: string | null }) => {
          map[p.id] = p.full_name || 'Pelanggan';
        });
        setNamesMap(map);
      }

      setLoading(false);
    }

    load();
  }, []);

  const stats = useMemo(() => {
    const total = reviews.length;
    const avg = total > 0 ? reviews.reduce((s, r) => s + r.rating, 0) / total : 0;
    const lowCount = reviews.filter((r) => r.rating <= 3).length;
    return { total, avg, lowCount };
  }, [reviews]);

  const filtered = starFilter === 0 ? reviews : reviews.filter((r) => r.rating === starFilter);

  if (loading) {
    return (
      <div className="grid place-items-center py-24 text-warung-gray">
        <Loader2 className="size-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Ulasan & Rating Pembeli"
        subtitle="Pantau kepuasan pelanggan dari pesanan yang telah selesai."
      />

      {/* Ringkasan Rating */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card flex items-center gap-3 p-4">
          <span className="grid size-11 place-items-center rounded-xl bg-amber-500/15 text-amber-500">
            <Star className="size-5 fill-amber-400 text-amber-400" />
          </span>
          <div>
            <p className="text-xs text-warung-gray">Rata-Rata Rating</p>
            <p className="font-display text-2xl font-bold text-warung-ink">
              {stats.avg.toFixed(1)} <span className="text-sm font-normal text-warung-gray">/ 5.0</span>
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="grid size-11 place-items-center rounded-xl bg-warung-green/15 text-brand">
            <MessageSquareText className="size-5" />
          </span>
          <div>
            <p className="text-xs text-warung-gray">Total Ulasan Masuk</p>
            <p className="font-display text-2xl font-bold text-warung-ink">{stats.total}</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="grid size-11 place-items-center rounded-xl bg-rose-500/15 text-rose-500">
            <Star className="size-5" />
          </span>
          <div>
            <p className="text-xs text-warung-gray">Perlu Perhatian (≤ 3★)</p>
            <p className="font-display text-2xl font-bold text-warung-ink">{stats.lowCount}</p>
          </div>
        </div>
      </div>

      {/* Filter Bintang */}
      <div className="flex flex-wrap gap-2">
        {[0, 5, 4, 3, 2, 1].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => setStarFilter(star)}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              starFilter === star
                ? 'border-warung-green bg-warung-green text-white'
                : 'border-line bg-surface text-warung-ink hover:border-warung-green/50'
            }`}
          >
            {star === 0 ? (
              `Semua (${reviews.length})`
            ) : (
              <>
                {star} <Star className="size-3 fill-amber-400 text-amber-400" /> (
                {reviews.filter((r) => r.rating === star).length})
              </>
            )}
          </button>
        ))}
      </div>

      {/* Daftar Ulasan */}
      {filtered.length === 0 ? (
        <div className="card grid place-items-center gap-2 px-6 py-16 text-center">
          <Star className="size-10 text-warung-gray/40" />
          <p className="font-display text-base font-bold text-warung-ink">Belum ada ulasan</p>
          <p className="text-sm text-warung-gray">Ulasan pembeli dari pesanan selesai akan tampil di sini.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((rev) => (
            <article key={rev.id} className="card flex flex-col gap-3 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-display text-sm font-bold text-warung-ink">
                    {namesMap[rev.user_id] || 'Pelanggan'}
                  </p>
                  <p className="text-xs text-warung-gray">
                    <span className="font-mono font-semibold text-brand">{orderCode(rev.order_id)}</span> ·{' '}
                    {formatDate(rev.created_at)}
                  </p>
                </div>
                <div className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-2.5 py-1">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`size-3.5 ${
                        i < rev.rating ? 'fill-amber-400 text-amber-400' : 'text-warung-gray/30'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {rev.tags && rev.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {rev.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-warung-paper-dim px-2.5 py-0.5 text-[11px] font-medium text-warung-ink"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              <p className="text-sm leading-relaxed text-warung-ink wrap-break-word">
                {rev.comment ? rev.comment : <span className="italic text-warung-gray">Tidak ada komentar tambahan.</span>}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}