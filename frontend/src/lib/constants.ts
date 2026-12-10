import site from '@/content/site.json';
import type { OrderStatus, PaymentMethod } from './types';

export const STORE = { name: site.namaWarung, whatsapp: site.whatsapp };

export const ORDER_STATUS: Record<OrderStatus, { label: string; className: string }> = {
  pending: { label: 'Menunggu Konfirmasi', className: 'bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 ring-amber-200' },
  processing: { label: 'Diproses', className: 'bg-sky-100 dark:bg-sky-500/15 text-sky-800 dark:text-sky-300 ring-sky-200' },
  shipped: { label: 'Dikirim', className: 'bg-indigo-100 dark:bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 ring-indigo-200' },
  completed: { label: 'Selesai', className: 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 ring-emerald-200' },
  cancelled: { label: 'Dibatalkan', className: 'bg-rose-100 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300 ring-rose-200' },
};

export const STATUS_FLOW: OrderStatus[] = ['pending', 'processing', 'shipped', 'completed'];

export const PAYMENT_METHODS: { value: PaymentMethod; label: string; desc: string }[] = [
  { value: 'bank_transfer', label: 'Transfer Bank', desc: 'Detail rekening dikirim lewat WhatsApp' },
  { value: 'qris', label: 'QRIS', desc: 'Kode QRIS dikirim lewat WhatsApp' },
  { value: 'cod', label: 'COD (Bayar di Tempat)', desc: 'Bayar tunai saat pesanan diterima' },
];

export const paymentLabel = (m: PaymentMethod) => PAYMENT_METHODS.find((p) => p.value === m)?.label ?? m;

export const LOW_STOCK_THRESHOLD = 5;
