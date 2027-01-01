'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  Banknote,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  MapPin,
  Maximize2,
  QrCode,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { createClient } from '@/lib/supabase/client';
import { formatRupiah } from '@/lib/format';
import type { StoreSettings } from '@/lib/types';

type MainSection = 'bank' | 'ewallet' | 'delivery';
type SelectedBank = 'seabank' | 'jago';
type SelectedWallet = 'dana' | 'gopay';
type SelectedDelivery = 'lokasi' | 'ongkir' | 'cod';
type QrField = 'dana_qr_url' | 'gopay_qr_url';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const MAX_QR_FILE_SIZE_BYTES = 3 * 1024 * 1024; // 3 MB

const COD_DISTANCE_PRESETS = [1, 2, 3, 5] as const;
const COD_AMOUNT_PRESETS = [50000, 100000, 200000, 500000] as const;

interface QrPreviewModalProps {
  title: string;
  url: string | null;
  badgeClass: string;
  onClose: () => void;
}

function QrPreviewModal({ title, url, badgeClass, onClose }: QrPreviewModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Detail ${title}`}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 8 }}
        transition={{ duration: 0.24, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-black/[0.08] bg-white p-5 shadow-2xl dark:border-white/[0.1] dark:bg-[#141B22]"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className={`inline-flex rounded-lg px-2.5 py-1 font-display text-xs font-extrabold ${badgeClass}`}>
              {title}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Pratinjau Detail</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-8 items-center justify-center rounded-full border border-black/[0.08] text-slate-600 transition hover:bg-slate-100 dark:border-white/[0.08] dark:text-slate-300 dark:hover:bg-[#1E2732]"
            aria-label="Tutup pratinjau QRIS"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mx-auto flex aspect-square w-full max-w-[340px] items-center justify-center overflow-hidden rounded-2xl border border-black/[0.06] bg-white p-4">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={`Barcode ${title}`} className="size-full object-contain" />
          ) : (
            <div className="text-center text-xs text-slate-400">
              <QrCode className="mx-auto mb-2 size-10 opacity-40" />
              Belum ada gambar QRIS
            </div>
          )}
        </div>

        {url && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] px-4 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-slate-100 dark:border-white/[0.08] dark:text-white dark:hover:bg-[#1E2732]"
            >
              <ExternalLink className="size-3.5" />
              Buka Gambar Asli
            </a>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center rounded-full bg-[#F5C242] px-5 py-2 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E]"
            >
              Selesai
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

export function AdminSettingsView() {
  const toast = useToast();
  const [form, setForm] = useState<StoreSettings | null>(null);
  const [initialForm, setInitialForm] = useState<StoreSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<QrField | null>(null);

  // Semua state pilihan awal null agar tidak langsung terbuka otomatis
  const [activeSection, setActiveSection] = useState<MainSection | null>(null);
  const [selectedBank, setSelectedBank] = useState<SelectedBank | null>(null);
  const [selectedWallet, setSelectedWallet] = useState<SelectedWallet | null>(null);
  const [selectedDelivery, setSelectedDelivery] = useState<SelectedDelivery | null>(null);

  // Fitur tambahan: copy feedback & lightbox QRIS
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [previewQr, setPreviewQr] = useState<{ title: string; url: string; badgeClass: string } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<StoreSettings>('/api/admin/settings')
      .then((data) => {
        if (!active) return;
        setForm(data);
        setInitialForm(data);
      })
      .catch((e) => {
        if (!active) return;
        toast.error(errorMessage(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, [toast]);

  const isDirty = useMemo(() => {
    if (!form || !initialForm) return false;
    return JSON.stringify(form) !== JSON.stringify(initialForm);
  }, [form, initialForm]);

  const configuredBankCount = useMemo(() => {
    if (!form) return 0;
    return [form.seabank_account_number, form.jago_account_number].filter((v) => Boolean(v?.trim())).length;
  }, [form]);

  const configuredQrCount = useMemo(() => {
    if (!form) return 0;
    return [form.dana_qr_url, form.gopay_qr_url].filter((v) => Boolean(v?.trim())).length;
  }, [form]);

  const codExceedsDeliveryMax = useMemo(() => {
    if (!form) return false;
    return Number(form.cod_max_km) > Number(form.max_delivery_km);
  }, [form]);

  const handleCopy = useCallback(
    async (key: string, value: string, label: string) => {
      const text = value.trim();
      if (!text) {
        toast.error(`${label} masih kosong.`);
        return;
      }
      try {
        await navigator.clipboard.writeText(text);
        setCopiedKey(key);
        toast.success(`${label} berhasil disalin!`);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopiedKey(null), 1800);
      } catch {
        toast.error('Gagal menyalin ke clipboard.');
      }
    },
    [toast]
  );

  function toggleSection(section: MainSection) {
    setActiveSection((prev) => {
      if (prev === section) {
        return null;
      }
      // Reset sub-pilihan setiap berpindah ke kategori utama lain agar user memilih eksplisit
      setSelectedBank(null);
      setSelectedWallet(null);
      setSelectedDelivery(null);
      return section;
    });
  }

  function handleReset() {
    if (!initialForm) return;
    setForm(initialForm);
    toast.success('Perubahan dikembalikan ke pengaturan tersimpan.');
  }

  async function handleUploadQr(field: QrField, file: File) {
    if (!file.type.startsWith('image/')) {
      toast.error('Format file harus berupa gambar (PNG, JPG, atau WEBP).');
      return;
    }
    if (file.size > MAX_QR_FILE_SIZE_BYTES) {
      toast.error('Ukuran gambar maksimal 3 MB agar cepat dimuat.');
      return;
    }

    setUploadingField(field);
    try {
      const supabase = createClient();
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      const path = `qris/${field}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('payment-proofs').upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from('payment-proofs').getPublicUrl(path);
      setForm((prev) => (prev ? { ...prev, [field]: data.publicUrl } : prev));
      toast.success('Barcode QRIS berhasil diunggah! Jangan lupa klik Simpan.');
    } catch (e: unknown) {
      toast.error(errorMessage(e) || 'Gagal mengunggah gambar QRIS');
    } finally {
      setUploadingField(null);
    }
  }

  function handleRemoveQr(field: QrField) {
    setForm((prev) => (prev ? { ...prev, [field]: '' } : prev));
    toast.success('Gambar QRIS dihapus dari formulir. Klik Simpan untuk menerapkan.');
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;

    if (codExceedsDeliveryMax) {
      toast.error('Maksimal jarak COD tidak boleh melebihi batas jarak antar maksimal.');
      return;
    }

    setSaving(true);
    try {
      const updated = await apiFetch<StoreSettings>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setForm(updated);
      setInitialForm(updated);
      toast.success('Pengaturan Pembayaran & Ongkir berhasil disimpan!');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (loading || !form) {
    return (
      <div className="container-page mx-auto max-w-3xl py-24">
        <div className="flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
          <Loader2 className="size-7 animate-spin text-[#B8890D] dark:text-[#F5C242]" />
          <p className="text-sm">Memuat pengaturan toko…</p>
        </div>
      </div>
    );
  }

  const mapsUrl = `https://www.google.com/maps?q=${encodeURIComponent(`${form.store_lat},${form.store_lng}`)}`;

  return (
    <MotionConfig reducedMotion="user">
      <div className="container-page mx-auto max-w-3xl pb-32">
        <PageHeader
          title="Pembayaran & Ongkir"
          subtitle="Pilih kategori di bawah secara berurutan untuk mengelola rekening bank, barcode QRIS, lokasi warung, dan aturan COD."
        />

        {/* Eyebrow & Ringkasan Status Cepat */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE_OUT }}
          className="mb-6 rounded-3xl border border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-[#F5C242]" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B8890D] dark:text-[#F5C242]">
                Ringkasan Aktif
              </span>
            </div>
            {isDirty ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5C242]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#B8890D] dark:text-[#F5C242]">
                <span className="size-1.5 rounded-full bg-[#F5C242]" />
                Ada perubahan
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <CheckCircle2 className="size-3.5 text-emerald-500" />
                Tersinkron
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] px-3.5 py-2.5 dark:border-white/[0.08] dark:bg-[#171F28]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Rekening Bank</p>
              <p className="font-mono text-sm font-semibold tabular-nums text-[#141A21] dark:text-white">
                {configuredBankCount}/2 aktif
              </p>
            </div>
            <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] px-3.5 py-2.5 dark:border-white/[0.08] dark:bg-[#171F28]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">QRIS E-Wallet</p>
              <p className="font-mono text-sm font-semibold tabular-nums text-[#141A21] dark:text-white">
                {configuredQrCount}/2 terpasang
              </p>
            </div>
            <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] px-3.5 py-2.5 dark:border-white/[0.08] dark:bg-[#171F28]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Batas COD</p>
              <p className="font-mono text-sm font-semibold tabular-nums text-[#141A21] dark:text-white">
                {form.cod_max_km} km · {formatRupiah(form.cod_max_amount)}
              </p>
            </div>
          </div>
        </motion.div>

        <form onSubmit={handleSave} className="space-y-4">
          {/* ==================== KATEGORI 01: TRANSFER BANK ==================== */}
          <section className="overflow-hidden rounded-3xl border border-black/[0.07] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
            <button
              type="button"
              onClick={() => toggleSection('bank')}
              aria-expanded={activeSection === 'bank'}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-[#F7F8FA] dark:hover:bg-[#171F28]"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#F5C242]/15 text-[#B8890D] dark:text-[#F5C242]">
                  <Banknote className="size-5" />
                </span>
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    01 · Transfer Bank
                  </p>
                  <h2 className="font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                    Rekening Bank Tujuan
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeSection === 'bank'
                      ? 'Pilih bank di bawah untuk melihat & mengubah rekening'
                      : 'Klik untuk memilih SeaBank atau Bank Jago'}
                  </p>
                </div>
              </div>
              <motion.span
                animate={{ rotate: activeSection === 'bank' ? 180 : 0 }}
                transition={{ duration: 0.25, ease: EASE_OUT }}
                className="flex size-8 shrink-0 items-center justify-center rounded-full border border-black/[0.08] text-slate-600 dark:border-white/[0.08] dark:text-slate-300"
              >
                <ChevronDown className="size-4" />
              </motion.span>
            </button>

            <AnimatePresence initial={false}>
              {activeSection === 'bank' && (
                <motion.div
                  key="section-bank"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: EASE_OUT }}
                  className="border-t border-black/[0.06] p-4 sm:p-5 dark:border-white/[0.08]"
                >
                  <p className="mb-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                    Pilih bank terlebih dahulu untuk membuka detail nomor rekening:
                  </p>

                  {/* Pilihan Bank Vertikal */}
                  <div className="space-y-2.5">
                    {/* SeaBank */}
                    <div className="overflow-hidden rounded-2xl border border-black/[0.07] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#171F28]">
                      <button
                        type="button"
                        onClick={() => setSelectedBank((prev) => (prev === 'seabank' ? null : 'seabank'))}
                        aria-expanded={selectedBank === 'seabank'}
                        className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <div className="flex h-11 w-16 shrink-0 items-center justify-center rounded-xl bg-orange-500 font-display text-xs font-extrabold tracking-tight text-white">
                            SeaBank
                          </div>
                          <div className="min-w-0">
                            <p className="font-display text-sm font-bold text-[#141A21] dark:text-white">
                              Transfer SeaBank
                            </p>
                            <p className="truncate font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                              {selectedBank === 'seabank'
                                ? 'Sedang dibuka'
                                : form.seabank_account_number?.trim()
                                  ? 'Rekening terpasang · Klik untuk edit'
                                  : 'Belum diatur · Klik untuk isi'}
                            </p>
                          </div>
                        </div>
                        <ChevronDown
                          className={`size-4 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
                            selectedBank === 'seabank' ? 'rotate-180 text-[#B8890D] dark:text-[#F5C242]' : ''
                          }`}
                        />
                      </button>

                      <AnimatePresence initial={false}>
                        {selectedBank === 'seabank' && (
                          <motion.div
                            key="bank-seabank-form"
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.2, ease: EASE_OUT }}
                            className="space-y-4 border-t border-black/[0.06] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22]"
                          >
                            <div>
                              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                Nomor Rekening SeaBank
                              </label>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  className="input flex-1 font-mono text-sm tabular-nums"
                                  placeholder="Contoh: 901234567890"
                                  value={form.seabank_account_number ?? ''}
                                  onChange={(e) =>
                                    setForm({ ...form, seabank_account_number: e.target.value.replace(/\D/g, '') })
                                  }
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopy('seabank', form.seabank_account_number ?? '', 'No. rekening SeaBank')
                                  }
                                  className="inline-flex shrink-0 items-center justify-center rounded-xl border border-black/[0.08] bg-[#F7F8FA] px-3 text-slate-600 transition hover:bg-slate-200/70 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-200 dark:hover:bg-[#25303d]"
                                  title="Salin nomor rekening"
                                >
                                  {copiedKey === 'seabank' ? (
                                    <Check className="size-4 text-emerald-500" />
                                  ) : (
                                    <Copy className="size-4" />
                                  )}
                                </button>
                              </div>
                            </div>
                            <div>
                              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                Atas Nama Pemilik Rekening
                              </label>
                              <input
                                type="text"
                                className="input w-full text-sm"
                                placeholder="Contoh: Reefite / Warung Keluarga"
                                value={form.seabank_account_name ?? ''}
                                onChange={(e) => setForm({ ...form, seabank_account_name: e.target.value })}
                              />
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Bank Jago */}
                    <div className="overflow-hidden rounded-2xl border border-black/[0.07] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#171F28]">
                      <button
                        type="button"
                        onClick={() => setSelectedBank((prev) => (prev === 'jago' ? null : 'jago'))}
                        aria-expanded={selectedBank === 'jago'}
                        className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <div className="flex h-11 w-16 shrink-0 items-center justify-center rounded-xl bg-[#F5C242] font-display text-sm font-black tracking-tight text-[#141A21]">
                            Jago
                          </div>
                          <div className="min-w-0">
                            <p className="font-display text-sm font-bold text-[#141A21] dark:text-white">
                              Transfer Bank Jago
                            </p>
                            <p className="truncate font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                              {selectedBank === 'jago'
                                ? 'Sedang dibuka'
                                : form.jago_account_number?.trim()
                                  ? 'Rekening terpasang · Klik untuk edit'
                                  : 'Belum diatur · Klik untuk isi'}
                            </p>
                          </div>
                        </div>
                        <ChevronDown
                          className={`size-4 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
                            selectedBank === 'jago' ? 'rotate-180 text-[#B8890D] dark:text-[#F5C242]' : ''
                          }`}
                        />
                      </button>

                      <AnimatePresence initial={false}>
                        {selectedBank === 'jago' && (
                          <motion.div
                            key="bank-jago-form"
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.2, ease: EASE_OUT }}
                            className="space-y-4 border-t border-black/[0.06] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22]"
                          >
                            <div>
                              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                Nomor Rekening Bank Jago
                              </label>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  className="input flex-1 font-mono text-sm tabular-nums"
                                  placeholder="Contoh: 1029384756"
                                  value={form.jago_account_number ?? ''}
                                  onChange={(e) =>
                                    setForm({ ...form, jago_account_number: e.target.value.replace(/\D/g, '') })
                                  }
                                />
                                <button
                                  type="button"
                                  onClick={() => handleCopy('jago', form.jago_account_number ?? '', 'No. rekening Jago')}
                                  className="inline-flex shrink-0 items-center justify-center rounded-xl border border-black/[0.08] bg-[#F7F8FA] px-3 text-slate-600 transition hover:bg-slate-200/70 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-200 dark:hover:bg-[#25303d]"
                                  title="Salin nomor rekening"
                                >
                                  {copiedKey === 'jago' ? (
                                    <Check className="size-4 text-emerald-500" />
                                  ) : (
                                    <Copy className="size-4" />
                                  )}
                                </button>
                              </div>
                            </div>
                            <div>
                              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                Atas Nama Pemilik Rekening
                              </label>
                              <input
                                type="text"
                                className="input w-full text-sm"
                                placeholder="Contoh: Reefite / Warung Keluarga"
                                value={form.jago_account_name ?? ''}
                                onChange={(e) => setForm({ ...form, jago_account_name: e.target.value })}
                              />
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* ==================== KATEGORI 02: QRIS E-WALLET ==================== */}
          <section className="overflow-hidden rounded-3xl border border-black/[0.07] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
            <button
              type="button"
              onClick={() => toggleSection('ewallet')}
              aria-expanded={activeSection === 'ewallet'}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-[#F7F8FA] dark:hover:bg-[#171F28]"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#F5C242]/15 text-[#B8890D] dark:text-[#F5C242]">
                  <QrCode className="size-5" />
                </span>
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    02 · QRIS E-Wallet
                  </p>
                  <h2 className="font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                    Barcode Pembayaran QRIS
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeSection === 'ewallet'
                      ? 'Pilih e-wallet untuk pratinjau ukuran besar & unggah QRIS'
                      : 'Klik untuk memilih DANA atau GoPay'}
                  </p>
                </div>
              </div>
              <motion.span
                animate={{ rotate: activeSection === 'ewallet' ? 180 : 0 }}
                transition={{ duration: 0.25, ease: EASE_OUT }}
                className="flex size-8 shrink-0 items-center justify-center rounded-full border border-black/[0.08] text-slate-600 dark:border-white/[0.08] dark:text-slate-300"
              >
                <ChevronDown className="size-4" />
              </motion.span>
            </button>

            <AnimatePresence initial={false}>
              {activeSection === 'ewallet' && (
                <motion.div
                  key="section-ewallet"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: EASE_OUT }}
                  className="border-t border-black/[0.06] p-4 sm:p-5 dark:border-white/[0.08]"
                >
                  <p className="mb-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                    Pilih e-wallet untuk mengelola dan melihat detail barcode QRIS:
                  </p>

                  <div className="space-y-2.5">
                    {(['dana', 'gopay'] as const).map((wallet) => {
                      const isDana = wallet === 'dana';
                      const field: QrField = isDana ? 'dana_qr_url' : 'gopay_qr_url';
                      const currentUrl = form[field] ?? '';
                      const isSelected = selectedWallet === wallet;
                      const badgeClass = isDana ? 'bg-sky-500 text-white' : 'bg-teal-600 text-white';
                      const label = isDana ? 'QRIS DANA' : 'QRIS GoPay';

                      return (
                        <div
                          key={wallet}
                          className="overflow-hidden rounded-2xl border border-black/[0.07] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#171F28]"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedWallet((prev) => (prev === wallet ? null : wallet))}
                            aria-expanded={isSelected}
                            className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                          >
                            <div className="flex min-w-0 items-center gap-3.5">
                              <div
                                className={`flex h-11 w-16 shrink-0 items-center justify-center rounded-xl font-display text-sm font-black tracking-tight ${badgeClass}`}
                              >
                                {isDana ? 'DANA' : 'gopay'}
                              </div>
                              <div className="min-w-0">
                                <p className="font-display text-sm font-bold text-[#141A21] dark:text-white">{label}</p>
                                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                  {currentUrl ? 'Barcode aktif terpasang' : 'Belum diunggah'}
                                </p>
                              </div>
                            </div>
                            <ChevronDown
                              className={`size-4 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
                                isSelected ? 'rotate-180 text-[#B8890D] dark:text-[#F5C242]' : ''
                              }`}
                            />
                          </button>

                          <AnimatePresence initial={false}>
                            {isSelected && (
                              <motion.div
                                key={`wallet-${wallet}`}
                                initial={{ opacity: 0, y: -4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -4 }}
                                transition={{ duration: 0.2, ease: EASE_OUT }}
                                className="border-t border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]"
                              >
                                <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
                                  {/* Frame QRIS Proporsional */}
                                  <div className="w-full max-w-[240px] shrink-0">
                                    <div className="group relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border border-black/[0.08] bg-white p-3">
                                      {currentUrl ? (
                                        <>
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img
                                            src={currentUrl}
                                            alt={`Barcode ${label}`}
                                            loading="lazy"
                                            decoding="async"
                                            className="size-full object-contain"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => setPreviewQr({ title: label, url: currentUrl, badgeClass })}
                                            className="absolute inset-x-3 bottom-3 flex items-center justify-center gap-1.5 rounded-full bg-[#141A21]/85 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs transition hover:bg-[#141A21]"
                                          >
                                            <Maximize2 className="size-3.5" />
                                            Lihat Detail
                                          </button>
                                        </>
                                      ) : (
                                        <div className="text-center text-xs text-slate-400">
                                          <QrCode className="mx-auto mb-2 size-9 opacity-40" />
                                          Belum ada foto QRIS
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Aksi & Keterangan */}
                                  <div className="flex-1 space-y-3 text-center sm:text-left">
                                    <span
                                      className={`inline-block rounded-lg px-3 py-1 font-display text-xs font-extrabold ${badgeClass}`}
                                    >
                                      {label}
                                    </span>
                                    <h3 className="font-display text-base font-bold text-[#141A21] dark:text-white">
                                      Pengelolaan Barcode {isDana ? 'DANA' : 'GoPay'}
                                    </h3>
                                    <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                      Gunakan gambar QR resmi yang jelas (PNG/JPG/WEBP, maks. 3 MB). Rasio persegi
                                      disarankan agar mudah di-scan pelanggan di halaman checkout.
                                    </p>

                                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1 sm:justify-start">
                                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F5C242] px-4 py-2 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E]">
                                        {uploadingField === field ? (
                                          <Loader2 className="size-3.5 animate-spin" />
                                        ) : (
                                          <Upload className="size-3.5" />
                                        )}
                                        {uploadingField === field ? 'Mengunggah…' : currentUrl ? 'Ganti Gambar' : 'Unggah QRIS'}
                                        <input
                                          type="file"
                                          accept="image/png,image/jpeg,image/webp"
                                          className="hidden"
                                          disabled={uploadingField === field}
                                          onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            if (f) handleUploadQr(field, f);
                                            e.target.value = '';
                                          }}
                                        />
                                      </label>

                                      {currentUrl && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => setPreviewQr({ title: label, url: currentUrl, badgeClass })}
                                            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] px-3.5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-slate-100 dark:border-white/[0.08] dark:text-white dark:hover:bg-[#1E2732]"
                                          >
                                            <Maximize2 className="size-3.5" />
                                            Perbesar
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleRemoveQr(field)}
                                            className="inline-flex items-center gap-1.5 rounded-full border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
                                          >
                                            <Trash2 className="size-3.5" />
                                            Hapus
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* ==================== KATEGORI 03: LOKASI, ONGKIR & COD ==================== */}
          <section className="overflow-hidden rounded-3xl border border-black/[0.07] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
            <button
              type="button"
              onClick={() => toggleSection('delivery')}
              aria-expanded={activeSection === 'delivery'}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-[#F7F8FA] dark:hover:bg-[#171F28]"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#F5C242]/15 text-[#B8890D] dark:text-[#F5C242]">
                  <Truck className="size-5" />
                </span>
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    03 · Pengantaran & COD
                  </p>
                  <h2 className="font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                    Lokasi, Ongkir & Aturan COD
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeSection === 'delivery'
                      ? 'Pilih sub-pengaturan di bawah untuk menyesuaikan'
                      : 'Klik untuk mengatur koordinat, tarif per km, atau batas COD'}
                  </p>
                </div>
              </div>
              <motion.span
                animate={{ rotate: activeSection === 'delivery' ? 180 : 0 }}
                transition={{ duration: 0.25, ease: EASE_OUT }}
                className="flex size-8 shrink-0 items-center justify-center rounded-full border border-black/[0.08] text-slate-600 dark:border-white/[0.08] dark:text-slate-300"
              >
                <ChevronDown className="size-4" />
              </motion.span>
            </button>

            <AnimatePresence initial={false}>
              {activeSection === 'delivery' && (
                <motion.div
                  key="section-delivery"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: EASE_OUT }}
                  className="border-t border-black/[0.06] p-4 sm:p-5 dark:border-white/[0.08]"
                >
                  <div className="space-y-2.5">
                    {/* Sub-menu: Lokasi & Jam */}
                    <div className="overflow-hidden rounded-2xl border border-black/[0.07] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#171F28]">
                      <button
                        type="button"
                        onClick={() => setSelectedDelivery((prev) => (prev === 'lokasi' ? null : 'lokasi'))}
                        aria-expanded={selectedDelivery === 'lokasi'}
                        className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#B8890D] dark:bg-[#1E2732] dark:text-[#F5C242]">
                            <MapPin className="size-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-display text-sm font-bold text-[#141A21] dark:text-white">
                              Lokasi & Jam Antar
                            </p>
                            <p className="truncate font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                              {form.delivery_open_hour} – {form.delivery_close_hour}
                            </p>
                          </div>
                        </div>
                        <ChevronDown
                          className={`size-4 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
                            selectedDelivery === 'lokasi' ? 'rotate-180 text-[#B8890D] dark:text-[#F5C242]' : ''
                          }`}
                        />
                      </button>

                      <AnimatePresence initial={false}>
                        {selectedDelivery === 'lokasi' && (
                          <motion.div
                            key="del-lokasi"
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.2, ease: EASE_OUT }}
                            className="space-y-4 border-t border-black/[0.06] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                                <Clock className="size-3.5" />
                                Digunakan untuk hitung jarak otomatis
                              </span>
                              <a
                                href={mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B8890D] hover:underline dark:text-[#F5C242]"
                              >
                                Cek di Maps
                                <ExternalLink className="size-3" />
                              </a>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                              <div>
                                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                  Latitude Warung
                                </label>
                                <input
                                  type="number"
                                  step="any"
                                  className="input w-full font-mono text-sm tabular-nums"
                                  value={form.store_lat}
                                  onChange={(e) => setForm({ ...form, store_lat: Number(e.target.value) })}
                                />
                              </div>
                              <div>
                                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                  Longitude Warung
                                </label>
                                <input
                                  type="number"
                                  step="any"
                                  className="input w-full font-mono text-sm tabular-nums"
                                  value={form.store_lng}
                                  onChange={(e) => setForm({ ...form, store_lng: Number(e.target.value) })}
                                />
                              </div>
                              <div>
                                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                  Jam Buka Antar
                                </label>
                                <input
                                  type="time"
                                  className="input w-full font-mono text-sm tabular-nums"
                                  value={form.delivery_open_hour}
                                  onChange={(e) => setForm({ ...form, delivery_open_hour: e.target.value })}
                                />
                              </div>
                              <div>
                                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                  Jam Tutup Antar
                                </label>
                                <input
                                  type="time"
                                  className="input w-full font-mono text-sm tabular-nums"
                                  value={form.delivery_close_hour}
                                  onChange={(e) => setForm({ ...form, delivery_close_hour: e.target.value })}
                                />
                              </div>
                            </div>

                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy('coords', `${form.store_lat}, ${form.store_lng}`, 'Koordinat warung')
                                }
                                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] px-3.5 py-1.5 text-xs font-semibold text-[#141A21] transition hover:bg-slate-100 dark:border-white/[0.08] dark:text-white dark:hover:bg-[#1E2732]"
                              >
                                {copiedKey === 'coords' ? (
                                  <Check className="size-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="size-3.5" />
                                )}
                                Salin Koordinat
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Sub-menu: Tarif Ongkir */}
                    <div className="overflow-hidden rounded-2xl border border-black/[0.07] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#171F28]">
                      <button
                        type="button"
                        onClick={() => setSelectedDelivery((prev) => (prev === 'ongkir' ? null : 'ongkir'))}
                        aria-expanded={selectedDelivery === 'ongkir'}
                        className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#B8890D] dark:bg-[#1E2732] dark:text-[#F5C242]">
                            <Truck className="size-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-display text-sm font-bold text-[#141A21] dark:text-white">
                              Tarif Ongkir & Gratis Ongkir
                            </p>
                            <p className="truncate font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                              {formatRupiah(form.delivery_rate_per_km)}/km · Maks. {form.max_delivery_km} km
                            </p>
                          </div>
                        </div>
                        <ChevronDown
                          className={`size-4 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
                            selectedDelivery === 'ongkir' ? 'rotate-180 text-[#B8890D] dark:text-[#F5C242]' : ''
                          }`}
                        />
                      </button>

                      <AnimatePresence initial={false}>
                        {selectedDelivery === 'ongkir' && (
                          <motion.div
                            key="del-ongkir"
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.2, ease: EASE_OUT }}
                            className="border-t border-black/[0.06] bg-white p-4 dark:border-white/[0.08] dark:bg-[#141B22]"
                          >
                            <div className="grid gap-3 sm:grid-cols-2">
                              <div>
                                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                  Tarif Ongkir per Km (Rp)
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  className="input w-full font-mono text-sm tabular-nums"
                                  value={form.delivery_rate_per_km}
                                  onChange={(e) =>
                                    setForm({ ...form, delivery_rate_per_km: Math.max(0, Number(e.target.value)) })
                                  }
                                />
                              </div>
                              <div>
                                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                  Batas Jarak Antar Maksimal (Km)
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  step="0.5"
                                  className="input w-full font-mono text-sm tabular-nums"
                                  value={form.max_delivery_km}
                                  onChange={(e) =>
                                    setForm({ ...form, max_delivery_km: Math.max(0, Number(e.target.value)) })
                                  }
                                />
                              </div>
                              <div>
                                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                  Batas Jarak Gratis Ongkir (Km)
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  step="0.5"
                                  className="input w-full font-mono text-sm tabular-nums"
                                  value={form.free_delivery_max_km}
                                  onChange={(e) =>
                                    setForm({ ...form, free_delivery_max_km: Math.max(0, Number(e.target.value)) })
                                  }
                                />
                              </div>
                              <div>
                                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                  Minimal Belanja Gratis Ongkir (Rp)
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  className="input w-full font-mono text-sm tabular-nums"
                                  value={form.free_delivery_min_purchase}
                                  onChange={(e) =>
                                    setForm({ ...form, free_delivery_min_purchase: Math.max(0, Number(e.target.value)) })
                                  }
                                />
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Sub-menu: Aturan COD */}
                    <div className="overflow-hidden rounded-2xl border border-black/[0.07] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#171F28]">
                      <button
                        type="button"
                        onClick={() => setSelectedDelivery((prev) => (prev === 'cod' ? null : 'cod'))}
                        aria-expanded={selectedDelivery === 'cod'}
                        className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#B8890D] dark:bg-[#1E2732] dark:text-[#F5C242]">
                            <ShieldCheck className="size-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-display text-sm font-bold text-[#141A21] dark:text-white">
                              Aturan Bayar di Tempat (COD)
                            </p>
                            <p className="truncate font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                              Maks. {form.cod_max_km} km · Maks. {formatRupiah(form.cod_max_amount)}
                            </p>
                          </div>
                        </div>
                        <ChevronDown
                          className={`size-4 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
                            selectedDelivery === 'cod' ? 'rotate-180 text-[#B8890D] dark:text-[#F5C242]' : ''
                          }`}
                        />
                      </button>

                      <AnimatePresence initial={false}>
                        {selectedDelivery === 'cod' && (
                          <motion.div
                            key="del-cod"
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.2, ease: EASE_OUT }}
                            className="space-y-5 border-t border-black/[0.06] bg-white p-4 sm:p-5 dark:border-white/[0.08] dark:bg-[#141B22]"
                          >
                            {/* Jarak COD */}
                            <div className="space-y-2.5">
                              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                Maksimal Jarak COD (Km)
                              </label>
                              <input
                                type="number"
                                min={0}
                                step="0.5"
                                className="input w-full font-mono text-sm tabular-nums"
                                value={form.cod_max_km}
                                onChange={(e) => setForm({ ...form, cod_max_km: Math.max(0, Number(e.target.value)) })}
                              />
                              <div className="flex flex-wrap gap-2">
                                {COD_DISTANCE_PRESETS.map((km) => {
                                  const active = Number(form.cod_max_km) === km;
                                  return (
                                    <button
                                      key={km}
                                      type="button"
                                      onClick={() => setForm({ ...form, cod_max_km: km })}
                                      className={`rounded-full px-3 py-1 font-mono text-xs font-semibold tabular-nums transition ${
                                        active
                                          ? 'bg-[#F5C242] text-[#141A21]'
                                          : 'border border-black/[0.08] bg-[#F7F8FA] text-slate-600 hover:bg-slate-200/70 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300'
                                      }`}
                                    >
                                      {km} km
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Nominal COD */}
                            <div className="space-y-2.5 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
                              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                                Maksimal Total Belanja COD (Rp)
                              </label>
                              <input
                                type="number"
                                min={0}
                                step="5000"
                                className="input w-full font-mono text-sm tabular-nums"
                                value={form.cod_max_amount}
                                onChange={(e) =>
                                  setForm({ ...form, cod_max_amount: Math.max(0, Number(e.target.value)) })
                                }
                              />
                              <div className="flex flex-wrap gap-2">
                                {COD_AMOUNT_PRESETS.map((amount) => {
                                  const active = Number(form.cod_max_amount) === amount;
                                  return (
                                    <button
                                      key={amount}
                                      type="button"
                                      onClick={() => setForm({ ...form, cod_max_amount: amount })}
                                      className={`rounded-full px-3 py-1 font-mono text-xs font-semibold tabular-nums transition ${
                                        active
                                          ? 'bg-[#F5C242] text-[#141A21]'
                                          : 'border border-black/[0.08] bg-[#F7F8FA] text-slate-600 hover:bg-slate-200/70 dark:border-white/[0.08] dark:bg-[#1E2732] dark:text-slate-300'
                                      }`}
                                    >
                                      {formatRupiah(amount)}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Peringatan validasi jarak */}
                            {codExceedsDeliveryMax && (
                              <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                                <p>
                                  Jarak COD (<span className="font-mono font-semibold">{form.cod_max_km} km</span>)
                                  melebihi batas jarak antar maksimal (
                                  <span className="font-mono font-semibold">{form.max_delivery_km} km</span>). Sesuaikan
                                  salah satunya sebelum menyimpan.
                                </p>
                              </div>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* ==================== STICKY ACTION BAR ==================== */}
          <div className="sticky bottom-4 z-30 mt-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-black/[0.08] bg-white/95 px-4 py-3 shadow-lg backdrop-blur-md dark:border-white/[0.08] dark:bg-[#141B22]/95">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {isDirty ? (
                  <span className="font-medium text-[#B8890D] dark:text-[#F5C242]">
                    Ada perubahan belum disimpan
                  </span>
                ) : (
                  'Semua pengaturan sudah tersimpan'
                )}
              </p>

              <div className="flex items-center gap-2">
                {isDirty && (
                  <button
                    type="button"
                    onClick={handleReset}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:border-white/[0.08] dark:text-slate-300 dark:hover:bg-[#1E2732]"
                  >
                    <RotateCcw className="size-3.5" />
                    Reset
                  </button>
                )}

                <motion.button
                  type="submit"
                  disabled={saving || codExceedsDeliveryMax}
                  whileTap={{ scale: 0.97 }}
                  className="inline-flex items-center gap-2 rounded-full bg-[#F5C242] px-5 py-2.5 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                >
                  {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                  {saving ? 'Menyimpan…' : 'Simpan Perubahan'}
                </motion.button>
              </div>
            </div>
          </div>
        </form>

        {/* Modal Detail QRIS */}
        <AnimatePresence>
          {previewQr && (
            <QrPreviewModal
              title={previewQr.title}
              url={previewQr.url}
              badgeClass={previewQr.badgeClass}
              onClose={() => setPreviewQr(null)}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}