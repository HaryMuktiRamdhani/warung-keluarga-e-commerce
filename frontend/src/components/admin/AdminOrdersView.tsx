'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowUpDown,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  ImageIcon,
  ImageOff,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  StickyNote,
  Store,
  Truck,
  User,
  Wallet,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/providers/ToastProvider';
import { createClient } from '@/lib/supabase/client';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatDate, formatRupiah, orderCode } from '@/lib/format';
import { ORDER_STATUS, paymentLabel } from '@/lib/constants';
import type { Order, OrderStatus } from '@/lib/types';

type DeliveryFilter = 'all' | 'delivery' | 'pickup';
type ProofFilter = 'all' | 'has_proof' | 'missing_proof';
type SortKey = 'newest' | 'oldest' | 'highest' | 'action';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const SCROLL_CLS =
  'overscroll-contain [scrollbar-width:thin] ' +
  '[scrollbar-color:rgba(20,26,33,0.18)_transparent] ' +
  'dark:[scrollbar-color:rgba(255,255,255,0.2)_transparent]';

const SELECT_CLS =
  'h-8.5 cursor-pointer rounded-full border border-black/[0.07] bg-[#F7F8FA] ' +
  'px-3 text-xs font-semibold text-[#141A21] outline-none transition ' +
  'focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white';

const OPT_CLS = 'bg-white text-[#141A21] dark:bg-[#141B22] dark:text-white';

const ACTION_BTN_CLS =
  'inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border ' +
  'border-black/[0.08] bg-white px-2.5 text-[11px] font-semibold text-slate-700 ' +
  'transition hover:border-black/[0.2] hover:text-[#141A21] ' +
  'dark:border-white/[0.1] dark:bg-[#171F28] dark:text-slate-200 ' +
  'dark:hover:border-white/[0.22] dark:hover:text-white sm:px-3 sm:text-xs';

const ICON_ACCENT = 'size-3.5 shrink-0 text-[#B8890D] dark:text-[#F5C242]';

const FILTERS: ReadonlyArray<{ value: 'all' | OrderStatus; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'pending', label: ORDER_STATUS.pending.label },
  { value: 'processing', label: ORDER_STATUS.processing.label },
  { value: 'shipped', label: ORDER_STATUS.shipped.label },
  { value: 'completed', label: ORDER_STATUS.completed.label },
  { value: 'cancelled', label: ORDER_STATUS.cancelled.label },
];

const PROVIDER_LABELS: Record<string, string> = {
  seabank: 'SeaBank',
  jago: 'Bank Jago',
  dana: 'DANA (QRIS)',
  gopay: 'GoPay (QRIS)',
};

const STEP_INDEX: Record<OrderStatus, number> = {
  pending: 0,
  processing: 1,
  shipped: 2,
  completed: 3,
  cancelled: -1,
};

function safeNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function getStatusLabel(status: OrderStatus): string {
  return ORDER_STATUS[status]?.label ?? String(status);
}

function getOrderTotal(order: Order): number {
  const record = order as unknown as Record<string, unknown>;
  return safeNumber(record.total_price ?? order.total_amount ?? 0);
}

function getOrderDiscount(
  order: Order,
  itemsSubtotal: number,
  shippingFee: number,
  displayTotal: number,
): number {
  const record = order as unknown as Record<string, unknown>;
  const explicit = safeNumber(record.discount_amount);
  if (explicit > 0) return explicit;
  if (itemsSubtotal > 0 && displayTotal > 0) {
    const diff = itemsSubtotal + shippingFee - displayTotal;
    if (diff >= 1) return diff;
  }
  return 0;
}

function getOrderCoords(order: Order): { lat: number; lng: number } | null {
  const record = order as unknown as Record<string, unknown>;
  if (record.customer_lat == null || record.customer_lng == null) return null;
  const lat = Number(record.customer_lat);
  const lng = Number(record.customer_lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function isNonCashOrder(order: Order): boolean {
  return order.payment_method === 'bank_transfer' || order.payment_method === 'qris';
}

function isMissingProof(order: Order): boolean {
  return isNonCashOrder(order) && !order.payment_proof_url && order.status !== 'cancelled';
}

function shortPaymentLabel(method: Order['payment_method']): string {
  if (method === 'bank_transfer') return 'Transfer';
  if (method === 'qris') return 'QRIS';
  return paymentLabel(method);
}

function normalizeWaPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function buildWaUrl(order: Order): string | null {
  const phone = order.profiles?.phone;
  if (!phone) return null;
  const normalized = normalizeWaPhone(phone);
  if (normalized.length < 8) return null;
  const code = orderCode(order.id);
  const name = order.profiles?.full_name?.trim() || 'Kak';
  const totalText = formatRupiah(getOrderTotal(order));
  const msg = `Halo ${name}, dari Reefite terkait pesanan ${code} (${getStatusLabel(order.status)}) senilai ${totalText}.`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(msg)}`;
}

function buildOrderSummaryText(order: Order): string {
  const items = Array.isArray(order.order_items) ? order.order_items : [];
  const itemsSubtotal = items.reduce(
    (sum, it) => sum + safeNumber(it.quantity) * safeNumber(it.price_at_purchase),
    0,
  );
  const shippingFee = safeNumber(order.shipping_fee);
  const total = getOrderTotal(order);
  const discount = getOrderDiscount(order, itemsSubtotal, shippingFee, total);
  const isPickup = order.delivery_method === 'pickup';
  const provider = order.payment_provider
    ? (PROVIDER_LABELS[order.payment_provider] ?? order.payment_provider)
    : null;

  const lines: Array<string | null> = [
    `Pesanan ${orderCode(order.id)} (${getStatusLabel(order.status)})`,
    `Tanggal: ${formatDate(order.created_at)}`,
    `Pelanggan: ${order.profiles?.full_name || '-'}${order.profiles?.phone ? ` (${order.profiles.phone})` : ''}`,
    `Pengiriman: ${isPickup ? 'Ambil di Warung' : `Diantar (${safeNumber(order.distance_km)} km)`}`,
    `Alamat: ${order.shipping_address || '-'}`,
    order.delivery_slot ? `Jadwal: ${order.delivery_slot}` : null,
    `Pembayaran: ${[paymentLabel(order.payment_method), provider].filter(Boolean).join(' - ')}`,
    '',
    'Rincian Item:',
    ...items.map((it) => {
      const qty = safeNumber(it.quantity);
      return `- ${it.product_name || 'Produk'} x${qty} = ${formatRupiah(qty * safeNumber(it.price_at_purchase))}`;
    }),
    shippingFee > 0 ? `Ongkir: ${formatRupiah(shippingFee)}` : null,
    discount > 0 ? `Diskon: -${formatRupiah(discount)}` : null,
    `Total: ${formatRupiah(total)}`,
    order.notes ? `Catatan: ${order.notes}` : null,
  ];
  return lines.filter((line): line is string => line !== null).join('\n');
}

function getNextAction(order: Order): { status: OrderStatus; label: string } | null {
  const isPickup = order.delivery_method === 'pickup';
  if (order.status === 'pending') return { status: 'processing', label: 'Terima & Proses' };
  if (order.status === 'processing') {
    return { status: 'shipped', label: isPickup ? 'Siap Diambil' : 'Kirim Pesanan' };
  }
  if (order.status === 'shipped') return { status: 'completed', label: 'Selesaikan' };
  return null;
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function exportOrdersCsv(orders: Order[]): void {
  const headers = [
    'Kode Order', 'Tanggal', 'Status', 'Pelanggan', 'No. HP',
    'Metode Kirim', 'Jarak (km)', 'Alamat', 'Metode Bayar',
    'Provider', 'Bukti Bayar', 'Ongkir', 'Total', 'Item', 'Catatan',
  ];
  const rows = orders.map((o) => {
    const items = Array.isArray(o.order_items) ? o.order_items : [];
    const itemText = items
      .map((it) => `${it.product_name || 'Produk'} x${safeNumber(it.quantity)}`)
      .join('; ');
    const provider = o.payment_provider
      ? (PROVIDER_LABELS[o.payment_provider] ?? o.payment_provider)
      : '';
    const proofText = o.payment_proof_url
      ? 'Ada'
      : isNonCashOrder(o) ? 'Belum Ada' : 'Tidak Perlu';

    return [
      orderCode(o.id), formatDate(o.created_at), getStatusLabel(o.status),
      o.profiles?.full_name ?? '', o.profiles?.phone ?? '',
      o.delivery_method === 'pickup' ? 'Ambil di Warung' : 'Diantar Kurir',
      o.delivery_method === 'pickup' ? 0 : safeNumber(o.distance_km),
      o.shipping_address ?? '', paymentLabel(o.payment_method),
      provider, proofText, safeNumber(o.shipping_fee),
      getOrderTotal(o), itemText, o.notes ?? '',
    ].map(escapeCsvCell).join(',');
  });

  const csv = `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `pesanan-reefite-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function writeClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback ke execCommand
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function CopyButton({
  copied,
  onClick,
  label,
}: {
  copied: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-400 transition hover:bg-black/[0.05] hover:text-[#141A21] dark:text-slate-500 dark:hover:bg-white/[0.08] dark:hover:text-white"
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <motion.span
            key="check"
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.7, opacity: 0 }}
            transition={{ duration: 0.14 }}
          >
            <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={2.5} />
          </motion.span>
        ) : (
          <motion.span
            key="copy"
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.7, opacity: 0 }}
            transition={{ duration: 0.14 }}
          >
            <Copy className="size-3" strokeWidth={2} />
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

function OrderStepper({ order }: { order: Order }) {
  const isPickup = order.delivery_method === 'pickup';
  const currentIdx = STEP_INDEX[order.status] ?? -1;

  if (order.status === 'cancelled') {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-[11px] font-medium text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300">
        <XCircle className="size-3.5 shrink-0" strokeWidth={2} />
        <span>Pesanan dibatalkan — stok produk otomatis dikembalikan.</span>
      </div>
    );
  }

  const steps = [
    { num: '01', label: 'Menunggu' },
    { num: '02', label: 'Diproses' },
    { num: '03', label: isPickup ? 'Siap Diambil' : 'Diantar' },
    { num: '04', label: 'Selesai' },
  ];

  return (
    <div className="grid grid-cols-4 gap-1.5" aria-label="Tahapan pesanan">
      {steps.map((step, idx) => {
        const done = idx < currentIdx;
        const active = idx === currentIdx;
        return (
          <div key={step.num} className="min-w-0">
            <div
              className={`h-1 w-full rounded-full transition-colors ${
                done || active ? 'bg-[#F5C242]' : 'bg-black/[0.08] dark:bg-white/[0.1]'
              }`}
            />
            <div className="mt-1 flex items-center gap-1 text-[10px] leading-none">
              <span
                className={`font-mono font-bold tabular-nums ${
                  active
                    ? 'text-[#B8890D] dark:text-[#F5C242]'
                    : done
                      ? 'text-[#141A21] dark:text-slate-200'
                      : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {step.num}
              </span>
              <span
                className={`truncate font-semibold ${
                  active
                    ? 'text-[#141A21] dark:text-white'
                    : done
                      ? 'text-slate-600 dark:text-slate-300'
                      : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {step.label}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ProofCard({
  url,
  onOpenLightbox,
}: {
  url: string | null | undefined;
  onOpenLightbox: (url: string) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!url) {
    return (
      <div className="flex items-center gap-2.5 rounded-2xl border border-dashed border-[#F5C242]/45 bg-[#F5C242]/[0.07] px-3 py-2 dark:border-[#F5C242]/30 dark:bg-[#F5C242]/[0.06]">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#F5C242]/20 text-[#B8890D] dark:text-[#F5C242]">
          <ImageIcon className="size-4" strokeWidth={1.9} />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#141A21] dark:text-white">
            Belum ada bukti pembayaran
          </p>
          <p className="truncate text-[11px] text-slate-600 dark:text-slate-400">
            Pelanggan belum mengunggah foto bukti transfer atau QRIS.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-2.5 dark:border-white/[0.08] dark:bg-[#171F28]">
      {imgFailed ? (
        <div className="flex size-16 shrink-0 flex-col items-center justify-center rounded-xl border border-black/[0.06] bg-white text-slate-400 dark:border-white/[0.08] dark:bg-[#1E2732]">
          <ImageOff className="size-4" strokeWidth={1.8} />
          <span className="mt-0.5 text-[9px] font-medium">Gagal</span>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => onOpenLightbox(url)}
          aria-label="Perbesar bukti transfer"
          className="group relative flex size-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-black/[0.06] bg-white p-0.5 dark:border-white/[0.08] dark:bg-[#1E2732]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt="Bukti transfer pelanggan"
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="size-full object-contain transition-transform duration-200 group-hover:scale-105"
          />
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition group-hover:bg-black/40 group-hover:opacity-100">
            <ZoomIn className="size-4" strokeWidth={2.2} />
          </span>
        </button>
      )}

      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#141A21] dark:text-white">
            <Receipt className="size-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={2} />
            <span>Bukti Transfer / QRIS</span>
          </p>
          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            Cek nominal & pengirim sebelum memproses.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {!imgFailed && (
            <button
              type="button"
              onClick={() => onOpenLightbox(url)}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-[#141A21] px-2.5 text-[11px] font-semibold text-white transition hover:opacity-90 active:scale-[0.97] dark:bg-[#F5C242] dark:text-[#141A21]"
            >
              <ZoomIn className="size-3" strokeWidth={2.2} />
              <span>Perbesar</span>
            </button>
          )}
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 text-[11px] font-semibold text-[#141A21] transition hover:border-black/[0.2] dark:border-white/[0.1] dark:bg-[#1E2732] dark:text-white"
          >
            <span>Asli</span>
            <ExternalLink className="size-3" strokeWidth={2} />
          </a>
        </div>
      </div>
    </div>
  );
}

function OrderDetailContent({
  order,
  busy,
  copiedKey,
  onCopy,
  onChangeStatus,
  onRequestCancel,
  onOpenLightbox,
  onCloseMobile,
}: {
  order: Order;
  busy: boolean;
  copiedKey: string | null;
  onCopy: (key: string, text: string, label: string) => void;
  onChangeStatus: (order: Order, status: OrderStatus) => void;
  onRequestCancel: (order: Order) => void;
  onOpenLightbox: (url: string) => void;
  onCloseMobile?: () => void;
}) {
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const itemsSectionRef = useRef<HTMLDivElement>(null);

  const code = orderCode(order.id);
  const displayTotal = getOrderTotal(order);
  const coords = getOrderCoords(order);
  const isPickup = order.delivery_method === 'pickup';
  const showProof = isNonCashOrder(order) || Boolean(order.payment_proof_url);
  const closed = order.status === 'cancelled';
  const nextAction = getNextAction(order);
  const waUrl = buildWaUrl(order);
  const items = Array.isArray(order.order_items) ? order.order_items : [];
  const itemCount = items.reduce((sum, it) => sum + safeNumber(it.quantity), 0);
  const itemsSubtotal = items.reduce(
    (sum, it) => sum + safeNumber(it.quantity) * safeNumber(it.price_at_purchase),
    0,
  );
  const shippingFee = safeNumber(order.shipping_fee);
  const discount = getOrderDiscount(order, itemsSubtotal, shippingFee, displayTotal);
  const providerLabel = order.payment_provider
    ? (PROVIDER_LABELS[order.payment_provider] ?? order.payment_provider)
    : null;

  const scrollToItems = () => {
    const body = bodyScrollRef.current;
    const target = itemsSectionRef.current;
    if (!body || !target) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = Math.max(
      0,
      body.scrollTop + target.getBoundingClientRect().top - body.getBoundingClientRect().top - 8,
    );
    body.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0 space-y-2.5 border-b border-black/[0.06] px-4 py-3 dark:border-white/[0.08]">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className="font-mono text-[13px] font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                {code}
              </span>
              <CopyButton
                copied={copiedKey === `code-${order.id}`}
                onClick={() => onCopy(`code-${order.id}`, code, 'Kode order')}
                label="Salin kode order"
              />
              <StatusBadge status={order.status} />
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
              <h2 className="truncate font-display text-[15px] font-bold tracking-tight text-[#141A21] dark:text-white sm:text-base">
                {order.profiles?.full_name || 'Customer'}
              </h2>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3" strokeWidth={1.9} />
                {formatDate(order.created_at)}
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={scrollToItems}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#F7F8FA] px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#141A21] transition hover:bg-[#F5C242]/25 dark:bg-[#171F28] dark:text-slate-200 dark:hover:bg-[#F5C242]/20"
              >
                <Package className="size-2.5" strokeWidth={2} />
                <span>{itemCount} item</span>
              </button>
            </div>
          </div>

          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Tutup detail pesanan"
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-black/[0.06] bg-[#F7F8FA] text-slate-600 transition hover:bg-black/[0.06] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:bg-white/[0.1]"
            >
              <X className="size-4" strokeWidth={2} />
            </button>
          )}
        </div>

        <OrderStepper order={order} />

        <div className="flex flex-wrap items-center gap-1.5">
          {nextAction && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={busy}
              onClick={() => onChangeStatus(order, nextAction.status)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-3 text-[11px] font-bold text-[#141A21] transition hover:bg-[#E8B32E] disabled:opacity-60 sm:px-3.5 sm:text-xs"
            >
              {busy ? (
                <RefreshCw className="size-3.5 animate-spin" strokeWidth={2.2} />
              ) : (
                <CheckCircle2 className="size-3.5" strokeWidth={2.3} />
              )}
              <span>{nextAction.label}</span>
            </motion.button>
          )}

          <select
            aria-label="Ubah status pesanan"
            value={order.status}
            disabled={busy || closed}
            onChange={(e) => onChangeStatus(order, e.target.value as OrderStatus)}
            className="h-8 cursor-pointer rounded-full border border-black/[0.08] bg-[#F7F8FA] px-2.5 text-[11px] font-semibold text-[#141A21] outline-none transition focus:border-[#F5C242] disabled:opacity-60 dark:border-white/[0.1] dark:bg-[#171F28] dark:text-white sm:px-3 sm:text-xs"
          >
            {(Object.keys(ORDER_STATUS) as OrderStatus[]).map((s) => (
              <option key={s} value={s} className={OPT_CLS}>
                {ORDER_STATUS[s].label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onCopy(`sum-${order.id}`, buildOrderSummaryText(order), 'Ringkasan pesanan')}
            className={`${ACTION_BTN_CLS} active:scale-[0.97]`}
          >
            {copiedKey === `sum-${order.id}` ? (
              <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={2.4} />
            ) : (
              <FileText className="size-3.5" strokeWidth={1.9} />
            )}
            <span>{copiedKey === `sum-${order.id}` ? 'Disalin' : 'Ringkasan'}</span>
          </button>

          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className={`${ACTION_BTN_CLS} hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:border-emerald-500/40 dark:hover:text-emerald-400`}
            >
              <MessageCircle className="size-3.5" strokeWidth={2} />
              <span>WA</span>
            </a>
          )}

          {!closed && order.status !== 'completed' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onRequestCancel(order)}
              className="ml-auto inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-400 sm:text-xs"
            >
              <XCircle className="size-3.5" strokeWidth={2} />
              <span>Batalkan</span>
            </button>
          )}
        </div>
      </div>

      <div ref={bodyScrollRef} className={`relative min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3 ${SCROLL_CLS}`}>
        {showProof && (
          <ProofCard
            key={order.payment_proof_url ?? 'no-proof'}
            url={order.payment_proof_url}
            onOpenLightbox={onOpenLightbox}
          />
        )}

        <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 text-xs dark:border-white/[0.08] dark:bg-[#171F28]">
          <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
            <div className="flex min-w-0 items-center gap-2">
              <User className={ICON_ACCENT} strokeWidth={2} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-[#141A21] dark:text-white">
                  {order.profiles?.full_name || '-'}
                </p>
                {order.profiles?.email && (
                  <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                    {order.profiles.email}
                  </p>
                )}
              </div>
            </div>

            <div className="flex min-w-0 items-center gap-2">
              <Phone className={ICON_ACCENT} strokeWidth={2} />
              {order.profiles?.phone ? (
                <div className="flex min-w-0 flex-1 items-center gap-1">
                  <span className="truncate font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                    {order.profiles.phone}
                  </span>
                  <CopyButton
                    copied={copiedKey === `phone-${order.id}`}
                    onClick={() => onCopy(`phone-${order.id}`, order.profiles?.phone ?? '', 'Nomor HP')}
                    label="Salin nomor HP"
                  />
                </div>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">-</span>
              )}
            </div>

            <div className="flex min-w-0 items-center gap-2">
              <Wallet className={ICON_ACCENT} strokeWidth={2} />
              <p className="truncate font-medium text-[#141A21] dark:text-slate-200">
                {paymentLabel(order.payment_method)}
                {providerLabel ? ` · ${providerLabel}` : ''}
              </p>
            </div>

            <div className="flex min-w-0 items-center gap-2">
              {isPickup ? (
                <Store className={ICON_ACCENT} strokeWidth={2} />
              ) : (
                <Truck className={ICON_ACCENT} strokeWidth={2} />
              )}
              <p className="truncate font-medium text-[#141A21] dark:text-slate-200">
                {isPickup ? 'Ambil di Warung' : `Diantar (${safeNumber(order.distance_km)} km)`}
                {order.delivery_slot ? ` · ${order.delivery_slot}` : ''}
              </p>
            </div>
          </div>

          <div className="mt-2.5 flex items-start gap-2 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.08]">
            <MapPin className={`mt-0.5 ${ICON_ACCENT}`} strokeWidth={2} />
            <div className="flex min-w-0 flex-1 items-start justify-between gap-2">
              <p className="break-words font-medium leading-snug text-[#141A21] dark:text-slate-200">
                {order.shipping_address || '-'}
              </p>
              <div className="flex shrink-0 items-center gap-1">
                {order.shipping_address && (
                  <CopyButton
                    copied={copiedKey === `addr-${order.id}`}
                    onClick={() => onCopy(`addr-${order.id}`, order.shipping_address, 'Alamat')}
                    label="Salin alamat"
                  />
                )}
                {coords && (
                  <a
                    href={`https://www.google.com/maps?q=${coords.lat},${coords.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#F5C242]/20 px-2 py-0.5 text-[10px] font-semibold text-[#B8890D] transition hover:bg-[#F5C242]/30 dark:text-[#F5C242]"
                  >
                    <span>Maps</span>
                    <ExternalLink className="size-2.5" strokeWidth={2.2} />
                  </a>
                )}
              </div>
            </div>
          </div>

          {order.notes && (
            <div className="mt-2 flex items-start gap-2 rounded-xl border border-[#F5C242]/35 bg-[#F5C242]/[0.09] px-2.5 py-1.5 text-[11px] dark:border-[#F5C242]/25 dark:bg-[#F5C242]/[0.07]">
              <StickyNote className={`mt-0.5 ${ICON_ACCENT}`} strokeWidth={2} />
              <p className="min-w-0 flex-1 break-words leading-snug text-[#141A21] dark:text-slate-200">
                <span className="font-semibold text-[#B8890D] dark:text-[#F5C242]">Catatan: </span>
                {order.notes}
              </p>
            </div>
          )}
        </div>

        <div
          ref={itemsSectionRef}
          className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#171F28]"
        >
          <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#F7F8FA] px-3 py-1.5 dark:border-white/[0.08] dark:bg-[#1E2732]">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              <Package className="size-3" strokeWidth={2} />
              <span>Rincian Barang</span>
            </span>
            <span className="font-mono text-[10px] font-bold tabular-nums text-slate-600 dark:text-slate-300">
              {items.length} jenis · {itemCount} unit
            </span>
          </div>

          <ul className="divide-y divide-black/[0.05] px-3 text-xs dark:divide-white/[0.06]">
            {items.length === 0 ? (
              <li className="py-4 text-center text-slate-500 dark:text-slate-400">
                Tidak ada rincian barang.
              </li>
            ) : (
              items.map((it, idx) => {
                const qty = safeNumber(it.quantity);
                const price = safeNumber(it.price_at_purchase);
                return (
                  <li
                    key={it.id || `${order.id}-item-${idx}`}
                    className="flex items-center justify-between gap-2.5 py-2"
                  >
                    <div className="flex min-w-0 flex-1 items-baseline gap-2">
                      <span className="shrink-0 font-mono text-[10px] font-semibold tabular-nums text-slate-400 dark:text-slate-500">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="break-words font-semibold leading-snug text-[#141A21] dark:text-white">
                          {it.product_name || 'Produk'}
                        </span>
                        <span className="ml-1.5 whitespace-nowrap font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                          {qty} × {formatRupiah(price)}
                        </span>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-[#141A21] dark:text-slate-200">
                      {formatRupiah(qty * price)}
                    </span>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      </div>

      <div className="shrink-0 border-t border-black/[0.06] bg-[#F7F8FA] px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#171F28]">
        {(shippingFee > 0 || discount > 0) && (
          <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span>Subtotal</span>
              <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
                {formatRupiah(itemsSubtotal)}
              </span>
            </span>
            {shippingFee > 0 && (
              <span className="inline-flex items-center gap-1">
                <span>Ongkir ({safeNumber(order.distance_km)} km)</span>
                <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
                  {formatRupiah(shippingFee)}
                </span>
              </span>
            )}
            {discount > 0 && (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <span>Diskon</span>
                <span className="font-mono font-semibold tabular-nums">-{formatRupiah(discount)}</span>
              </span>
            )}
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-bold text-[#141A21] dark:text-white">Total Pembayaran</span>
          <span className="font-mono text-base font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
            {formatRupiah(displayTotal)}
          </span>
        </div>
      </div>
    </div>
  );
}

function OrdersSkeleton() {
  return (
    <div
      className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)]"
      aria-busy="true"
      aria-label="Memuat pesanan"
    >
      <div className="space-y-2 rounded-3xl border border-black/[0.06] bg-white p-3 dark:border-white/[0.08] dark:bg-[#141B22] lg:col-span-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-[64px] animate-pulse rounded-2xl bg-[#ECEFF3] dark:bg-[#1E2732]" />
        ))}
      </div>
      <div className="hidden animate-pulse rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22] lg:col-span-7 lg:block" />
    </div>
  );
}

export function AdminOrdersView() {
  const toast = useToast();
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  const mountedRef = useRef(true);
  const firstLoadRef = useRef(true);
  const requestIdRef = useRef(0);
  const knownIdsRef = useRef<Set<string>>(new Set());
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const orderRowRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [orders, setOrders] = useState<Order[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'all' | OrderStatus>('all');
  const [deliveryFilter, setDeliveryFilter] = useState<DeliveryFilter>('all');
  const [proofFilter, setProofFilter] = useState<ProofFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('newest');
  const [search, setSearch] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);
  const [lightboxError, setLightboxError] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const load = useCallback(async (isManual = false) => {
    const reqId = ++requestIdRef.current;
    if (isManual) setRefreshing(true);
    try {
      const data = await apiFetch<Order[]>('/api/admin/orders');
      const list = Array.isArray(data) ? data : [];
      if (!mountedRef.current || reqId !== requestIdRef.current) return;

      if (!firstLoadRef.current) {
        const fresh = list.filter((o) => !knownIdsRef.current.has(o.id));
        if (fresh.length > 0) toastRef.current.info(`${fresh.length} pesanan baru masuk.`);
      }
      firstLoadRef.current = false;
      knownIdsRef.current = new Set(list.map((o) => o.id));
      setOrders(list);
    } catch (e) {
      if (!mountedRef.current || reqId !== requestIdRef.current) return;
      toastRef.current.error(errorMessage(e));
      setOrders((prev) => prev ?? []);
    } finally {
      if (mountedRef.current && reqId === requestIdRef.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase
      .channel('admin-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          void load(false);
        }, 400);
      })
      .subscribe((status) => {
        if (mountedRef.current) setLive(status === 'SUBSCRIBED');
      });

    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [load]);

  const handleCopy = useCallback(async (key: string, text: string, label: string) => {
    const ok = await writeClipboard(text);
    if (!ok) {
      toastRef.current.error(`Gagal menyalin ${label.toLowerCase()}.`);
      return;
    }
    if (!mountedRef.current) return;
    setCopiedKey(key);
    toastRef.current.success(`${label} disalin.`);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      if (mountedRef.current) setCopiedKey(null);
    }, 1800);
  }, []);

  const changeStatus = useCallback(async (order: Order, status: OrderStatus) => {
    if (status === order.status) return;
    if (status === 'cancelled') {
      setCancelTarget(order);
      return;
    }
    setBusyId(order.id);
    try {
      const updated = await apiFetch<Order>(`/api/admin/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!mountedRef.current) return;
      setOrders((prev) => prev?.map((o) => (o.id === updated.id ? updated : o)) ?? prev);
      toastRef.current.success(`Status diubah ke ${getStatusLabel(status)}.`);
    } catch (e) {
      if (mountedRef.current) toastRef.current.error(errorMessage(e));
    } finally {
      if (mountedRef.current) setBusyId(null);
    }
  }, []);

  const confirmCancel = useCallback(async () => {
    if (!cancelTarget) return;
    const target = cancelTarget;
    setBusyId(target.id);
    try {
      const updated = await apiFetch<Order>(`/api/admin/orders/${target.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled' }),
      });
      if (!mountedRef.current) return;
      setOrders((prev) => prev?.map((o) => (o.id === updated.id ? updated : o)) ?? prev);
      setCancelTarget(null);
      toastRef.current.success('Pesanan dibatalkan & stok dikembalikan.');
    } catch (e) {
      if (mountedRef.current) toastRef.current.error(errorMessage(e));
    } finally {
      if (mountedRef.current) setBusyId(null);
    }
  }, [cancelTarget]);

  const statusCounts = useMemo(() => {
    const map: Record<'all' | OrderStatus, number> = {
      all: 0, pending: 0, processing: 0, shipped: 0, completed: 0, cancelled: 0,
    };
    (orders ?? []).forEach((o) => {
      map.all += 1;
      if (o.status in map) map[o.status] += 1;
    });
    return map;
  }, [orders]);

  const missingProofCount = useMemo(
    () => (orders ?? []).filter(isMissingProof).length,
    [orders],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = (orders ?? []).filter((o) => {
      if (filter !== 'all' && o.status !== filter) return false;
      if (deliveryFilter === 'pickup' && o.delivery_method !== 'pickup') return false;
      if (deliveryFilter === 'delivery' && o.delivery_method === 'pickup') return false;
      if (proofFilter === 'has_proof' && !o.payment_proof_url) return false;
      if (proofFilter === 'missing_proof' && !isMissingProof(o)) return false;
      if (!q) return true;
      const items = Array.isArray(o.order_items) ? o.order_items : [];
      return (
        orderCode(o.id).toLowerCase().includes(q) ||
        (o.profiles?.full_name ?? '').toLowerCase().includes(q) ||
        (o.profiles?.phone ?? '').toLowerCase().includes(q) ||
        (o.shipping_address ?? '').toLowerCase().includes(q) ||
        items.some((it) => (it.product_name ?? '').toLowerCase().includes(q))
      );
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      const ta = new Date(a.created_at ?? '').getTime() || 0;
      const tb = new Date(b.created_at ?? '').getTime() || 0;
      if (sortKey === 'oldest') return ta - tb;
      if (sortKey === 'highest') return getOrderTotal(b) - getOrderTotal(a) || tb - ta;
      if (sortKey === 'action') {
        const rank = (o: Order) => {
          if (o.status === 'pending') return 0;
          if (isMissingProof(o)) return 1;
          if (o.status === 'processing') return 2;
          if (o.status === 'shipped') return 3;
          return o.status === 'completed' ? 4 : 5;
        };
        return rank(a) - rank(b) || tb - ta;
      }
      return tb - ta;
    });
    return sorted;
  }, [orders, filter, deliveryFilter, proofFilter, search, sortKey]);

  const visibleRevenue = useMemo(
    () => visible.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + getOrderTotal(o), 0),
    [visible],
  );

  const activeOrder = useMemo(() => {
    if (visible.length === 0) return null;
    if (selectedId) {
      const match = visible.find((o) => o.id === selectedId);
      if (match) return match;
    }
    return visible[0] ?? null;
  }, [visible, selectedId]);

  const drawerOrder = useMemo(() => {
    if (!selectedId) return activeOrder;
    return (orders ?? []).find((o) => o.id === selectedId) ?? activeOrder;
  }, [orders, selectedId, activeOrder]);

  const hasActiveFilters =
    filter !== 'all' ||
    deliveryFilter !== 'all' ||
    proofFilter !== 'all' ||
    search.trim().length > 0 ||
    sortKey !== 'newest';

  const resetFilters = () => {
    setFilter('all');
    setDeliveryFilter('all');
    setProofFilter('all');
    setSortKey('newest');
    setSearch('');
  };

  const openOrder = (order: Order) => {
    setSelectedId(order.id);
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
      setMobileDrawerOpen(true);
    }
  };

  const openLightbox = (url: string) => {
    setLightboxZoomed(false);
    setLightboxError(false);
    setLightboxUrl(url);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleChange = (e: MediaQueryListEvent) => {
      if (e.matches) setMobileDrawerOpen(false);
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    if (!lightboxUrl && !cancelTarget && !mobileDrawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [lightboxUrl, cancelTarget, mobileDrawerOpen]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxUrl) {
          setLightboxUrl(null);
          return;
        }
        if (cancelTarget && busyId !== cancelTarget.id) {
          setCancelTarget(null);
          return;
        }
        if (mobileDrawerOpen) setMobileDrawerOpen(false);
        return;
      }
      if (lightboxUrl || cancelTarget || mobileDrawerOpen || visible.length === 0) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const cur = activeOrder ? visible.findIndex((o) => o.id === activeOrder.id) : -1;
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = cur === -1 ? 0 : Math.min(visible.length - 1, Math.max(0, cur + delta));
        const nextOrder = visible[nextIdx];
        if (nextOrder) {
          setSelectedId(nextOrder.id);
          orderRowRefs.current[nextOrder.id]?.scrollIntoView({ block: 'nearest' });
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxUrl, cancelTarget, mobileDrawerOpen, busyId, visible, activeOrder]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col gap-3 pb-24 lg:h-[calc(100dvh-4rem)] lg:min-h-[540px] lg:overflow-hidden lg:pb-0">
        <PageHeader
          eyebrow="Transaksi"
          title="Pesanan"
          subtitle="Antrean masuk, verifikasi bukti transfer, dan update status real-time."
          bordered={false}
          className="mb-0! shrink-0"
          badge={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.07] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-[#141B22] dark:text-slate-300">
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${live ? 'animate-pulse bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}
              />
              {live ? 'Live' : 'Menghubungkan…'}
            </span>
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => void load(true)}
                disabled={refreshing}
                aria-label="Muat ulang daftar pesanan"
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3.5 text-xs font-semibold text-[#141A21] transition hover:border-black/[0.2] disabled:opacity-60 dark:border-white/[0.1] dark:bg-[#141B22] dark:text-white"
              >
                <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={2} />
                <span>{refreshing ? 'Memuat…' : 'Muat Ulang'}</span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                disabled={visible.length === 0}
                onClick={() => {
                  exportOrdersCsv(visible);
                  toastRef.current.success(`${visible.length} pesanan diekspor ke CSV.`);
                }}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E] disabled:opacity-50"
              >
                <Download className="size-3.5" strokeWidth={2.2} />
                <span>Ekspor CSV</span>
              </motion.button>
            </div>
          }
        />

        <section className="shrink-0 space-y-2.5 rounded-3xl border border-black/[0.07] bg-white p-3 dark:border-white/[0.08] dark:bg-[#141B22]">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
                strokeWidth={2}
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode order, nama, HP, alamat, atau produk…"
                className="h-8.5 w-full rounded-full border border-black/[0.07] bg-[#F7F8FA] pl-9 pr-8 text-xs font-medium text-[#141A21] placeholder:text-slate-400 outline-none transition focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-0.5 text-slate-400 hover:text-[#141A21] dark:hover:text-white"
                >
                  <X className="size-3.5" strokeWidth={2} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Filter metode pengiriman"
                value={deliveryFilter}
                onChange={(e) => setDeliveryFilter(e.target.value as DeliveryFilter)}
                className={SELECT_CLS}
              >
                <option value="all" className={OPT_CLS}>Semua Kirim</option>
                <option value="delivery" className={OPT_CLS}>Diantar Kurir</option>
                <option value="pickup" className={OPT_CLS}>Ambil di Warung</option>
              </select>

              <select
                aria-label="Filter bukti pembayaran"
                value={proofFilter}
                onChange={(e) => setProofFilter(e.target.value as ProofFilter)}
                className={SELECT_CLS}
              >
                <option value="all" className={OPT_CLS}>Semua Bukti</option>
                <option value="has_proof" className={OPT_CLS}>Ada Bukti</option>
                <option value="missing_proof" className={OPT_CLS}>Tanpa Bukti</option>
              </select>

              <div className="relative flex items-center">
                <ArrowUpDown className="pointer-events-none absolute left-2.5 size-3 text-slate-400" strokeWidth={2} />
                <select
                  aria-label="Urutkan pesanan"
                  value={sortKey}
                  onChange={(e) => setSortKey(e.target.value as SortKey)}
                  className={`${SELECT_CLS} pl-7`}
                >
                  <option value="newest" className={OPT_CLS}>Terbaru</option>
                  <option value="action" className={OPT_CLS}>Perlu Aksi</option>
                  <option value="oldest" className={OPT_CLS}>Terlama</option>
                  <option value="highest" className={OPT_CLS}>Total Tertinggi</option>
                </select>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-slate-500 transition hover:bg-black/[0.04] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                >
                  <RotateCcw className="size-3" strokeWidth={2} />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.08] xl:flex-row xl:items-center xl:justify-between">
            <div
              role="tablist"
              aria-label="Filter status pesanan"
              className="-mx-1 flex gap-1 overflow-x-auto px-1 scrollbar-none"
            >
              {FILTERS.map((f) => {
                const active = filter === f.value;
                return (
                  <button
                    key={f.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(f.value)}
                    className={`relative inline-flex h-7.5 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors ${
                      active
                        ? 'text-[#141A21]'
                        : 'text-slate-600 hover:bg-black/[0.04] hover:text-[#141A21] dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="admin-orders-status-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                        className="absolute inset-0 rounded-full bg-[#F5C242]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 whitespace-nowrap">{f.label}</span>
                    <span
                      className={`relative z-10 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums ${
                        active
                          ? 'bg-[#141A21]/12 text-[#141A21]'
                          : 'bg-black/[0.05] text-slate-500 dark:bg-white/[0.08] dark:text-slate-400'
                      }`}
                    >
                      {statusCounts[f.value]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px] xl:shrink-0">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.06] bg-[#F7F8FA] px-2.5 py-1 text-slate-600 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300">
                <span>Omzet valid</span>
                <span className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                  {formatRupiah(visibleRevenue)}
                </span>
              </span>

              {missingProofCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFilter('all');
                    setProofFilter((p) => (p === 'missing_proof' ? 'all' : 'missing_proof'));
                  }}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold transition ${
                    proofFilter === 'missing_proof'
                      ? 'border-[#F5C242] bg-[#F5C242] text-[#141A21]'
                      : 'border-[#F5C242]/35 bg-[#F5C242]/12 text-[#B8890D] hover:bg-[#F5C242]/20 dark:border-[#F5C242]/25 dark:text-[#F5C242]'
                  }`}
                >
                  <AlertCircle className="size-3" strokeWidth={2.2} />
                  <span className="font-mono tabular-nums">{missingProofCount}</span>
                  <span>tanpa bukti</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {orders === null ? (
          <OrdersSkeleton />
        ) : (
          <AnimatePresence mode="wait">
            {visible.length === 0 ? (
              <motion.div
                key="empty-orders"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-3xl border border-dashed border-black/[0.1] bg-white px-6 py-12 text-center dark:border-white/[0.12] dark:bg-[#141B22]"
              >
                <span className="flex size-11 items-center justify-center rounded-2xl border border-black/[0.06] bg-[#F7F8FA] text-slate-400 dark:border-white/[0.08] dark:bg-[#171F28]">
                  <Package className="size-5" strokeWidth={1.8} />
                </span>
                <h2 className="mt-3 font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white">
                  Tidak ada pesanan yang cocok
                </h2>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  Coba ubah kata kunci pencarian atau reset filter untuk melihat seluruh pesanan.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F5C242] px-4 py-2 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E] active:scale-[0.97]"
                  >
                    <RotateCcw className="size-3.5" strokeWidth={2.2} />
                    <span>Reset Filter</span>
                  </button>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="orders-grid"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden"
              >
                <section className="flex min-h-0 flex-col overflow-hidden rounded-3xl border border-black/[0.07] bg-white dark:border-white/[0.08] dark:bg-[#141B22] lg:col-span-5 lg:h-full">
                  <div className="flex shrink-0 items-center justify-between border-b border-black/[0.06] px-4 py-2 dark:border-white/[0.08]">
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                      <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
                      <span>Antrean</span>
                    </p>
                    <p className="font-mono text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                      {visible.length} ditampilkan
                    </p>
                  </div>

                  <ul className={`min-h-0 flex-1 divide-y divide-black/[0.05] dark:divide-white/[0.06] lg:overflow-y-auto ${SCROLL_CLS}`}>
                    {visible.map((o) => {
                      const isSelected = activeOrder?.id === o.id;
                      const isPickup = o.delivery_method === 'pickup';
                      const noProof = isMissingProof(o);

                      return (
                        <li key={o.id}>
                          <button
                            ref={(el) => {
                              if (el) {
                                orderRowRefs.current[o.id] = el;
                              } else {
                                delete orderRowRefs.current[o.id];
                              }
                            }}
                            type="button"
                            onClick={() => openOrder(o)}
                            aria-current={isSelected ? 'true' : undefined}
                            className={`relative flex w-full cursor-pointer flex-col gap-1 px-4 py-2.5 text-left transition-colors ${
                              isSelected
                                ? 'bg-[#F5C242]/[0.11] dark:bg-[#F5C242]/[0.09]'
                                : 'hover:bg-[#F7F8FA] dark:hover:bg-[#171F28]'
                            }`}
                          >
                            {isSelected && (
                              <span
                                aria-hidden="true"
                                className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-[#F5C242]"
                              />
                            )}

                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-1.5">
                                {o.status === 'pending' && (
                                  <BellRing className={ICON_ACCENT} strokeWidth={2.2} />
                                )}
                                <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                                  {orderCode(o.id)}
                                </span>
                                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                                <span className="truncate font-display text-[13px] font-bold tracking-tight text-[#141A21] dark:text-white">
                                  {o.profiles?.full_name || 'Customer'}
                                </span>
                              </div>
                              <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-[#141A21] dark:text-white">
                                {formatRupiah(getOrderTotal(o))}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 flex-wrap items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                                <span className="whitespace-nowrap">{formatDate(o.created_at)}</span>
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-black/[0.04] px-1.5 py-0.5 font-semibold text-slate-600 dark:bg-white/[0.07] dark:text-slate-300">
                                  {isPickup ? <Store className="size-2.5" strokeWidth={2} /> : <Truck className="size-2.5" strokeWidth={2} />}
                                  {isPickup ? 'Ambil' : `${safeNumber(o.distance_km)}km`}
                                </span>
                                <span className="rounded-full bg-black/[0.04] px-1.5 py-0.5 font-semibold text-slate-600 dark:bg-white/[0.07] dark:text-slate-300">
                                  {shortPaymentLabel(o.payment_method)}
                                </span>
                                {o.payment_proof_url && (
                                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/12 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-400">
                                    <Receipt className="size-2.5" strokeWidth={2.2} />
                                    Bukti
                                  </span>
                                )}
                                {noProof && (
                                  <span className="inline-flex items-center gap-0.5 rounded-full bg-[#F5C242]/20 px-1.5 py-0.5 font-semibold text-[#B8890D] dark:text-[#F5C242]">
                                    <AlertCircle className="size-2.5" strokeWidth={2.2} />
                                    Belum
                                  </span>
                                )}
                              </div>
                              <div className="shrink-0">
                                <StatusBadge status={o.status} />
                              </div>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>

                <section className="hidden min-h-0 flex-col overflow-hidden rounded-3xl border border-black/[0.07] bg-white dark:border-white/[0.08] dark:bg-[#141B22] lg:col-span-7 lg:flex lg:h-full">
                  <AnimatePresence mode="wait" initial={false}>
                    {activeOrder && (
                      <motion.div
                        key={activeOrder.id}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -3 }}
                        transition={{ duration: 0.14, ease: EASE_OUT }}
                        className="flex min-h-0 flex-1 flex-col overflow-hidden"
                      >
                        <OrderDetailContent
                          order={activeOrder}
                          busy={busyId === activeOrder.id}
                          copiedKey={copiedKey}
                          onCopy={(k, t, l) => void handleCopy(k, t, l)}
                          onChangeStatus={(o, s) => void changeStatus(o, s)}
                          onRequestCancel={(o) => setCancelTarget(o)}
                          onOpenLightbox={openLightbox}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>
              </motion.div>
            )}
          </AnimatePresence>
        )}

        <AnimatePresence>
          {mobileDrawerOpen && drawerOrder && (
            <>
              <motion.button
                key="detail-backdrop"
                type="button"
                aria-label="Tutup detail pesanan"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                onClick={() => setMobileDrawerOpen(false)}
                className="fixed inset-0 z-40 cursor-pointer bg-black/50 lg:hidden"
              />
              <motion.div
                key="detail-sheet"
                role="dialog"
                aria-modal="true"
                aria-label={`Detail pesanan ${orderCode(drawerOrder.id)}`}
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ duration: 0.24, ease: EASE_OUT }}
                className="fixed inset-x-0 bottom-0 z-50 flex h-[90dvh] flex-col overflow-hidden rounded-t-3xl border-t border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#141B22] lg:hidden"
              >
                <div className="flex shrink-0 justify-center pb-1 pt-2.5">
                  <span className="h-1 w-10 rounded-full bg-black/[0.14] dark:bg-white/[0.2]" aria-hidden="true" />
                </div>
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                  <OrderDetailContent
                    key={drawerOrder.id}
                    order={drawerOrder}
                    busy={busyId === drawerOrder.id}
                    copiedKey={copiedKey}
                    onCopy={(k, t, l) => void handleCopy(k, t, l)}
                    onChangeStatus={(o, s) => void changeStatus(o, s)}
                    onRequestCancel={(o) => setCancelTarget(o)}
                    onOpenLightbox={openLightbox}
                    onCloseMobile={() => setMobileDrawerOpen(false)}
                  />
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {cancelTarget && (
            <motion.div
              key="cancel-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              onClick={() => {
                if (busyId !== cancelTarget.id) setCancelTarget(null);
              }}
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4"
            >
              <motion.div
                key="cancel-dialog"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="cancel-order-title"
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-3xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.1] dark:bg-[#141B22]"
              >
                <span className="flex size-10 items-center justify-center rounded-2xl border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:border-rose-500/25 dark:text-rose-400">
                  <XCircle className="size-5" strokeWidth={2} />
                </span>
                <h3
                  id="cancel-order-title"
                  className="mt-3.5 font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white"
                >
                  Batalkan pesanan ini?
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Pesanan{' '}
                  <span className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                    {orderCode(cancelTarget.id)}
                  </span>{' '}
                  atas nama{' '}
                  <span className="font-semibold text-[#141A21] dark:text-slate-200">
                    {cancelTarget.profiles?.full_name || 'Customer'}
                  </span>{' '}
                  ({formatRupiah(getOrderTotal(cancelTarget))}) akan dibatalkan dan stok produk dikembalikan otomatis.
                </p>

                <div className="mt-5 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={busyId === cancelTarget.id}
                    onClick={() => setCancelTarget(null)}
                    className="h-9 cursor-pointer rounded-full border border-black/[0.08] bg-[#F7F8FA] px-4 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.06] disabled:opacity-50 dark:border-white/[0.1] dark:bg-[#171F28] dark:text-white"
                  >
                    Kembali
                  </button>
                  <button
                    type="button"
                    disabled={busyId === cancelTarget.id}
                    onClick={() => void confirmCancel()}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-rose-600 px-4 text-xs font-bold text-white transition hover:bg-rose-700 active:scale-[0.97] disabled:opacity-60"
                  >
                    {busyId === cancelTarget.id ? (
                      <RefreshCw className="size-3.5 animate-spin" strokeWidth={2.2} />
                    ) : (
                      <XCircle className="size-3.5" strokeWidth={2.2} />
                    )}
                    <span>{busyId === cancelTarget.id ? 'Membatalkan…' : 'Ya, Batalkan'}</span>
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {lightboxUrl && (
            <motion.div
              key="lightbox-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              onClick={() => setLightboxUrl(null)}
              className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-3 sm:p-6"
            >
              <motion.div
                key="lightbox-panel"
                role="dialog"
                aria-modal="true"
                aria-label="Pratinjau bukti transfer"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/[0.1] bg-[#141B22]"
              >
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-2.5 text-xs text-white">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Receipt className="size-3.5 text-[#F5C242]" strokeWidth={2} />
                    Bukti Transfer / QRIS
                  </span>
                  <div className="flex items-center gap-1.5">
                    {!lightboxError && (
                      <button
                        type="button"
                        onClick={() => setLightboxZoomed((prev) => !prev)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-white/[0.08] px-3 font-semibold text-white transition hover:bg-white/[0.16]"
                      >
                        {lightboxZoomed ? (
                          <>
                            <ZoomOut className="size-3.5" strokeWidth={2} />
                            <span>Pas</span>
                          </>
                        ) : (
                          <>
                            <ZoomIn className="size-3.5" strokeWidth={2} />
                            <span>Zoom</span>
                          </>
                        )}
                      </button>
                    )}
                    <a
                      href={lightboxUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-white/[0.08] px-3 font-semibold text-white transition hover:bg-white/[0.16]"
                    >
                      <span>Asli</span>
                      <ExternalLink className="size-3" strokeWidth={2} />
                    </a>
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(null)}
                      aria-label="Tutup pratinjau"
                      className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-white/[0.08] text-white transition hover:bg-white/[0.16]"
                    >
                      <X className="size-4" strokeWidth={2} />
                    </button>
                  </div>
                </div>

                <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#0F1419] p-3 overscroll-contain">
                  {lightboxError ? (
                    <div className="flex flex-col items-center gap-2 py-12 text-center text-slate-400">
                      <ImageOff className="size-8" strokeWidth={1.6} />
                      <p className="text-xs font-medium">Gambar bukti transfer gagal dimuat.</p>
                      <a
                        href={lightboxUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#F5C242] px-3.5 py-1.5 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E]"
                      >
                        <span>Buka Tautan Asli</span>
                        <ExternalLink className="size-3" strokeWidth={2.2} />
                      </a>
                    </div>
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={lightboxUrl}
                      alt="Bukti transfer ukuran penuh"
                      onError={() => setLightboxError(true)}
                      onClick={() => setLightboxZoomed((prev) => !prev)}
                      className={`rounded-xl object-contain transition-all duration-200 ${
                        lightboxZoomed
                          ? 'w-[900px] max-w-none cursor-zoom-out'
                          : 'max-h-[76dvh] w-auto cursor-zoom-in'
                      }`}
                    />
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}