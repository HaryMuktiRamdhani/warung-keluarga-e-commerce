'use client';

import { useEffect, useState } from 'react';
import { Loader2, PackagePlus, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { REQUEST_CATEGORIES } from '@/lib/requestsAndReviews';

interface Props {
  open: boolean;
  initialName?: string;
  onClose: () => void;
  onSubmitted?: () => void;
}

export function ProductRequestModal({ open, initialName = '', onClose, onSubmitted }: Props) {
  const { user } = useAuth();
  const toast = useToast();

  const [productName, setProductName] = useState(initialName);
  const [category, setCategory] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setProductName(initialName);
      setErrorMsg(null);
    }
  }, [open, initialName]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!user) {
      toast.error('Silakan login terlebih dahulu untuk request barang');
      return;
    }

    const cleanName = productName.trim();
    if (cleanName.length < 3) {
      setErrorMsg('Nama barang minimal 3 karakter (mis. Indomie Kari).');
      return;
    }
    if (cleanName.length > 80) {
      setErrorMsg('Nama barang maksimal 80 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();

      // Anti-spam: cek apakah user masih punya request pending dengan nama mirip
      const { data: existing } = await supabase
        .from('product_requests')
        .select('id')
        .eq('user_id', user.id)
        .eq('status', 'pending')
        .ilike('product_name', cleanName)
        .limit(1);

      if (existing && existing.length > 0) {
        setErrorMsg('Kamu sudah me-request barang ini, tunggu balasan admin ya.');
        return;
      }

      const { error } = await supabase.from('product_requests').insert({
        user_id: user.id,
        product_name: cleanName,
        category: category || null,
        notes: notes.trim() || null,
      });

      if (error) throw error;

      toast.success('Request barang terkirim! Admin akan segera meninjau.');
      setProductName('');
      setCategory('');
      setNotes('');
      onSubmitted?.();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim request barang');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-warung-green/12 text-brand">
              <PackagePlus className="size-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-warung-ink">Request Barang Baru</h2>
              <p className="text-xs text-warung-gray">Barang belum ada? Titip usulan di sini.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-warung-gray hover:bg-black/5"
            aria-label="Tutup"
          >
            <X className="size-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="req-name" className="label text-xs">
              Nama Barang / Merek *
            </label>
            <input
              id="req-name"
              type="text"
              maxLength={80}
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="Contoh: Susu Ultra Cokelat 1L"
              className="input text-sm"
            />
          </div>

          <div>
            <label htmlFor="req-cat" className="label text-xs">
              Kategori <span className="font-normal text-warung-gray">(opsional)</span>
            </label>
            <select
              id="req-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="input text-sm"
            >
              <option value="">Pilih kategori…</option>
              {REQUEST_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="req-notes" className="label text-xs">
              Catatan / Ukuran <span className="font-normal text-warung-gray">(opsional)</span>
            </label>
            <textarea
              id="req-notes"
              rows={2}
              maxLength={250}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: yang kemasan 500gr atau 1 dus"
              className="input text-sm"
            />
          </div>

          {errorMsg && (
            <p className="rounded-xl bg-rose-500/12 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="btn-outline justify-center py-2! text-xs">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || productName.trim().length < 3}
              className="btn-primary justify-center py-2! text-xs disabled:opacity-50"
            >
              {submitting && <Loader2 className="size-3.5 animate-spin" />}
              Kirim Request
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}