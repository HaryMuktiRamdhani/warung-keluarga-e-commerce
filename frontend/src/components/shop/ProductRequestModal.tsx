'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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

export function ProductRequestModal({
  open,
  initialName = '',
  onClose,
  onSubmitted,
}: Props) {
  const { user } = useAuth();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [productName, setProductName] = useState(initialName);
  const [category, setCategory] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setProductName(initialName);
    setErrorMsg(null);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, initialName, onClose]);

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
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengirim request barang',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-90 flex items-end justify-center bg-[#070A0F]/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Request Barang Baru"
            initial={{ opacity: 0, scale: 0.96, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 20 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl border border-black/[0.08] bg-white p-5 shadow-2xl dark:border-white/[0.09] dark:bg-[#141B23] sm:rounded-3xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-black/[0.06] pb-4 dark:border-white/[0.07]">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#F5C242]/15 text-[#A87600] dark:text-[#F5C242]">
                  <PackagePlus className="size-5" />
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-[#141A21] dark:text-white">
                    Request Barang Baru
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Barang belum ada? Titip usulan di sini.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex size-8 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-black/[0.06] hover:text-[#141A21] dark:hover:bg-white/[0.08] dark:hover:text-white"
                aria-label="Tutup"
              >
                <X className="size-4.5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="req-name"
                  className="mb-1.5 block text-xs font-semibold text-[#141A21] dark:text-slate-200"
                >
                  Nama Barang / Merek <span className="text-rose-500">*</span>
                </label>
                <input
                  ref={inputRef}
                  id="req-name"
                  type="text"
                  maxLength={80}
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Contoh: Susu Ultra Cokelat 1L"
                  className="h-11 w-full rounded-xl border border-black/[0.1] bg-[#F7F8FA] px-3.5 text-sm text-[#141A21] outline-none transition placeholder:text-slate-400 focus:border-[#F5C242] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.1] dark:bg-[#0D1117] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242]/70 dark:focus:bg-[#0D1117]"
                />
              </div>

              <div>
                <label
                  htmlFor="req-cat"
                  className="mb-1.5 block text-xs font-semibold text-[#141A21] dark:text-slate-200"
                >
                  Kategori{' '}
                  <span className="font-normal text-slate-400">(opsional)</span>
                </label>
                <select
                  id="req-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-11 w-full cursor-pointer rounded-xl border border-black/[0.1] bg-[#F7F8FA] px-3.5 text-sm text-[#141A21] outline-none transition focus:border-[#F5C242] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.1] dark:bg-[#0D1117] dark:text-white dark:focus:border-[#F5C242]/70"
                >
                  <option value="" className="bg-white dark:bg-[#141B23]">
                    Pilih kategori…
                  </option>
                  {REQUEST_CATEGORIES.map((c) => (
                    <option key={c} value={c} className="bg-white dark:bg-[#141B23]">
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="req-notes"
                  className="mb-1.5 block text-xs font-semibold text-[#141A21] dark:text-slate-200"
                >
                  Catatan / Ukuran{' '}
                  <span className="font-normal text-slate-400">(opsional)</span>
                </label>
                <textarea
                  id="req-notes"
                  rows={2}
                  maxLength={250}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: yang kemasan 500gr atau 1 dus"
                  className="w-full resize-none rounded-xl border border-black/[0.1] bg-[#F7F8FA] px-3.5 py-2.5 text-sm text-[#141A21] outline-none transition placeholder:text-slate-400 focus:border-[#F5C242] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.1] dark:bg-[#0D1117] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242]/70"
                />
              </div>

              {errorMsg && (
                <p className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-300">
                  {errorMsg}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex cursor-pointer items-center justify-center rounded-full border border-black/[0.1] px-5 py-2.5 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.04] dark:border-white/[0.12] dark:text-white dark:hover:bg-white/[0.06]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || productName.trim().length < 3}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#F5C242] px-5 py-2.5 text-xs font-bold text-[#141A21] transition hover:bg-[#F7CE5B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting && <Loader2 className="size-3.5 animate-spin" />}
                  Kirim Request
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}