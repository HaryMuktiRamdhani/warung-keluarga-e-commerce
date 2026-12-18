'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Loader2, MessageSquareText, X, XCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import {
  APPROVE_CHIPS,
  REJECT_CHIPS,
  type ProductRequest,
  type RequestStatus,
} from '@/lib/requestsAndReviews';

export function AdminProductRequestsView() {
  const { user } = useAuth();
  const toast = useToast();

  const [requests, setRequests] = useState<ProductRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | RequestStatus>('all');

  // State modal keputusan (wajib alasan)
  const [selected, setSelected] = useState<ProductRequest | null>(null);
  const [decision, setDecision] = useState<'approved' | 'rejected'>('approved');
  const [adminNote, setAdminNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function loadRequests() {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('product_requests')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setRequests((data as ProductRequest[]) ?? []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Gagal memuat daftar request');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openDecisionModal(req: ProductRequest, nextStatus: 'approved' | 'rejected') {
    setSelected(req);
    setDecision(nextStatus);
    setAdminNote('');
  }

  async function handleConfirmDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !user) return;

    const cleanNote = adminNote.trim();
    if (cleanNote.length < 10) {
      toast.error('Alasan keputusan wajib minimal 10 karakter');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('product_requests')
        .update({
          status: decision,
          admin_note: cleanNote,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', selected.id);

      if (error) throw error;

      toast.success(
        decision === 'approved'
          ? 'Request diterima & alasan dikirim ke pelanggan'
          : 'Request ditolak & alasan dikirim ke pelanggan',
      );
      setSelected(null);
      setAdminNote('');
      await loadRequests();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan keputusan');
    } finally {
      setSubmitting(false);
    }
  }

  const filtered = filter === 'all' ? requests : requests.filter((r) => r.status === filter);
  const chips = decision === 'approved' ? APPROVE_CHIPS : REJECT_CHIPS;
  const noteValid = adminNote.trim().length >= 10;

  return (
    <div className="space-y-4">
      {/* Filter */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all', label: `Semua (${requests.length})` },
          { key: 'pending', label: `Pending (${requests.filter((r) => r.status === 'pending').length})` },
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

      {loading ? (
        <div className="grid place-items-center py-16 text-warung-gray">
          <Loader2 className="size-7 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card p-10 text-center text-sm text-warung-gray">
          Belum ada request barang di kategori ini.
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((req) => (
            <div key={req.id} className="card space-y-3 p-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-sm font-bold text-warung-ink wrap-break-word">
                      {req.product_name}
                    </h3>
                    {req.category && (
                      <span className="rounded-full bg-warung-paper-dim px-2 py-0.5 text-[11px] font-medium text-warung-gray">
                        {req.category}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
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
                    <p className="text-xs text-warung-gray wrap-break-word">Catatan pelanggan: {req.notes}</p>
                  )}
                  <p className="text-[11px] text-warung-gray">
                    {new Date(req.created_at).toLocaleString('id-ID', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>

                {req.status === 'pending' && (
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => openDecisionModal(req, 'approved')}
                      className="btn-primary cursor-pointer py-1.5! px-3! text-xs"
                    >
                      <CheckCircle2 className="size-3.5" /> Terima
                    </button>
                    <button
                      type="button"
                      onClick={() => openDecisionModal(req, 'rejected')}
                      className="cursor-pointer rounded-xl border border-rose-500/40 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500 hover:text-white"
                    >
                      <XCircle className="mr-1 inline size-3.5" /> Tolak
                    </button>
                  </div>
                )}
              </div>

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
                    <p className="font-bold">Catatan Keputusan Admin:</p>
                    <p className="mt-0.5">{req.admin_note}</p>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal Konfirmasi Keputusan Wajib Alasan */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-warung-ink">
                  {decision === 'approved' ? 'Terima Request Barang' : 'Tolak Request Barang'}
                </h3>
                <p className="mt-0.5 text-xs text-warung-gray wrap-break-word">{selected.product_name}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1 text-warung-gray hover:bg-black/5"
              >
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmDecision} className="mt-4 space-y-3.5">
              <div>
                <p className="mb-1.5 text-[11px] font-semibold text-warung-gray">Pilih alasan cepat:</p>
                <div className="flex flex-wrap gap-1.5">
                  {chips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setAdminNote(chip)}
                      className="cursor-pointer rounded-lg border border-line bg-warung-paper/60 px-2.5 py-1 text-left text-[11px] text-warung-ink hover:border-warung-green/50"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="admin-note" className="label text-xs">
                  Alasan Keputusan * <span className="font-normal text-warung-gray">(wajib min. 10 karakter)</span>
                </label>
                <textarea
                  id="admin-note"
                  rows={3}
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  placeholder="Jelaskan alasan kenapa request ini diterima/ditolak..."
                  className="input text-sm"
                />
                <p
                  className={`mt-1 text-[11px] ${
                    noteValid ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {adminNote.trim().length}/10 karakter minimum
                </p>
              </div>

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="btn-outline justify-center py-2! text-xs"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || !noteValid}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    decision === 'approved' ? 'bg-warung-green hover:bg-warung-green-dark' : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {submitting && <Loader2 className="size-3.5 animate-spin" />}
                  Konfirmasi {decision === 'approved' ? 'Terima' : 'Tolak'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}