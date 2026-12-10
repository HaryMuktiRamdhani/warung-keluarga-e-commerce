'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Loader2, MapPin, MessageCircle, PackageOpen, Wallet, XCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatDate, formatRupiah, orderCode } from '@/lib/format';
import { ORDER_STATUS, STATUS_FLOW, STORE, paymentLabel } from '@/lib/constants';
import type { Order, OrderStatus } from '@/lib/types';

function Stepper({ status }: { status: OrderStatus }) {
  if (status === 'cancelled') {
    return (
      <p className="flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300">
        <XCircle className="size-4" /> Pesanan ini dibatalkan.
      </p>
    );
  }
  const current = STATUS_FLOW.indexOf(status);
  return (
    <ol className="grid grid-cols-4 gap-1">
      {STATUS_FLOW.map((s, i) => {
        const done = i <= current;
        return (
          <li key={s} className="flex flex-col items-center gap-1.5 text-center">
            <span className="flex w-full items-center">
              <span className={`h-1 flex-1 ${i === 0 ? 'opacity-0' : done ? 'bg-warung-green' : 'bg-line-strong'}`} />
              <span
                className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                  done ? 'bg-warung-green text-white' : 'bg-line-strong text-warung-gray'
                }`}
              >
                {done ? '✓' : i + 1}
              </span>
              <span className={`h-1 flex-1 ${i === STATUS_FLOW.length - 1 ? 'opacity-0' : i < current ? 'bg-warung-green' : 'bg-line-strong'}`} />
            </span>
            <span className={`text-[11px] leading-tight sm:text-xs ${done ? 'font-semibold text-brand' : 'text-warung-gray'}`}>
              {ORDER_STATUS[s].label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function OrdersView() {
  const { user } = useAuth();
  const toast = useToast();
  const params = useSearchParams();
  const successId = params.get('success');
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const known = useRef<Map<string, OrderStatus>>(new Map());

  const load = useCallback(async () => {
    if (!user) return;
    const supabase = createClient();
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(id, product_id, product_name, quantity, price_at_purchase)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) {
      toast.error('Gagal memuat pesanan');
      setOrders([]);
      return;
    }
    const list = (data ?? []) as Order[];
    // beri tahu jika status berubah (mis. admin mengubah status)
    list.forEach((o) => {
      const prev = known.current.get(o.id);
      if (prev && prev !== o.status) toast.info(`Pesanan ${orderCode(o.id)} kini: ${ORDER_STATUS[o.status].label}`);
      known.current.set(o.id, o.status);
    });
    setOrders(list);
  }, [user, toast]);

  useEffect(() => {
    setTimeout(load, 0);
  }, [load]);

  // Realtime: status pesanan ter-update otomatis saat admin mengubahnya.
  useEffect(() => {
    if (!user) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`my-orders-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `user_id=eq.${user.id}` }, () => {
        load();
      })
      .subscribe((status) => setLive(status === 'SUBSCRIBED'));
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, load]);

  async function cancelOrder(id: string) {
    if (!window.confirm('Batalkan pesanan ini?')) return;
    setCancelling(id);
    try {
      await apiFetch(`/api/orders/${id}/cancel`, { method: 'POST' });
      toast.success('Pesanan dibatalkan');
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setCancelling(null);
    }
  }

  if (orders === null) {
    return (
      <div className="grid place-items-center py-24 text-warung-gray">
        <Loader2 className="size-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {successId && (
        <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 p-4 text-sm text-emerald-900 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-semibold">Pesanan {orderCode(successId)} berhasil dibuat!</p>
            <p className="mt-0.5">Silakan konfirmasi pesanan ke warung lewat WhatsApp agar cepat diproses.</p>
          </div>
        </div>
      )}

      <p className="flex items-center gap-2 text-xs text-warung-gray">
        <span className={`size-2 rounded-full ${live ? 'animate-pulse bg-emerald-500' : 'bg-gray-300'}`} />
        {live ? 'Status pesanan diperbarui otomatis' : 'Menghubungkan pembaruan otomatis…'}
      </p>

      {orders.length === 0 ? (
        <div className="card grid place-items-center gap-3 px-6 py-16 text-center">
          <PackageOpen className="size-12 text-warung-gray/50" />
          <h2 className="text-lg font-semibold">Belum ada pesanan</h2>
          <p className="text-sm text-warung-gray">Pesanan Anda akan muncul di sini setelah checkout.</p>
          <Link href="/#produk" className="btn-primary mt-2">
            Mulai Belanja
          </Link>
        </div>
      ) : (
        orders.map((o) => {
          const waText = encodeURIComponent(
            `Halo Warung Keluarga, saya ingin konfirmasi pesanan ${orderCode(o.id)} (${formatRupiah(o.total_amount)}) dengan metode ${paymentLabel(
              o.payment_method,
            )}.`,
          );
          return (
            <article key={o.id} className={`card p-4 sm:p-5 ${o.id === successId ? 'ring-2 ring-warung-green/40' : ''}`}>
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-display text-base font-bold">{orderCode(o.id)}</p>
                  <p className="text-xs text-warung-gray">{formatDate(o.created_at)}</p>
                </div>
                <StatusBadge status={o.status} />
              </header>

              <div className="mt-4">
                <Stepper status={o.status} />
              </div>

              <ul className="mt-4 divide-y divide-line rounded-xl bg-warung-paper px-3 text-sm">
                {o.order_items.map((it) => (
                  <li key={it.id} className="flex justify-between gap-3 py-2.5">
                    <span>
                      {it.product_name} <span className="text-warung-gray">× {it.quantity}</span>
                    </span>
                    <span className="shrink-0 font-medium">{formatRupiah(it.quantity * Number(it.price_at_purchase))}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-4 grid gap-2 text-sm text-warung-gray sm:grid-cols-2">
                <p className="flex gap-2">
                  <MapPin className="mt-0.5 size-4 shrink-0" /> <span>{o.shipping_address}</span>
                </p>
                <p className="flex gap-2">
                  <Wallet className="mt-0.5 size-4 shrink-0" /> <span>{paymentLabel(o.payment_method)}</span>
                </p>
                {o.notes && <p className="sm:col-span-2">Catatan: {o.notes}</p>}
              </div>

              <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-line-strong pt-4">
                <p className="font-display text-lg font-bold text-brand">{formatRupiah(o.total_amount)}</p>
                <div className="flex flex-wrap gap-2">
                  {o.status === 'pending' && (
                    <>
                      <a
                        href={`https://wa.me/${STORE.whatsapp}?text=${waText}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-outline !py-2"
                      >
                        <MessageCircle className="size-4" /> Konfirmasi via WhatsApp
                      </a>
                      <button onClick={() => cancelOrder(o.id)} disabled={cancelling === o.id} className="btn-ghost !py-2 text-rose-600 dark:text-rose-400">
                        {cancelling === o.id && <Loader2 className="size-4 animate-spin" />} Batalkan
                      </button>
                    </>
                  )}
                </div>
              </footer>
            </article>
          );
        })
      )}
    </div>
  );
}
