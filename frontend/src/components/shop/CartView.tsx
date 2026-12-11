'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ImageOff, Loader2, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { useCart } from '@/components/providers/CartProvider';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { apiFetch, errorMessage } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import { PAYMENT_METHODS } from '@/lib/constants';
import type { Order, PaymentMethod, PromoCoupon } from '@/lib/types';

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

  // State Kode Kupon
  const [availablePromos, setAvailablePromos] = useState<PromoCoupon[]>([]);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; title: string; discount_amount: number } | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);

  useEffect(() => {
    if (!addressTouched && profile?.address) setAddress(profile.address);
  }, [profile?.address, addressTouched]);

  useEffect(() => {
    refresh();
    apiFetch<PromoCoupon[]>('/api/promos')
      .then(setAvailablePromos)
      .catch(() => setAvailablePromos([]));
  }, [refresh]);

  // Hitung ulang diskon otomatis jika jumlah item/total keranjang berubah
  useEffect(() => {
    if (!appliedPromo || total <= 0) return;
    apiFetch<{ code: string; title: string; discount_amount: number }>('/api/promos/validate', {
      method: 'POST',
      body: JSON.stringify({ code: appliedPromo.code, subtotal: total }),
    })
      .then(setAppliedPromo)
      .catch(() => setAppliedPromo(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total]);

  async function applyCoupon(targetCode?: string) {
    const codeToUse = (targetCode ?? promoInput).trim().toUpperCase();
    if (!codeToUse) {
      toast.error('Masukkan kode kupon terlebih dahulu');
      return;
    }
    setCheckingPromo(true);
    try {
      const res = await apiFetch<{ code: string; title: string; discount_amount: number }>('/api/promos/validate', {
        method: 'POST',
        body: JSON.stringify({ code: codeToUse, subtotal: total }),
      });
      setAppliedPromo(res);
      setPromoInput(res.code);
      toast.success(`Kupon ${res.code} berhasil diterapkan!`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setCheckingPromo(false);
    }
  }

  const finalTotal = Math.max(0, total - (appliedPromo?.discount_amount ?? 0));

  async function handleCheckout() {
    if (address.trim().length < 10) {
      toast.error('Alamat pengiriman minimal 10 karakter');
      return;
    }
    setSubmitting(true);
    try {
      const order = await apiFetch<Order>('/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          shipping_address: address.trim(),
          payment_method: payment,
          notes: notes.trim() || null,
          promo_code: appliedPromo?.code ?? null,
        }),
      });
      clearLocal();
      toast.success('Pesanan berhasil dibuat!');
      router.push(`/orders?success=${order.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
      await refresh();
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

        {/* Bagian Kode Promo / Voucher */}
        <div className="rounded-xl border border-line bg-warung-paper/70 p-3.5">
          <label htmlFor="promo" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand">
            <Tag className="size-3.5" /> Kode Promo / Voucher
          </label>
          {appliedPromo ? (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-500/15 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">
              <div>
                <p className="font-mono font-bold">{appliedPromo.code}</p>
                <p className="text-xs">Potongan {formatRupiah(appliedPromo.discount_amount)}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAppliedPromo(null);
                  setPromoInput('');
                }}
                aria-label="Hapus kupon"
                className="rounded-lg p-1 hover:bg-black/10"
              >
                <X className="size-4" />
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                id="promo"
                className="input py-2! font-mono uppercase text-sm"
                placeholder="Masukkan kode…"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
              />
              <button
                type="button"
                onClick={() => applyCoupon()}
                disabled={checkingPromo || !promoInput.trim()}
                className="btn-outline shrink-0 py-2! text-xs"
              >
                {checkingPromo ? <Loader2 className="size-4 animate-spin" /> : 'Pakai'}
              </button>
            </div>
          )}

          {!appliedPromo && availablePromos.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {availablePromos.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => applyCoupon(c.code)}
                  className="rounded-full border border-warung-green/30 bg-surface px-2.5 py-1 font-mono text-[11px] font-semibold text-brand hover:bg-warung-green hover:text-white"
                  title={`${c.title} (Min. ${formatRupiah(c.min_purchase)})`}
                >
                  {c.code}
                </button>
              ))}
            </div>
          )}
        </div>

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
            <span>Subtotal ({items.reduce((s, i) => s + i.quantity, 0)} barang)</span>
            <span>{formatRupiah(total)}</span>
          </div>
          {appliedPromo && (
            <div className="flex justify-between font-medium text-emerald-700 dark:text-emerald-400">
              <span>Diskon ({appliedPromo.code})</span>
              <span>-{formatRupiah(appliedPromo.discount_amount)}</span>
            </div>
          )}
          <div className="flex items-baseline justify-between pt-1">
            <span className="font-semibold">Total Bayar</span>
            <span className="font-display text-xl font-bold text-brand">{formatRupiah(finalTotal)}</span>
          </div>
        </div>

        <button onClick={handleCheckout} disabled={submitting} className="btn-primary w-full py-3!">
          {submitting && <Loader2 className="size-4 animate-spin" />}
          Checkout Sekarang
        </button>
      </aside>
    </div>
  );
}