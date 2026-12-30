'use client';

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Loader2,
  PackagePlus,
  X,
} from 'lucide-react';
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

const NAME_MAX = 80;
const NOTES_MAX = 250;

export function ProductRequestModal({
  open,
  initialName = '',
  onClose,
  onSubmitted,
}: Props) {
  const { user } = useAuth();
  const toast = useToast();

  const headingId = useId();
  const nameInputId = useId();
  const catLabelId = useId();
  const catTriggerId = useId();
  const catListboxId = useId();
  const notesInputId = useId();

  const inputRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listboxRef = useRef<HTMLUListElement | null>(null);
  const onCloseRef = useRef(onClose);
  const submittingRef = useRef(false);
  const catOpenRef = useRef(false);
  const prevOpenRef = useRef(false);

  const [productName, setProductName] = useState(initialName);
  const [category, setCategory] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [catOpen, setCatOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  // Item pertama "" sebagai opsi batal pilih / opsional
  const categoryOptions = useMemo(
    () => ['', ...REQUEST_CATEGORIES] as readonly string[],
    [],
  );

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    submittingRef.current = submitting;
  }, [submitting]);

  useEffect(() => {
    catOpenRef.current = catOpen;
  }, [catOpen]);

  // Reset form hanya saat modal baru dibuka agar re-render parent tidak menghapus ketikan user
  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;

    if (!justOpened) return;

    setProductName(initialName);
    setCategory('');
    setNotes('');
    setErrorMsg(null);
    setCatOpen(false);
    setActiveIndex(0);

    const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, [open, initialName]);

  // Kunci scroll body + handle Escape (tutup dropdown dulu sebelum modal)
  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (catOpenRef.current) {
        e.preventDefault();
        setCatOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (!submittingRef.current) {
        onCloseRef.current();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Tutup dropdown saat klik di luar area kategori
  useEffect(() => {
    if (!catOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (!dropdownRef.current?.contains(e.target as Node)) {
        setCatOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [catOpen]);

  // Pastikan opsi aktif dan list dropdown selalu terlihat
  useEffect(() => {
    if (!catOpen) return;
    const activeEl = listboxRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [catOpen, activeIndex]);

  useEffect(() => {
    if (!catOpen) return;
    const timer = window.setTimeout(() => {
      listboxRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [catOpen]);

  function openCategoryMenu() {
    const idx = Math.max(0, categoryOptions.indexOf(category));
    setActiveIndex(idx);
    setCatOpen(true);
  }

  function selectCategory(val: string) {
    setCategory(val);
    setCatOpen(false);
    triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!catOpen) {
        openCategoryMenu();
      } else {
        setActiveIndex((prev) => (prev + 1) % categoryOptions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!catOpen) {
        openCategoryMenu();
      } else {
        setActiveIndex(
          (prev) => (prev - 1 + categoryOptions.length) % categoryOptions.length,
        );
      }
    } else if (e.key === 'Home' && catOpen) {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End' && catOpen) {
      e.preventDefault();
      setActiveIndex(categoryOptions.length - 1);
    } else if ((e.key === 'Enter' || e.key === ' ') && catOpen) {
      e.preventDefault();
      selectCategory(categoryOptions[activeIndex] ?? '');
    }
  }

  function handleRequestClose() {
    if (submittingRef.current) return;
    setCatOpen(false);
    onClose();
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submittingRef.current) return;
    setErrorMsg(null);
    setCatOpen(false);

    if (!user) {
      const msg = 'Silakan login terlebih dahulu untuk request barang.';
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    const cleanName = productName.trim();
    if (cleanName.length < 3) {
      setErrorMsg('Nama barang minimal 3 karakter (mis. Indomie Kari).');
      inputRef.current?.focus();
      return;
    }
    if (cleanName.length > NAME_MAX) {
      setErrorMsg(`Nama barang maksimal ${NAME_MAX} karakter.`);
      inputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const escapedName = cleanName.replace(/[\\%_]/g, '\\$&');

      // Anti-spam: cek apakah user masih punya request pending dengan nama mirip
      const { data: existing } = await supabase
        .from('product_requests')
        .select('id')
        .eq('user_id', user.id)
        .eq('status', 'pending')
        .ilike('product_name', escapedName)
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
      setCatOpen(false);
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
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm dark:bg-[#070A0F]/75 sm:items-center sm:p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={handleRequestClose}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby={headingId}
              initial={{ opacity: 0, scale: 0.96, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 18 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[92dvh] w-full max-w-[460px] flex-col overflow-y-auto rounded-t-3xl border border-black/[0.08] bg-white text-[#141A21] shadow-2xl dark:border-white/[0.09] dark:bg-[#141B23] dark:text-white sm:max-h-none sm:overflow-visible sm:rounded-3xl"
            >
              {/* Indikator Handle Mobile */}
              <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
                <span className="h-1 w-10 rounded-full bg-black/15 dark:bg-white/20" />
              </div>

              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-black/[0.07] px-5 pb-4 pt-3.5 dark:border-white/[0.07] sm:px-6 sm:pt-5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#F5C242]/20 text-[#9E6E00] dark:bg-[#F5C242]/15 dark:text-[#F5C242]">
                    <PackagePlus className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <h2
                      id={headingId}
                      className="font-display text-base font-bold leading-snug text-[#141A21] dark:text-white"
                    >
                      Request Barang Baru
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Barang belum ada? Titip usulan di sini.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleRequestClose}
                  className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-slate-400 transition hover:bg-black/[0.06] hover:text-[#141A21] disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-white/[0.08] dark:hover:text-white"
                  aria-label="Tutup modal request barang"
                >
                  <X className="size-[18px]" />
                </button>
              </div>

              {/* Form */}
              <form
                onSubmit={handleSubmit}
                className="flex flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:p-6"
              >
                <div className="space-y-4">
                  {/* Nama Barang */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor={nameInputId}
                        className="text-xs font-semibold text-[#141A21] dark:text-slate-200"
                      >
                        Nama Barang / Merek <span className="text-rose-500">*</span>
                      </label>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                        {productName.length}/{NAME_MAX}
                      </span>
                    </div>
                    <input
                      ref={inputRef}
                      id={nameInputId}
                      type="text"
                      maxLength={NAME_MAX}
                      value={productName}
                      onChange={(e) => {
                        setProductName(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="Contoh: Susu Ultra Cokelat 1L"
                      autoComplete="off"
                      className="h-11 w-full rounded-xl border border-black/[0.1] bg-[#F7F8FA] px-3.5 text-sm text-[#141A21] outline-none transition placeholder:text-slate-400 focus:border-[#F5C242] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.1] dark:bg-[#0D1117] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242]/75 dark:focus:bg-[#0D1117]"
                    />
                  </div>

                  {/* Kategori — Custom Accessible Dropdown */}
                  <div ref={dropdownRef} className="relative">
                    <span
                      id={catLabelId}
                      className="mb-1.5 block text-xs font-semibold text-[#141A21] dark:text-slate-200"
                    >
                      Kategori{' '}
                      <span className="font-normal text-slate-400 dark:text-slate-500">
                        (opsional)
                      </span>
                    </span>

                    <button
                      ref={triggerRef}
                      id={catTriggerId}
                      type="button"
                      role="combobox"
                      aria-labelledby={catLabelId}
                      aria-haspopup="listbox"
                      aria-expanded={catOpen}
                      aria-controls={catListboxId}
                      aria-activedescendant={
                        catOpen ? `${catListboxId}-opt-${activeIndex}` : undefined
                      }
                      onClick={() => (catOpen ? setCatOpen(false) : openCategoryMenu())}
                      onKeyDown={handleTriggerKeyDown}
                      className={`flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 text-left text-sm outline-none transition ${
                        catOpen
                          ? 'border-[#F5C242] bg-white ring-2 ring-[#F5C242]/20 dark:border-[#F5C242]/75 dark:bg-[#0D1117]'
                          : 'border-black/[0.1] bg-[#F7F8FA] hover:border-black/[0.2] focus:border-[#F5C242] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.1] dark:bg-[#0D1117] dark:hover:border-white/[0.2] dark:focus:border-[#F5C242]/75 dark:focus:bg-[#0D1117]'
                      }`}
                    >
                      <span
                        className={`truncate ${
                          category
                            ? 'font-medium text-[#141A21] dark:text-white'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {category || 'Pilih kategori…'}
                      </span>
                      <ChevronDown
                        className={`size-4 shrink-0 text-slate-400 transition-transform duration-200 dark:text-slate-500 ${
                          catOpen ? 'rotate-180 text-[#A87600] dark:text-[#F5C242]' : ''
                        }`}
                      />
                    </button>

                    <AnimatePresence>
                      {catOpen && (
                        <motion.ul
                          ref={listboxRef}
                          id={catListboxId}
                          role="listbox"
                          aria-labelledby={catLabelId}
                          initial={{ opacity: 0, y: -6, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -4, scale: 0.98 }}
                          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                          className="relative z-30 mt-2 max-h-52 w-full overflow-y-auto overscroll-contain rounded-2xl border border-black/[0.1] bg-white p-1.5 shadow-xl dark:border-white/[0.12] dark:bg-[#1A222D] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.8)] sm:absolute sm:inset-x-0 sm:top-full sm:mt-1.5"
                        >
                          {categoryOptions.map((opt, idx) => {
                            const selected = category === opt;
                            const highlighted = activeIndex === idx;
                            const label = opt || 'Tanpa kategori';

                            return (
                              <li
                                key={opt || '__none__'}
                                id={`${catListboxId}-opt-${idx}`}
                                role="option"
                                aria-selected={selected}
                                data-option-index={idx}
                              >
                                <button
                                  type="button"
                                  tabIndex={-1}
                                  onMouseEnter={() => setActiveIndex(idx)}
                                  onClick={() => selectCategory(opt)}
                                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                                    selected
                                      ? 'bg-[#F5C242]/20 font-semibold text-[#141A21] dark:bg-[#F5C242]/15 dark:text-[#F5C242]'
                                      : highlighted
                                        ? 'bg-black/[0.05] text-[#141A21] dark:bg-white/[0.08] dark:text-white'
                                        : opt
                                          ? 'text-slate-700 dark:text-slate-200'
                                          : 'text-slate-400 dark:text-slate-400'
                                  }`}
                                >
                                  <span className="truncate">{label}</span>
                                  {selected && (
                                    <Check className="size-4 shrink-0 text-[#9E6E00] dark:text-[#F5C242]" />
                                  )}
                                </button>
                              </li>
                            );
                          })}
                        </motion.ul>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Catatan / Ukuran */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor={notesInputId}
                        className="text-xs font-semibold text-[#141A21] dark:text-slate-200"
                      >
                        Catatan / Ukuran{' '}
                        <span className="font-normal text-slate-400 dark:text-slate-500">
                          (opsional)
                        </span>
                      </label>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                        {notes.length}/{NOTES_MAX}
                      </span>
                    </div>
                    <textarea
                      id={notesInputId}
                      rows={3}
                      maxLength={NOTES_MAX}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Contoh: yang kemasan 500gr atau 1 dus"
                      className="w-full resize-none rounded-xl border border-black/[0.1] bg-[#F7F8FA] px-3.5 py-2.5 text-sm leading-relaxed text-[#141A21] outline-none transition placeholder:text-slate-400 focus:border-[#F5C242] focus:bg-white focus:ring-2 focus:ring-[#F5C242]/20 dark:border-white/[0.1] dark:bg-[#0D1117] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242]/75 dark:focus:bg-[#0D1117]"
                    />
                  </div>

                  {/* Pesan Error */}
                  <AnimatePresence initial={false}>
                    {errorMsg && (
                      <motion.div
                        role="alert"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16 }}
                        className="flex items-start gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-rose-600 dark:border-rose-400/25 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        <AlertCircle className="mt-0.5 size-4 shrink-0" />
                        <span>{errorMsg}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Footer Tombol Aksi */}
                <div className="mt-5 flex flex-col-reverse gap-2.5 border-t border-black/[0.07] pt-4 dark:border-white/[0.07] sm:flex-row sm:items-center sm:justify-end">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleRequestClose}
                    className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full border border-black/[0.12] px-5 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.04] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.12] dark:text-white dark:hover:bg-white/[0.06] sm:h-10 sm:text-sm"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || productName.trim().length < 3}
                    className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#F5C242] px-5 text-xs font-bold text-[#141A21] transition hover:bg-[#F7CE5B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:h-10 sm:text-sm"
                  >
                    {submitting && <Loader2 className="size-4 animate-spin" />}
                    Kirim Request
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}