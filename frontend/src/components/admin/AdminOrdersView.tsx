'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, Clock, ExternalLink, Loader2, MapPin, Phone, Receipt, StickyNote, Store, Truck, User, Wallet, XCircle } from 'lucide-react';
import { PageHeader } from './PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/providers/ToastProvider';
import { createClient } from '@/lib/supabase/client';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatDate, formatRupiah, orderCode } from '@/lib/format';
import { ORDER_STATUS, paymentLabel } from '@/lib/constants';
import type { Order, OrderStatus } from '@/lib/types';

const FILTERS: { value: 'all' | OrderStatus; label: string }[] = [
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

export function AdminOrdersView() {
  const toast = useToast();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [filter, setFilter] = useState<'all' | OrderStatus>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [live, setLive] = useState(false);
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

  const visible = (orders ?? []).filter((o) => filter === 'all' || o.status === filter);
  const countOf = (s: 'all' | OrderStatus) => (orders ?? []).filter((o) => s === 'all' || o.status === s).length;

  return (
    <>
      <PageHeader
        title="Manajemen Pesanan"
        subtitle="Semua pesanan customer"
        action={
          <span className="flex items-center gap-2 text-xs text-warung-gray">
            <span className={`size-2 rounded-full ${live ? 'animate-pulse bg-emerald-500' : 'bg-gray-300'}`} />
            {live ? 'Real-time aktif' : 'Menghubungkan…'}
          </span>
        }
      />

      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium ${
              filter === f.value ? 'border-warung-green bg-warung-green text-white' : 'border-line bg-surface hover:border-warung-green/40'
            }`}
          >
            {f.label} <span className="opacity-70">({countOf(f.value)})</span>
          </button>
        ))}
      </div>

      {orders === null ? (
        <div className="grid place-items-center py-24 text-warung-gray">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : visible.length === 0 ? (
        <div className="card px-6 py-16 text-center text-sm text-warung-gray">Tidak ada pesanan.</div>
      ) : (
        <ul className="space-y-3">
          {visible.map((o) => {
            const open = openId === o.id;
            const closed = o.status === 'cancelled';
            const isNonCash = o.payment_method === 'bank_transfer' || o.payment_method === 'qris';
            const isPickup = o.delivery_method === 'pickup';
            const displayTotal = Number((o as any).total_price ?? o.total_amount ?? 0);

            return (
              <li key={o.id} className="card overflow-hidden">
                <button
                  onClick={() => setOpenId(open ? null : o.id)}
                  className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-black/2 dark:hover:bg-white/5"
                  aria-expanded={open}
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-display font-bold">
                      <span>{orderCode(o.id)}</span>
                      <span className="font-sans text-sm font-medium text-warung-gray">· {o.profiles?.full_name ?? 'Customer'}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-warung-paper-dim px-2 py-0.5 font-sans text-[11px] font-medium">
                        {isPickup ? <Store className="size-3" /> : <Truck className="size-3" />}
                        {isPickup ? 'Ambil di Warung' : `Diantar (${o.distance_km ?? 0} km)`}
                      </span>
                      {o.payment_proof_url && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 font-sans text-[11px] font-medium text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                          <Receipt className="size-3" /> Bukti Bayar
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-warung-gray">{formatDate(o.created_at)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="hidden text-right sm:block">
                      <p className="font-semibold">{formatRupiah(displayTotal)}</p>
                    </div>
                    <StatusBadge status={o.status} />
                    <ChevronDown className={`size-5 text-warung-gray transition ${open ? 'rotate-180' : ''}`} />
                  </div>
                </button>

                {open && (
                  <div className="space-y-4 border-t border-line p-4">
                    <div className="grid gap-2 text-sm sm:grid-cols-2">
                      <p className="flex gap-2">
                        <User className="mt-0.5 size-4 shrink-0 text-warung-gray" />
                        {o.profiles?.full_name} {o.profiles?.email && <span className="text-warung-gray">({o.profiles.email})</span>}
                      </p>
                      <p className="flex gap-2">
                        <Phone className="mt-0.5 size-4 shrink-0 text-warung-gray" />
                        {o.profiles?.phone ? (
                          <a className="text-brand hover:underline" href={`https://wa.me/${o.profiles.phone.replace(/^0/, '62').replace(/\D/g, '')}`} target="_blank" rel="noreferrer">
                            {o.profiles.phone}
                          </a>
                        ) : (
                          '-'
                        )}
                      </p>
                      <p className="flex gap-2 sm:col-span-2">
                        <MapPin className="mt-0.5 size-4 shrink-0 text-warung-gray" />
                        <span>
                          {o.shipping_address}
                          {(o as any).customer_lat != null && (o as any).customer_lng != null && (
                            <a
                              href={`https://www.google.com/maps?q=${(o as any).customer_lat},${(o as any).customer_lng}`}
                              target="_blank"
                              rel="noreferrer"
                              className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                            >
                              Buka Titik Peta <ExternalLink className="size-3" />
                            </a>
                          )}
                        </span>
                      </p>
                      {o.delivery_slot && (
                        <p className="flex gap-2">
                          <Clock className="mt-0.5 size-4 shrink-0 text-warung-gray" /> Jadwal: {o.delivery_slot}
                        </p>
                      )}
                      <p className="flex gap-2">
                        <Wallet className="mt-0.5 size-4 shrink-0 text-warung-gray" />
                        <span>
                          {paymentLabel(o.payment_method)}
                          {o.payment_provider && ` · ${PROVIDER_LABELS[o.payment_provider] ?? o.payment_provider}`}
                        </span>
                      </p>
                      {o.notes && (
                        <p className="flex gap-2 sm:col-span-2">
                          <StickyNote className="mt-0.5 size-4 shrink-0 text-warung-gray" /> {o.notes}
                        </p>
                      )}
                    </div>

                    {/* Bukti Pembayaran Pelanggan */}
                    {isNonCash && (
                      <div className="rounded-xl border border-line bg-warung-paper/70 p-3 text-sm">
                        <p className="flex items-center gap-2 font-medium">
                          <Receipt className="size-4 text-brand" /> Bukti Transfer / QRIS
                        </p>
                        {o.payment_proof_url ? (
                          <div className="mt-2 flex items-center gap-3">
                            <a href={o.payment_proof_url} target="_blank" rel="noreferrer" className="block size-20 shrink-0 overflow-hidden rounded-lg border border-line">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={o.payment_proof_url} alt="Bukti transfer pelanggan" className="size-full object-cover" />
                            </a>
                            <a href={o.payment_proof_url} target="_blank" rel="noreferrer" className="btn-outline py-1.5! text-xs">
                              Buka Foto Bukti Bayar <ExternalLink className="size-3.5" />
                            </a>
                          </div>
                        ) : (
                          <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">Pelanggan belum mengunggah bukti pembayaran.</p>
                        )}
                      </div>
                    )}

                    <ul className="divide-y divide-line rounded-xl bg-warung-paper px-3 text-sm">
                      {o.order_items.map((it) => (
                        <li key={it.id} className="flex justify-between gap-3 py-2.5">
                          <span>
                            {it.product_name} <span className="text-warung-gray">× {it.quantity}</span>
                            <span className="block text-xs text-warung-gray">@ {formatRupiah(it.price_at_purchase)}</span>
                          </span>
                          <span className="shrink-0 font-medium">{formatRupiah(it.quantity * Number(it.price_at_purchase))}</span>
                        </li>
                      ))}
                      {(o.shipping_fee ?? 0) > 0 && (
                        <li className="flex justify-between py-2 text-warung-gray">
                          <span>Ongkos Kirim ({o.distance_km ?? 0} km)</span>
                          <span>{formatRupiah(o.shipping_fee ?? 0)}</span>
                        </li>
                      )}
                      <li className="flex justify-between py-2.5 font-semibold">
                        <span>Total</span>
                        <span className="text-brand">{formatRupiah(displayTotal)}</span>
                      </li>
                    </ul>

                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-sm font-medium">
                        Status:
                        <select
                          className="input w-auto! py-2!"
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
                      </label>
                      {busyId === o.id && <Loader2 className="size-4 animate-spin text-warung-gray" />}
                      {!closed && o.status !== 'completed' && (
                        <button onClick={() => changeStatus(o, 'cancelled')} disabled={busyId === o.id} className="btn-ghost py-2! text-rose-600 dark:text-rose-400">
                          <XCircle className="size-4" /> Batalkan Pesanan
                        </button>
                      )}
                      {closed && <p className="text-xs text-warung-gray">Pesanan dibatalkan — stok sudah dikembalikan.</p>}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}