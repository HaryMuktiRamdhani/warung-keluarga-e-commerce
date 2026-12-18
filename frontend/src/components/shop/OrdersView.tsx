'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  ImagePlus,
  Loader2,
  MapPin,
  MessageCircle,
  PackageOpen,
  Receipt,
  RotateCcw,
  Star,
  Store,
  Truck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { useCart } from '@/components/providers/CartProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { OrderReviewModal } from './OrderReviewModal';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatDate, formatRupiah, orderCode } from '@/lib/format';
import { ORDER_STATUS, STATUS_FLOW, STORE, paymentLabel } from '@/lib/constants';
import type { Order, OrderStatus } from '@/lib/types';

const PROVIDER_LABELS: Record<string, string> = {
  seabank: 'SeaBank',
  jago: 'Bank Jago',
  dana: 'DANA (QRIS)',
  gopay: 'GoPay (QRIS)',
};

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
  const { refresh: refreshCart } = useCart();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const successId = params.get('success');
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [reviewsMap, setReviewsMap] = useState<Record<string, number>>({});
  const [reviewOrder, setReviewOrder] = useState<Order | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const known = useRef(new Map());

  const load = useCallback(async () => {
    if (!user) return;
    const supabase = createClient();
    const [{ data, error }, { data: revData }] = await Promise.all([
      supabase
        .from('orders')
        .select('*, order_items(id, product_id, product_name, quantity, price_at_purchase)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }),
      supabase.from('order_reviews').select('order_id, rating').eq('user_id', user.id),
    ]);

    if (error) {
      toast.error('Gagal memuat pesanan');
      setOrders([]);
      return;
    }

    const list = (data ?? []) as Order[];
    list.forEach((o) => {
      const prev = known.current.get(o.id);
      if (prev && prev !== o.status) toast.info(`Pesanan ${orderCode(o.id)} kini: ${ORDER_STATUS[o.status].label}`);
      known.current.set(o.id, o.status);
    });
    setOrders(list);

    const nextMap: Record<string, number> = {};
    (revData ?? []).forEach((r: { order_id: string; rating: number }) => {
      nextMap[r.order_id] = r.rating;
    });
    setReviewsMap(nextMap);
  }, [user, toast]);

  useEffect(() => {
    setTimeout(load, 0);
  }, [load]);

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
    if (!window.confirm('Batalkan pesanan ini? Stok produk akan dikembalikan otomatis.')) return;
    setCancelling(id);
    try {
      await apiFetch(`/api/orders/${id}/cancel`, { method: 'POST' });
      toast.success('Pesanan berhasil dibatalkan');
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setCancelling(null);
    }
  }

  async function handleReorder(id: string) {
    setReorderingId(id);
    try {
      const res = await apiFetch<{ added: string[]; skipped: string[] }>(`/api/orders/${id}/reorder`, {
        method: 'POST',
      });
      await refreshCart();

      if (res.added.length === 0) {
        toast.error('Semua produk pada pesanan ini sedang habis stoknya.');
        return;
      }

      if (res.skipped.length > 0) {
        toast.info(`${res.added.length} produk masuk keranjang. ${res.skipped.join(', ')} dilewati karena stok habis.`);
      } else {
        toast.success(`${res.added.length} produk berhasil dimasukkan ke keranjang!`);
      }
      router.push('/cart');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setReorderingId(null);
    }
  }

  async function handleUploadProof(order: Order, file: File) {
    if (!user) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      toast.error('Format file harus JPG, PNG, atau WEBP');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ukuran file maksimal 5 MB');
      return;
    }

    setUploadingId(order.id);
    try {
      const supabase = createClient();
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const filePath = `${user.id}/${order.id}-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('payment-proofs')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: pub } = supabase.storage.from('payment-proofs').getPublicUrl(filePath);

      const { error: updateError } = await supabase
        .from('orders')
        .update({ payment_proof_url: pub.publicUrl })
        .eq('id', order.id)
        .eq('user_id', user.id);

      if (updateError) throw updateError;

      toast.success('Bukti pembayaran berhasil diunggah!');
      await load();
    } catch (e) {
      toast.error(errorMessage(e) || 'Gagal mengunggah bukti pembayaran');
    } finally {
      setUploadingId(null);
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
        <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-semibold">Pesanan {orderCode(successId)} berhasil dibuat!</p>
            <p className="mt-0.5">Silakan konfirmasi ke warung lewat WhatsApp agar pesanan Anda segera disiapkan.</p>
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
          const isNonCash = o.payment_method === 'bank_transfer' || o.payment_method === 'qris';
          const isPickup = o.delivery_method === 'pickup';
          const displayTotal = Number((o as any).total_price ?? o.total_amount ?? 0);
          const reviewedRating = reviewsMap[o.id];
          const waText = encodeURIComponent(
            `Halo Warung Mamah Zihan, saya ingin konfirmasi pesanan ${orderCode(o.id)} (${formatRupiah(displayTotal)}) dengan metode ${paymentLabel(
              o.payment_method,
            )}${o.payment_provider ? ` (${PROVIDER_LABELS[o.payment_provider] ?? o.payment_provider})` : ''}.${o.payment_proof_url ? ` Bukti bayar sudah saya unggah.` : ''}`,
          );
          return (
            <article key={o.id} className={`card p-4 sm:p-5 ${o.id === successId ? 'ring-2 ring-warung-green/40' : ''}`}>
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="flex flex-wrap items-center gap-2 font-display text-base font-bold">
                    <span>{orderCode(o.id)}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-warung-paper-dim px-2.5 py-0.5 font-sans text-[11px] font-medium text-warung-gray">
                      {isPickup ? <Store className="size-3" /> : <Truck className="size-3" />}
                      {isPickup ? 'Ambil di Warung' : `Diantar (${o.distance_km ?? 0} km)`}
                    </span>
                  </p>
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
                {(o.shipping_fee ?? 0) > 0 && (
                  <li className="flex justify-between py-2 text-warung-gray">
                    <span>Ongkos Kirim ({o.distance_km ?? 0} km)</span>
                    <span>{formatRupiah(o.shipping_fee ?? 0)}</span>
                  </li>
                )}
              </ul>

              <div className="mt-4 grid gap-2 text-sm text-warung-gray sm:grid-cols-2">
                <p className="flex gap-2">
                  <MapPin className="mt-0.5 size-4 shrink-0" /> <span>{o.shipping_address}</span>
                </p>
                <p className="flex gap-2">
                  <Wallet className="mt-0.5 size-4 shrink-0" />
                  <span>
                    {paymentLabel(o.payment_method)}
                    {o.payment_provider && ` · ${PROVIDER_LABELS[o.payment_provider] ?? o.payment_provider}`}
                  </span>
                </p>
                {o.delivery_slot && (
                  <p className="flex gap-2">
                    <Clock className="mt-0.5 size-4 shrink-0" /> <span>Jadwal: {o.delivery_slot}</span>
                  </p>
                )}
                {o.notes && <p className="sm:col-span-2">Catatan: {o.notes}</p>}
              </div>

              {/* Area Bukti Transfer / QRIS */}
              {isNonCash && (
                <div className="mt-4 rounded-xl border border-line bg-warung-paper/70 p-3.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium text-warung-ink">
                      <Receipt className="size-4 text-brand" />
                      Bukti Pembayaran ({o.payment_provider ? PROVIDER_LABELS[o.payment_provider] : paymentLabel(o.payment_method)})
                    </span>

                    {o.status === 'pending' && (
                      <label className="btn-outline cursor-pointer py-1.5! text-xs">
                        {uploadingId === o.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <ImagePlus className="size-3.5" />
                        )}
                        {o.payment_proof_url ? 'Ganti Bukti' : 'Upload Bukti Bayar'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          disabled={uploadingId === o.id}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadProof(o, f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>

                  {o.payment_proof_url ? (
                    <div className="mt-2.5 flex items-center gap-3">
                      <a href={o.payment_proof_url} target="_blank" rel="noreferrer" className="group relative block size-16 shrink-0 overflow-hidden rounded-lg border border-line">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={o.payment_proof_url} alt="Bukti bayar" className="size-full object-cover transition group-hover:scale-105" />
                      </a>
                      <div className="text-xs text-warung-gray">
                        <p className="font-medium text-emerald-700 dark:text-emerald-400">Bukti transfer sudah terunggah</p>
                        <a href={o.payment_proof_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-brand hover:underline">
                          Lihat ukuran penuh <ExternalLink className="size-3" />
                        </a>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-xs text-warung-gray">
                      {o.status === 'pending'
                        ? 'Belum ada bukti bayar. Silakan unggah foto bukti pembayaran (maks. 5 MB).'
                        : 'Tidak ada bukti pembayaran yang dilampirkan.'}
                    </p>
                  )}
                </div>
              )}

              <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-line-strong pt-4">
                <p className="font-display text-lg font-bold text-brand">{formatRupiah(displayTotal)}</p>
                <div className="flex flex-wrap items-center gap-2">
                  {/* Badge / Tombol Ulasan untuk Pesanan Selesai */}
                  {o.status === 'completed' &&
                    (reviewedRating ? (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300">
                        <Star className="size-3.5 fill-amber-400 text-amber-400" />
                        {reviewedRating} · Terulas
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setReviewOrder(o)}
                        className="btn-outline cursor-pointer border-amber-500/50 py-2! text-xs text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                      >
                        <Star className="size-3.5" /> Beri Ulasan
                      </button>
                    ))}

                  {/* Tombol Beli Lagi (Reorder) */}
                  <button
                    type="button"
                    onClick={() => handleReorder(o.id)}
                    disabled={reorderingId === o.id}
                    className="btn-primary cursor-pointer py-2! text-xs"
                  >
                    {reorderingId === o.id ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />}
                    Beli Lagi
                  </button>

                  {o.status === 'pending' && (
                    <>
                      <a
                        href={`https://wa.me/${STORE.whatsapp}?text=${waText}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-outline py-2! text-xs"
                      >
                        <MessageCircle className="size-3.5" /> Konfirmasi WA
                      </a>
                      <button onClick={() => cancelOrder(o.id)} disabled={cancelling === o.id} className="btn-ghost cursor-pointer py-2! text-xs text-rose-600 dark:text-rose-400">
                        {cancelling === o.id && <Loader2 className="size-3.5 animate-spin" />} Batalkan
                      </button>
                    </>
                  )}
                </div>
              </footer>
            </article>
          );
        })
      )}

      {/* Modal Ulasan Pesanan Selesai */}
      <OrderReviewModal
        open={!!reviewOrder}
        orderId={reviewOrder?.id ?? ''}
        orderLabel={reviewOrder ? orderCode(reviewOrder.id) : undefined}
        onClose={() => setReviewOrder(null)}
        onSubmitted={(rating) => {
          if (!reviewOrder) return;
          setReviewsMap((prev) => ({ ...prev, [reviewOrder.id]: rating }));
        }}
      />
    </div>
  );
}