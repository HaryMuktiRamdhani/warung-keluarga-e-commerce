'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ImageOff, Loader2, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useCart } from '@/components/providers/CartProvider';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import { PAYMENT_METHODS } from '@/lib/constants';
import type { Order, PaymentMethod } from '@/lib/types';

export function CartView() {
  const { items, loading, total, setQuantity, removeItem, refresh, clearLocal } = useCart();
  const { profile } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const [address, setAddress] = useState('');
  const [addressTouched, setAddressTouched] = useState(false);
  const [payment, setPayment] = useState<PaymentMethod>('cod');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Isi alamat otomatis dari profil (sekali, selama user belum mengetik).
  useEffect(() => {
    if (!addressTouched && profile?.address) setAddress(profile.address);
  }, [profile?.address, addressTouched]);

  // Pastikan stok & harga terbaru saat membuka keranjang.
  useEffect(() => {
    refresh();
  }, [refresh]);

  async function handleCheckout() {
    if (address.trim().length < 10) {
      toast.error('Alamat pengiriman minimal 10 karakter');
      return;
    }
    setSubmitting(true);
    try {
      const order = await apiFetch<Order>('/api/checkout', {
        method: 'POST',
        body: JSON.stringify({ shipping_address: address.trim(), payment_method: payment, notes: notes.trim() || null }),
      });
      clearLocal();
      toast.success('Pesanan berhasil dibuat!');
      router.push(`/orders?success=${order.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
      await refresh(); // stok mungkin berubah
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && items.length === 0) {
    return (
      <div className="grid place-items-center py-24 text-warung-gray">
        <Loader2 className="size-8 animate-spin" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="card mx-auto mt-6 grid max-w-md place-items-center gap-3 px-6 py-16 text-center">
        <ShoppingBag className="size-12 text-warung-gray/50" />
        <h2 className="text-lg font-semibold">Keranjang Anda masih kosong</h2>
        <p className="text-sm text-warung-gray">Yuk, pilih produk kebutuhan Anda terlebih dahulu.</p>
        <Link href="/#produk" className="btn-primary mt-2">
          Mulai Belanja
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <ul className="space-y-3">
        {items.map((item) => {
          const p = item.product;
          const max = p.stock;
          return (
            <li key={item.id} className="card flex gap-3 p-3 sm:gap-4 sm:p-4">
              <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-warung-paper-dim sm:size-24">
                {p.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.image_url} alt={p.name} referrerPolicy="no-referrer" className="size-full object-cover" />
                ) : (
                  <div className="grid size-full place-items-center text-warung-gray/50">
                    <ImageOff className="size-6" />
                  </div>
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="line-clamp-2 text-sm font-semibold sm:text-base">{p.name}</h3>
                  <button
                    onClick={() => removeItem(item.id)}
                    aria-label={`Hapus ${p.name}`}
                    className="rounded-lg p-1.5 text-warung-gray hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <p className="text-sm text-warung-gray">
                  {formatRupiah(p.price)} / {p.unit}
                </p>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="inline-flex items-center rounded-xl border border-line bg-surface">
                    <button
                      onClick={() => setQuantity(item.id, item.quantity - 1)}
                      disabled={item.quantity <= 1}
                      aria-label="Kurangi jumlah"
                      className="grid size-9 place-items-center rounded-l-xl hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                    >
                      <Minus className="size-4" />
                    </button>
                    <span className="w-10 text-center text-sm font-semibold tabular-nums">{item.quantity}</span>
                    <button
                      onClick={() => setQuantity(item.id, item.quantity + 1)}
                      disabled={item.quantity >= max}
                      aria-label="Tambah jumlah"
                      className="grid size-9 place-items-center rounded-r-xl hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                  <p className="font-display font-bold text-brand">{formatRupiah(item.quantity * Number(p.price))}</p>
                </div>
                {item.quantity >= max && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">Maksimal sesuai stok ({max} {p.unit})</p>}
              </div>
            </li>
          );
        })}
      </ul>

      <aside className="card h-fit space-y-5 p-5 lg:sticky lg:top-24">
        <h2 className="text-lg font-bold">Ringkasan & Pengiriman</h2>

        <div>
          <label htmlFor="address" className="label">
            Alamat Pengiriman
          </label>
          <textarea
            id="address"
            rows={3}
            className="input"
            placeholder="Nama jalan, RT/RW, nomor rumah, patokan…"
            value={address}
            onChange={(e) => {
              setAddressTouched(true);
              setAddress(e.target.value);
            }}
          />
        </div>

        <fieldset>
          <legend className="label">Metode Pembayaran</legend>
          <div className="space-y-2">
            {PAYMENT_METHODS.map((m) => (
              <label
                key={m.value}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                  payment === m.value ? 'border-warung-green bg-warung-green/5' : 'border-line hover:border-warung-green/40'
                }`}
              >
                <input
                  type="radio"
                  name="payment"
                  value={m.value}
                  checked={payment === m.value}
                  onChange={() => setPayment(m.value)}
                  className="mt-1 accent-[#1f5c3f]"
                />
                <span>
                  <span className="block text-sm font-semibold">{m.label}</span>
                  <span className="block text-xs text-warung-gray">{m.desc}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="notes" className="label">
            Catatan <span className="font-normal text-warung-gray">(opsional)</span>
          </label>
          <input id="notes" className="input" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        <div className="space-y-1.5 border-t border-dashed border-line-strong pt-4 text-sm">
          <div className="flex justify-between text-warung-gray">
            <span>Jumlah barang</span>
            <span>{items.reduce((s, i) => s + i.quantity, 0)}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-semibold">Total</span>
            <span className="font-display text-xl font-bold text-brand">{formatRupiah(total)}</span>
          </div>
        </div>

        <button onClick={handleCheckout} disabled={submitting} className="btn-primary w-full !py-3">
          {submitting && <Loader2 className="size-4 animate-spin" />}
          Checkout Sekarang
        </button>
      </aside>
    </div>
  );
}
