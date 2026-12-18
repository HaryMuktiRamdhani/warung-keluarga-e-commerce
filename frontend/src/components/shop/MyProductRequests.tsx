'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquareText,
  PackagePlus,
  XCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { ProductRequestModal } from './ProductRequestModal';
import type { ProductRequest, RequestStatus } from '@/lib/requestsAndReviews';

interface Props {
  onCountChange?: (count: number) => void;
}

export function MyProductRequests({ onCountChange }: Props) {
  const { user } = useAuth();
  const [requests, setRequests] = useState<ProductRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | RequestStatus>('all');
  const [openModal, setOpenModal] = useState(false);

  const load = useCallback(async () => {
    if (!user) {
      setRequests([]);
      setLoading(false);
      return;
    }

    const userId = user.id;
    setLoading(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from('product_requests')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      const rows = (data as ProductRequest[]) ?? [];
      setRequests(rows);
      onCountChange?.(rows.length);
    } finally {
      setLoading(false);
    }
  }, [user, onCountChange]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="grid place-items-center py-20 text-warung-gray">
        <Loader2 className="size-7 animate-spin" />
      </div>
    );
  }

  const filtered = filter === 'all' ? requests : requests.filter((r) => r.status === filter);

  return (
    <div className="space-y-4">
      {/* Toolbar: Filter Status & Tombol Tambah Request */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'all', label: `Semua (${requests.length})` },
            { key: 'pending', label: `Menunggu (${requests.filter((r) => r.status === 'pending').length})` },
            { key: 'approved', label: `Diterima (${requests.filter((r) => r.status === 'approved').length})` },
            { key: 'rejected', label: `Ditolak (${requests.filter((r) => r.status === 'rejected').length})` },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key as 'all' | RequestStatus)}
              className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                filter === item.key
                  ? 'border-warung-green bg-warung-green text-white'
                  : 'border-line bg-surface text-warung-ink hover:border-warung-green/50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setOpenModal(true)}
          className="btn-primary w-full shrink-0 cursor-pointer justify-center py-2! text-xs sm:w-auto"
        >
          <PackagePlus className="size-3.5" /> Request Baru
        </button>
      </div>

      {/* Empty State atau Daftar Kartu Request */}
      {filtered.length === 0 ? (
        <div className="card grid place-items-center gap-3 px-6 py-16 text-center">
          <PackagePlus className="size-11 text-warung-gray/50" />
          <div>
            <h2 className="font-display text-base font-bold text-warung-ink">
              {requests.length === 0 ? 'Belum ada request barang' : 'Tidak ada request di filter ini'}
            </h2>
            <p className="mt-1 text-sm text-warung-gray">
              {requests.length === 0
                ? 'Barang yang kamu cari belum ada di katalog? Ajukan request di sini.'
                : 'Coba pilih filter status lainnya.'}
            </p>
          </div>
          {requests.length === 0 && (
            <button
              type="button"
              onClick={() => setOpenModal(true)}
              className="btn-primary mt-1 cursor-pointer text-xs"
            >
              <PackagePlus className="size-4" /> Ajukan Request Barang
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((req) => (
            <article key={req.id} className="card space-y-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-sm font-bold text-warung-ink wrap-break-word sm:text-base">
                      {req.product_name}
                    </h3>
                    {req.category && (
                      <span className="rounded-full bg-warung-paper-dim px-2 py-0.5 text-[11px] font-medium text-warung-gray">
                        {req.category}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-warung-gray">
                    Diajukan:{' '}
                    {new Date(req.created_at).toLocaleString('id-ID', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>

                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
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
                <p className="rounded-xl bg-warung-paper px-3 py-2 text-xs text-warung-gray wrap-break-word">
                  Catatanmu: <span className="text-warung-ink">{req.notes}</span>
                </p>
              )}

              {req.admin_note && (
                <div
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                    req.status === 'approved'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                      : 'border-rose-500/30 bg-rose-500/10 text-rose-900 dark:text-rose-200'
                  }`}
                >
                  <MessageSquareText className="mt-0.5 size-4 shrink-0" />
                  <div className="min-w-0 flex-1 wrap-break-word">
                    <p className="font-bold">Balasan Admin:</p>
                    <p className="mt-0.5 leading-relaxed">{req.admin_note}</p>
                    {req.reviewed_at && (
                      <p className="mt-1 text-[10px] opacity-75">
                        Diperbarui:{' '}
                        {new Date(req.reviewed_at).toLocaleString('id-ID', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Modal Tambah Request Baru langsung dari tab */}
      <ProductRequestModal
        open={openModal}
        onClose={() => setOpenModal(false)}
        onSubmitted={() => load()}
      />
    </div>
  );
}