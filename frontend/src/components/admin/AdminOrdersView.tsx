'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  ImageIcon,
  Loader2,
  MapPin,
  PackageCheck,
  Phone,
  Receipt,
  Search,
  StickyNote,
  Store,
  Truck,
  User,
  Wallet,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { PageHeader } from './PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/providers/ToastProvider';
import { createClient } from '@/lib/supabase/client';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatDate, formatRupiah, orderCode } from '@/lib/format';
import { ORDER_STATUS, paymentLabel } from '@/lib/constants';
import type { Order, OrderStatus } from '@/lib/types';

const FILTERS: { value: 'all' | OrderStatus; label: string }[] = [
  { value: 'all', label: 'Semua Pesanan' },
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

export function AdminOrdersView() {
  const toast = useToast();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [filter, setFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const firstLoad = useRef(true);
  const knownIds = useRef<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<Order[]>('/api/admin/orders');
      if (!firstLoad.current) {
        const fresh = data.filter((o) => !knownIds.current.has(o.id));
        if (fresh.length) toast.info(`🔔 ${fresh.length} pesanan baru masuk!`);
      }
      firstLoad.current = false;
      knownIds.current = new Set(data.map((o) => o.id));
      setOrders(data);
    } catch (e) {
      toast.error(errorMessage(e));
      setOrders((prev) => prev ?? []);
    }
  }, [toast]);

  useEffect(() => {
    setTimeout(load, 0);
  }, [load]);

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase
      .channel('admin-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        clearTimeout(timer);
        timer = setTimeout(load, 400);
      })
      .subscribe((s) => setLive(s === 'SUBSCRIBED'));
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [load]);

  async function changeStatus(order: Order, status: OrderStatus) {
    if (status === order.status) return;
    if (status === 'cancelled' && !window.confirm(`Batalkan pesanan ${orderCode(order.id)}? Stok produk akan dikembalikan.`)) return;
    setBusyId(order.id);
    try {
      const updated = await apiFetch<Order>(`/api/admin/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setOrders((prev) => prev?.map((o) => (o.id === updated.id ? updated : o)) ?? prev);
      toast.success(status === 'cancelled' ? 'Pesanan dibatalkan & stok dikembalikan' : `Status diubah: ${ORDER_STATUS[status].label}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  const visible = (orders ?? []).filter((o) => {
    const matchStatus = filter === 'all' || o.status === filter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      orderCode(o.id).toLowerCase().includes(q) ||
      (o.profiles?.full_name ?? '').toLowerCase().includes(q) ||
      (o.profiles?.phone ?? '').includes(q);
    return matchStatus && matchSearch;
  });

  const countOf = (s: 'all' | OrderStatus) => (orders ?? []).filter((o) => s === 'all' || o.status === s).length;

  return (
    <>
      <PageHeader
        title="Manajemen Pesanan"
        subtitle="Pantau pesanan masuk, verifikasi bukti transfer, dan perbarui status pengantaran"
        action={
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-medium text-warung-ink">
            <span className={`size-2 rounded-full ${live ? 'animate-pulse bg-emerald-500' : 'bg-gray-300'}`} />
            {live ? 'Real-time Aktif' : 'Menghubungkan…'}
          </span>
        }
      />

      {/* Search & Filter */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
          <input
            className="input pl-10!"
            placeholder="Cari kode order, nama, atau No. HP…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setFilter(f.value)}
            className={`shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
              filter === f.value
                ? 'border-warung-green bg-warung-green text-white shadow-xs'
                : 'border-line bg-surface text-warung-ink hover:border-warung-green/40'
            }`}
          >
            {f.label} <span className="opacity-75">({countOf(f.value)})</span>
          </button>
        ))}
      </div>

      {orders === null ? (
        <div className="grid place-items-center py-24 text-warung-gray">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : visible.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-warung-gray">Tidak ada pesanan yang cocok dengan filter ini.</div>
      ) : (
        <ul className="space-y-4">
          {visible.map((o) => {
            const open = openId === o.id;
            const isPending = o.status === 'pending';
            const closed = o.status === 'cancelled';
            const isNonCash = o.payment_method === 'bank_transfer' || o.payment_method === 'qris';
            const isPickup = o.delivery_method === 'pickup';
            const displayTotal = Number((o as any).total_price ?? o.total_amount ?? 0);

            return (
              <li
                key={o.id}
                className={`card overflow-hidden transition ${
                  isPending ? 'border-amber-500/50 ring-1 ring-amber-500/20' : ''
                }`}
              >
                {/* Header Kartu Pesanan */}
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : o.id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 p-4 text-left transition hover:bg-black/2 dark:hover:bg-white/5 sm:p-5"
                  aria-expanded={open}
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <span
                      className={`mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-2xl ${
                        isPending
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                          : 'bg-warung-green/10 text-brand'
                      }`}
                    >
                      {isPending ? <BellRing className="size-5 animate-pulse" /> : <PackageCheck className="size-5" />}
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-brand sm:text-base">{orderCode(o.id)}</span>
                        <span className="font-display text-sm font-bold text-warung-ink sm:text-base">
                          · {o.profiles?.full_name ?? 'Customer'}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-warung-gray">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5" /> {formatDate(o.created_at)}
                        </span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-warung-paper-dim px-2.5 py-0.5 font-medium text-warung-ink">
                          {isPickup ? <Store className="size-3 text-brand" /> : <Truck className="size-3 text-brand" />}
                          {isPickup ? 'Ambil di Warung' : `Diantar (${o.distance_km ?? 0} km)`}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-warung-paper-dim px-2.5 py-0.5 font-medium text-warung-ink">
                          <Wallet className="size-3 text-brand" />
                          {paymentLabel(o.payment_method)}
                        </span>
                        {o.payment_proof_url && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                            <Receipt className="size-3" /> Ada Bukti Bayar
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right">
                      <p className="font-mono text-sm font-bold text-warung-ink sm:text-base">{formatRupiah(displayTotal)}</p>
                      <div className="mt-1">
                        <StatusBadge status={o.status} />
                      </div>
                    </div>
                    <ChevronDown className={`size-5 text-warung-gray transition ${open ? 'rotate-180' : ''}`} />
                  </div>
                </button>

                {/* Detail Pesanan */}
                {open && (
                  <div className="space-y-5 border-t border-line bg-warung-paper-dim/30 p-4 sm:p-6">
                    <div className="grid gap-5 lg:grid-cols-12">
                      {/* Kiri: Info Customer & Daftar Belanja */}
                      <div className="space-y-4 lg:col-span-7">
                        <div className="grid gap-3 rounded-2xl border border-line bg-surface p-4 text-sm sm:grid-cols-2">
                          <div className="flex items-start gap-2.5">
                            <User className="mt-0.5 size-4 shrink-0 text-brand" />
                            <div>
                              <p className="text-xs text-warung-gray">Nama Pemesan</p>
                              <p className="font-semibold text-warung-ink">{o.profiles?.full_name || '-'}</p>
                              {o.profiles?.email && <p className="text-xs text-warung-gray">{o.profiles.email}</p>}
                            </div>
                          </div>

                          <div className="flex items-start gap-2.5">
                            <Phone className="mt-0.5 size-4 shrink-0 text-brand" />
                            <div>
                              <p className="text-xs text-warung-gray">WhatsApp / Telepon</p>
                              {o.profiles?.phone ? (
                                <a
                                  className="inline-flex cursor-pointer items-center gap-1 font-semibold text-brand hover:underline"
                                  href={`https://wa.me/${o.profiles.phone.replace(/^0/, '62').replace(/\D/g, '')}`}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  {o.profiles.phone} <ExternalLink className="size-3" />
                                </a>
                              ) : (
                                <p className="font-medium">-</p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-start gap-2.5 sm:col-span-2">
                            <MapPin className="mt-0.5 size-4 shrink-0 text-brand" />
                            <div>
                              <p className="text-xs text-warung-gray">Alamat Pengiriman</p>
                              <p className="font-medium text-warung-ink">
                                {o.shipping_address}
                                {(o as any).customer_lat != null && (o as any).customer_lng != null && (
                                  <a
                                    href={`https://www.google.com/maps?q=${(o as any).customer_lat},${(o as any).customer_lng}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="ml-2 inline-flex cursor-pointer items-center gap-1 rounded-md bg-warung-green/10 px-2 py-0.5 text-xs font-semibold text-brand hover:bg-warung-green/20"
                                  >
                                    Buka Google Maps <ExternalLink className="size-3" />
                                  </a>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-start gap-2.5">
                            <Wallet className="mt-0.5 size-4 shrink-0 text-brand" />
                            <div>
                              <p className="text-xs text-warung-gray">Metode Pembayaran</p>
                              <p className="font-semibold text-warung-ink">
                                {paymentLabel(o.payment_method)}
                                {o.payment_provider && ` · ${PROVIDER_LABELS[o.payment_provider] ?? o.payment_provider}`}
                              </p>
                            </div>
                          </div>

                          {o.delivery_slot && (
                            <div className="flex items-start gap-2.5">
                              <Clock className="mt-0.5 size-4 shrink-0 text-brand" />
                              <div>
                                <p className="text-xs text-warung-gray">Jadwal Pengantaran</p>
                                <p className="font-semibold text-warung-ink">{o.delivery_slot}</p>
                              </div>
                            </div>
                          )}

                          {o.notes && (
                            <div className="flex items-start gap-2.5 sm:col-span-2">
                              <StickyNote className="mt-0.5 size-4 shrink-0 text-amber-500" />
                              <div>
                                <p className="text-xs text-warung-gray">Catatan Pembeli</p>
                                <p className="font-medium text-warung-ink">{o.notes}</p>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Daftar Item Belanja */}
                        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
                          <div className="border-b border-line bg-warung-paper-dim/50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-warung-gray">
                            Rincian Barang Dipesan
                          </div>
                          <ul className="divide-y divide-line px-4 text-sm">
                            {o.order_items.map((it) => (
                              <li key={it.id} className="flex items-center justify-between gap-3 py-3">
                                <div>
                                  <p className="font-semibold text-warung-ink">
                                    {it.product_name} <span className="font-mono text-xs text-brand">× {it.quantity}</span>
                                  </p>
                                  <p className="text-xs text-warung-gray">Harga satuan: {formatRupiah(it.price_at_purchase)}</p>
                                </div>
                                <span className="shrink-0 font-mono font-semibold text-warung-ink">
                                  {formatRupiah(it.quantity * Number(it.price_at_purchase))}
                                </span>
                              </li>
                            ))}
                            {(o.shipping_fee ?? 0) > 0 && (
                              <li className="flex justify-between py-2.5 text-xs text-warung-gray">
                                <span>Ongkos Kirim ({o.distance_km ?? 0} km)</span>
                                <span className="font-mono">{formatRupiah(o.shipping_fee ?? 0)}</span>
                              </li>
                            )}
                            <li className="flex justify-between py-3 text-base font-bold">
                              <span>Total Pembayaran</span>
                              <span className="font-mono text-brand">{formatRupiah(displayTotal)}</span>
                            </li>
                          </ul>
                        </div>
                      </div>

                      {/* Kanan: Bukti Transfer Ukuran Besar & Kontrol Status */}
                      <div className="space-y-4 lg:col-span-5">
                        {isNonCash && (
                          <div className="rounded-2xl border border-line bg-surface p-4">
                            <div className="flex items-center justify-between">
                              <p className="flex items-center gap-2 text-sm font-bold text-warung-ink">
                                <Receipt className="size-4 text-brand" /> Bukti Transfer / QRIS
                              </p>
                              {o.payment_proof_url && (
                                <button
                                  type="button"
                                  onClick={() => setLightboxUrl(o.payment_proof_url!)}
                                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-brand hover:underline"
                                >
                                  <ZoomIn className="size-3.5" /> Perbesar
                                </button>
                              )}
                            </div>

                            {o.payment_proof_url ? (
                              <div className="mt-3 space-y-3">
                                <button
                                  type="button"
                                  onClick={() => setLightboxUrl(o.payment_proof_url!)}
                                  className="group relative block h-64 w-full cursor-pointer overflow-hidden rounded-xl border border-line bg-black/5"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={o.payment_proof_url}
                                    alt="Bukti transfer pelanggan"
                                    className="size-full object-contain transition group-hover:scale-[1.02]"
                                  />
                                  <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/75 px-2.5 py-1 text-xs font-medium text-white">
                                    <ZoomIn className="size-3.5" /> Klik untuk perbesar
                                  </span>
                                </button>
                                <a
                                  href={o.payment_proof_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="btn-outline w-full cursor-pointer justify-center py-2! text-xs!"
                                >
                                  Buka di Tab Baru <ExternalLink className="size-3.5" />
                                </a>
                              </div>
                            ) : (
                              <div className="mt-3 flex flex-col items-center justify-center rounded-xl border border-dashed border-amber-500/40 bg-amber-500/5 px-4 py-8 text-center">
                                <ImageIcon className="size-8 text-amber-500/70" />
                                <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                                  Pelanggan belum mengunggah foto bukti pembayaran.
                                </p>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Panel Aksi Status Pesanan */}
                        <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
                          <p className="text-xs font-bold uppercase tracking-wider text-warung-gray">Tindakan Admin</p>

                          {isPending && (
                            <button
                              type="button"
                              disabled={busyId === o.id}
                              onClick={() => changeStatus(o, 'processing')}
                              className="btn-primary w-full cursor-pointer justify-center py-2.5! text-xs!"
                            >
                              <CheckCircle2 className="size-4" /> Terima & Proses Pesanan Ini
                            </button>
                          )}

                          <div>
                            <label className="label">Ubah Status Pesanan</label>
                            <select
                              className="input cursor-pointer py-2.5!"
                              value={o.status}
                              disabled={busyId === o.id || closed}
                              onChange={(e) => changeStatus(o, e.target.value as OrderStatus)}
                            >
                              {(Object.keys(ORDER_STATUS) as OrderStatus[]).map((s) => (
                                <option key={s} value={s}>
                                  {ORDER_STATUS[s].label}
                                </option>
                              ))}
                            </select>
                          </div>

                          {!closed && o.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => changeStatus(o, 'cancelled')}
                              disabled={busyId === o.id}
                              className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-500 hover:text-white dark:text-rose-300"
                            >
                              <XCircle className="size-4" /> Batalkan Pesanan
                            </button>
                          )}

                          {closed && (
                            <p className="text-xs text-warung-gray">Pesanan dibatalkan — stok produk otomatis dikembalikan.</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Lightbox Modal Perbesar Bukti Transfer */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div onClick={(e) => e.stopPropagation()} className="relative max-h-[90vh] max-w-2xl cursor-default overflow-hidden rounded-2xl bg-surface p-2 shadow-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={lightboxUrl} alt="Bukti Transfer Full" className="max-h-[82vh] w-auto rounded-xl object-contain" />
            <div className="mt-2 flex items-center justify-between px-2 py-1">
              <a href={lightboxUrl} target="_blank" rel="noreferrer" className="cursor-pointer text-xs font-semibold text-brand hover:underline">
                Buka resolusi asli ↗
              </a>
              <button
                type="button"
                onClick={() => setLightboxUrl(null)}
                className="cursor-pointer rounded-lg bg-warung-paper-dim px-3 py-1 text-xs font-semibold text-warung-ink hover:bg-black/10"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}