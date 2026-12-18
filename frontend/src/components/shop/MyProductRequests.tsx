'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Loader2, MessageSquareText, PackagePlus, XCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import type { ProductRequest } from '@/lib/requestsAndReviews';

export function MyProductRequests() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<ProductRequest[]>([]);
  const [loading, setLoading] = useState(true);

 useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    const userId = user.id;

    async function load() {
      const supabase = createClient();
      const { data } = await supabase
        .from('product_requests')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      setRequests((data as ProductRequest[]) ?? []);
      setLoading(false);
    }

    load();
  }, [user]);

  if (!user || loading) {
    return loading ? (
      <div className="grid place-items-center py-8 text-warung-gray">
        <Loader2 className="size-6 animate-spin" />
      </div>
    ) : null;
  }

  if (requests.length === 0) return null;

  return (
    <section className="mt-10 space-y-3">
      <div className="flex items-center gap-2">
        <PackagePlus className="size-5 text-brand" />
        <h2 className="font-display text-lg font-bold text-warung-ink">Riwayat Request Barang</h2>
      </div>

      <div className="grid gap-3">
        {requests.map((req) => (
          <article key={req.id} className="card space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-warung-ink wrap-break-word">
                  {req.product_name}
                </h3>
                {req.category && (
                  <p className="text-xs text-warung-gray">{req.category}</p>
                )}
              </div>

              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  req.status === 'pending'
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : req.status === 'approved'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                }`}
              >
                {req.status === 'pending' && <Clock className="size-3" />}
                {req.status === 'approved' && <CheckCircle2 className="size-3" />}
                {req.status === 'rejected' && <XCircle className="size-3" />}
                {req.status === 'pending' ? 'Menunggu' : req.status === 'approved' ? 'Diterima' : 'Ditolak'}
              </span>
            </div>

            {req.notes && (
              <p className="text-xs text-warung-gray wrap-break-word">
                Catatanmu: {req.notes}
              </p>
            )}

            {req.admin_note && (
              <div
                className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                  req.status === 'approved'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-900 dark:text-rose-200'
                }`}
              >
                <MessageSquareText className="mt-0.5 size-4 shrink-0" />
                <div className="min-w-0 wrap-break-word">
                  <p className="font-bold">Balasan Admin:</p>
                  <p className="mt-0.5">{req.admin_note}</p>
                </div>
              </div>
            )}

            <p className="text-[11px] text-warung-gray">
              Diajukan:{' '}
              {new Date(req.created_at).toLocaleString('id-ID', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}