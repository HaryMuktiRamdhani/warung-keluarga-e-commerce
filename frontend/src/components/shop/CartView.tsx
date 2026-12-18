'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  Clock,
  Copy,
  Download,
  Home,
  ImageOff,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import { useCart } from '@/components/providers/CartProvider';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { LocationPickerMap } from './LocationPickerMap';
import { apiFetch, errorMessage } from '@/lib/api';
import { createClient } from '@/lib/supabase/client';
import { formatRupiah } from '@/lib/format';
import {
  getDefaultAddress,
  readSavedAddresses,
  readUserPrefs,
  type SavedAddress,
} from '@/lib/userPrefs';
import type { DeliveryMethod, Order, PaymentMethod, PaymentProvider, PromoCoupon, StoreSettings } from '@/lib/types';

const DELIVERY_SLOTS = [
  'Secepatnya (Jam Operasional)',
  'Pagi (08.00 – 11.00 WIB)',
  'Siang (13.00 – 16.00 WIB)',
  'Sore (16.30 – 19.30 WIB)',
];

function BankLogo({ provider }: { provider: PaymentProvider }) {
  if (provider === 'seabank') {
    return (
      <span className="inline-flex h-8 w-14 items-center justify-center rounded-lg bg-[#FF5722] px-1.5 text-[11px] font-extrabold tracking-tight text-white">
        SeaBank
      </span>
    );
  }
  if (provider === 'jago') {
    return (
      <span className="inline-flex h-8 w-14 items-center justify-center rounded-lg bg-[#F59E0B] px-1.5 text-xs font-extrabold text-neutral-950">
        Jago
      </span>
    );
  }
  if (provider === 'dana') {
    return (
      <span className="inline-flex h-8 w-14 items-center justify-center rounded-lg bg-[#118EEA] px-1.5 text-xs font-extrabold text-white">
        DANA
      </span>
    );
  }
  return (
    <span className="inline-flex h-8 w-14 items-center justify-center rounded-lg bg-[#00AED6] px-1.5 text-xs font-extrabold text-white">
      GoPay
    </span>
  );
}

function formatSavedAddress(addr: SavedAddress) {
  return addr.note ? `${addr.address} (Patokan: ${addr.note})` : addr.address;
}

export function CartView() {
  const { items, loading, total, setQuantity, removeItem, refresh, clearLocal } = useCart();
  const { profile, user } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('delivery');
  const [deliverySlot, setDeliverySlot] = useState(DELIVERY_SLOTS[0]);
  const [address, setAddress] = useState('');
  const [addressTouched, setAddressTouched] = useState(false);

  // Alamat tersimpan daripada halaman /pengaturan
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [prefsApplied, setPrefsApplied] = useState(false);

  // Pin lokasi opsional
  const [showMap, setShowMap] = useState(false);
  const [customerLat, setCustomerLat] = useState<number | null>(null);
  const [customerLng, setCustomerLng] = useState<number | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);

  // Estimasi ongkir dari backend
  const [shippingEstimate, setShippingEstimate] = useState<{
    distance_km: number;
    shipping_fee: number;
    allowed: boolean;
    reason: string | null;
    cod_allowed: boolean;
  }>({ distance_km: 0, shipping_fee: 0, allowed: true, reason: null, cod_allowed: true });

  // Pembayaran
  const [payment, setPayment] = useState<PaymentMethod>('bank_transfer');
  const [provider, setProvider] = useState<PaymentProvider>('seabank');
  const [copiedRek, setCopiedRek] = useState(false);
  const [proofUrl, setProofUrl] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);

  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Kode Kupon
  const [availablePromos, setAvailablePromos] = useState<PromoCoupon[]>([]);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; title: string; discount_amount: number } | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);

  // Muat preferensi pengguna & alamat tersimpan daripada /pengaturan
  useEffect(() => {
    if (!user || prefsApplied) return;
    const prefs = readUserPrefs(user.id);
    const list = readSavedAddresses(user.id);
    const defaultAddr = getDefaultAddress(user.id);

    setSavedAddresses(list);
    setDeliveryMethod(prefs.deliveryMethod);
    setPayment(prefs.paymentMethod);

    if (prefs.paymentMethod === 'qris') {
      setProvider(
        prefs.paymentProvider && ['dana', 'gopay'].includes(prefs.paymentProvider)
          ? (prefs.paymentProvider as PaymentProvider)
          : 'dana',
      );
    } else if (prefs.paymentMethod === 'bank_transfer') {
      setProvider(
        prefs.paymentProvider && ['seabank', 'jago'].includes(prefs.paymentProvider)
          ? (prefs.paymentProvider as PaymentProvider)
          : 'seabank',
      );
    }

    if (defaultAddr && !addressTouched) {
      setAddress(formatSavedAddress(defaultAddr));
    }

    setPrefsApplied(true);
  }, [user, prefsApplied, addressTouched]);

  useEffect(() => {
    if (!addressTouched && !address && profile?.address) {
      setAddress(profile.address);
    }
  }, [profile?.address, addressTouched, address]);

  useEffect(() => {
    refresh();
    apiFetch<PromoCoupon[]>('/api/promos').then(setAvailablePromos).catch(() => setAvailablePromos([]));
    apiFetch<StoreSettings>('/api/store-settings').then(setSettings).catch(() => null);
  }, [refresh]);

  // Hitung ulang estimasi ongkir tiap kali metode kirim, pin lokasi, atau subtotal berubah
  useEffect(() => {
    apiFetch<{
      distance_km: number;
      shipping_fee: number;
      allowed: boolean;
      reason: string | null;
      cod_allowed: boolean;
    }>('/api/shipping/estimate', {
      method: 'POST',
      body: JSON.stringify({
        delivery_method: deliveryMethod,
        customer_lat: customerLat,
        customer_lng: customerLng,
        subtotal: total,
      }),
    })
      .then((res) => {
        setShippingEstimate(res);
        if (!res.cod_allowed && payment === 'cod') {
          setPayment('bank_transfer');
          setProvider('seabank');
        }
      })
      .catch(() => null);
  }, [deliveryMethod, customerLat, customerLng, total, payment]);

  // Hitung ulang kupon jika subtotal berubah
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

  function handleUseCurrentGps() {
    if (!navigator.geolocation) {
      toast.error('Browser Anda tidak mendukung GPS');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCustomerLat(Number(pos.coords.latitude.toFixed(6)));
        setCustomerLng(Number(pos.coords.longitude.toFixed(6)));
        setShowMap(true);
        setLocatingGps(false);
        toast.success('Titik lokasi Anda berhasil ditemukan');
      },
      () => {
        setLocatingGps(false);
        toast.error('Gagal membaca GPS. Pastikan izin lokasi diaktifkan atau pilih titik di peta.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function handleUploadProof(file: File) {
    if (!user) {
      toast.error('Silakan login terlebih dahulu');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ukuran file maksimal 5 MB');
      return;
    }
    setUploadingProof(true);
    try {
      const supabase = createClient();
      const ext = file.name.split('.').pop() || 'jpg';
      const filePath = `${user.id}/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('payment-proofs').upload(filePath, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from('payment-proofs').getPublicUrl(filePath);
      setProofUrl(data.publicUrl);
      toast.success('Bukti pembayaran berhasil diunggah!');
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Gagal mengunggah bukti pembayaran');
    } finally {
      setUploadingProof(false);
    }
  }

  async function applyCoupon(targetCode?: string) {
    const codeToUse = (targetCode ?? promoInput).trim().toUpperCase();
    if (!codeToUse) return;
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

  const shippingFee = deliveryMethod === 'pickup' ? 0 : shippingEstimate.shipping_fee;
  const finalTotal = Math.max(0, total - (appliedPromo?.discount_amount ?? 0) + shippingFee);

  function copyAccountNumber(num: string) {
    navigator.clipboard.writeText(num);
    setCopiedRek(true);
    toast.success('Nomor rekening disalin!');
    setTimeout(() => setCopiedRek(false), 2000);
  }

  async function handleCheckout() {
    if (deliveryMethod === 'delivery') {
      if (!shippingEstimate.allowed) {
        toast.error(shippingEstimate.reason || 'Lokasi berada di luar jangkauan pengantaran');
        return;
      }
      if (address.trim().length < 10) {
        toast.error('Alamat pengiriman minimal 10 karakter');
        return;
      }
    }
    if ((payment === 'bank_transfer' || payment === 'qris') && !proofUrl) {
      toast.error('Silakan unggah bukti pembayaran terlebih dahulu');
      return;
    }

    setSubmitting(true);
    try {
      const order = await apiFetch<Order>('/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          delivery_method: deliveryMethod,
          delivery_slot: deliveryMethod === 'delivery' ? deliverySlot : null,
          shipping_address: deliveryMethod === 'pickup' ? 'Ambil langsung di Warung' : address.trim(),
          customer_lat: deliveryMethod === 'delivery' ? customerLat : null,
          customer_lng: deliveryMethod === 'delivery' ? customerLng : null,
          payment_method: payment,
          payment_provider: payment === 'cod' ? null : provider,
          payment_proof_url: payment === 'cod' ? null : proofUrl,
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

  const activeAccountNumber =
    provider === 'seabank' ? settings?.seabank_account_number : settings?.jago_account_number;
  const activeAccountName =
    provider === 'seabank' ? settings?.seabank_account_name : settings?.jago_account_name;
  const activeQrUrl = provider === 'dana' ? settings?.dana_qr_url : settings?.gopay_qr_url;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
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
                      className="grid size-9 place-items-center rounded-l-xl hover:bg-black/5 disabled:opacity-40"
                    >
                      <Minus className="size-4" />
                    </button>
                    <span className="w-10 text-center text-sm font-semibold tabular-nums">{item.quantity}</span>
                    <button
                      onClick={() => setQuantity(item.id, item.quantity + 1)}
                      disabled={item.quantity >= max}
                      className="grid size-9 place-items-center rounded-r-xl hover:bg-black/5 disabled:opacity-40"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                  <p className="font-display font-bold text-brand">{formatRupiah(item.quantity * Number(p.price))}</p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <aside className="card h-fit space-y-5 p-5 lg:sticky lg:top-24">
        <h2 className="text-lg font-bold">Pengiriman & Pembayaran</h2>

        {/* 1. Opsi Pengiriman */}
        <div>
          <label className="label">Metode Pengiriman</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDeliveryMethod('delivery')}
              className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-xs font-semibold transition ${
                deliveryMethod === 'delivery'
                  ? 'border-warung-green bg-warung-green text-white'
                  : 'border-line hover:border-warung-green/50'
              }`}
            >
              <Truck className="size-4" /> Diantar Kurir
            </button>
            <button
              type="button"
              onClick={() => setDeliveryMethod('pickup')}
              className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-xs font-semibold transition ${
                deliveryMethod === 'pickup'
                  ? 'border-warung-green bg-warung-green text-white'
                  : 'border-line hover:border-warung-green/50'
              }`}
            >
              <Store className="size-4" /> Ambil di Warung
            </button>
          </div>

          {settings && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-warung-gray">
              <Clock className="size-3.5 text-brand" />
              Jam antar warung: <strong>{settings.delivery_open_hour} – {settings.delivery_close_hour} WIB</strong>
              {deliveryMethod === 'delivery' && ` · Maks. jarak ${settings.max_delivery_km} km`}
            </p>
          )}
        </div>

        {/* 2. Alamat, Jadwal Antar & Titik Lokasi Opsional */}
        {deliveryMethod === 'delivery' ? (
          <div className="space-y-3 rounded-xl border border-line bg-warung-paper/50 p-3.5">
            <div>
              <label htmlFor="slot" className="label text-xs">
                Jadwal Pengantaran
              </label>
              <select id="slot" className="input py-2! text-xs" value={deliverySlot} onChange={(e) => setDeliverySlot(e.target.value)}>
                {DELIVERY_SLOTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {savedAddresses.length > 0 && (
              <div className="space-y-1.5">
                <span className="flex items-center justify-between text-[11px] font-semibold text-warung-gray">
                  <span>Alamat Tersimpan</span>
                  <Link href="/pengaturan" className="text-brand hover:underline">
                    Ubah
                  </Link>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {savedAddresses.map((addr) => {
                    const formatted = formatSavedAddress(addr);
                    const active = address === formatted;
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => {
                          setAddressTouched(true);
                          setAddress(formatted);
                          toast.success(`Alamat "${addr.label}" dipilih`);
                        }}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                          active
                            ? 'border-warung-green bg-warung-green text-white'
                            : 'border-line bg-surface text-warung-ink hover:border-warung-green/50'
                        }`}
                      >
                        <Home className="size-3" /> {addr.label}
                        {addr.isDefault && ' (Utama)'}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="address" className="label text-xs">
                Alamat Lengkap *
              </label>
              <textarea
                id="address"
                rows={2}
                className="input text-sm"
                placeholder="Nama jalan, RT/RW, nomor rumah, patokan…"
                value={address}
                onChange={(e) => {
                  setAddressTouched(true);
                  setAddress(e.target.value);
                }}
              />
            </div>

            {/* Pin Lokasi Opsional untuk Perhitungan Ongkir per Km */}
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-warung-gray">
                  Titik Peta <span className="opacity-75">(opsional, untuk hitung ongkir)</span>
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={handleUseCurrentGps}
                    disabled={locatingGps}
                    className="btn-outline py-1! px-2.5! text-[11px]"
                  >
                    {locatingGps ? <Loader2 className="size-3 animate-spin" /> : <LocateFixed className="size-3" />}
                    GPS Saya
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMap((v) => !v)}
                    className="btn-outline py-1! px-2.5! text-[11px]"
                  >
                    <MapPin className="size-3" /> {showMap ? 'Tutup Peta' : 'Pilih di Peta'}
                  </button>
                </div>
              </div>

              {showMap && settings && (
                <div className="space-y-1.5">
                  <LocationPickerMap
                    storeLat={settings.store_lat}
                    storeLng={settings.store_lng}
                    customerLat={customerLat}
                    customerLng={customerLng}
                    onSelectLocation={(lat, lng) => {
                      setCustomerLat(lat);
                      setCustomerLng(lng);
                    }}
                  />
                  <p className="text-[11px] text-warung-gray">
                    Klik atau geser pin merah ke lokasi rumah Anda.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between rounded-lg bg-surface px-3 py-2 text-xs border border-line">
                <span>
                  Estimasi jarak:{' '}
                  <strong>
                    {customerLat != null ? `${shippingEstimate.distance_km} km` : 'Area sekitar (~1 km)'}
                  </strong>
                </span>
                <span className="font-bold text-brand">
                  {shippingFee === 0 ? 'GRATIS ONGKIR' : formatRupiah(shippingFee)}
                </span>
              </div>

              {!shippingEstimate.allowed && shippingEstimate.reason && (
                <p className="rounded-lg bg-rose-500/15 p-2.5 text-xs font-medium text-rose-600 dark:text-rose-300">
                  {shippingEstimate.reason}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-900 dark:text-emerald-200">
            Pesanan akan disiapkan di <strong>{settings?.store_name || 'Warung Mamah Zihan'}</strong>. Gratis ongkir (Rp 0) dan bisa langsung diambil setelah status pesanan <strong>Siap Diambil</strong>.
          </div>
        )}

        {/* 3. Kode Promo */}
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

          {!appliedPromo && availablePromos.filter((c) => c.discount_value > 0).length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {availablePromos
                .filter((c) => c.discount_value > 0)
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => applyCoupon(c.code)}
                    className="rounded-full border border-warung-green/30 bg-surface px-2.5 py-1 font-mono text-[11px] font-semibold text-brand hover:bg-warung-green hover:text-white"
                  >
                    {c.code}
                  </button>
                ))}
            </div>
          )}
        </div>

        {/* 4. Metode Pembayaran (Transfer SeaBank/Jago, QRIS DANA/GoPay, COD) */}
        <fieldset className="space-y-2.5">
          <legend className="label">Metode Pembayaran</legend>

          {/* Opsi 1: Transfer Bank */}
          <div
            className={`rounded-xl border p-3 transition ${
              payment === 'bank_transfer' ? 'border-warung-green bg-warung-green/5' : 'border-line'
            }`}
          >
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="radio"
                name="payment"
                checked={payment === 'bank_transfer'}
                onChange={() => {
                  setPayment('bank_transfer');
                  if (!['seabank', 'jago'].includes(provider)) setProvider('seabank');
                }}
                className="accent-[#1f5c3f]"
              />
              <div>
                <span className="block text-sm font-semibold">Transfer Bank</span>
                <span className="block text-xs text-warung-gray">SeaBank atau Bank Jago</span>
              </div>
            </label>

            {payment === 'bank_transfer' && (
              <div className="mt-3 space-y-3 border-t border-line pt-3">
                <div className="grid grid-cols-2 gap-2">
                  {(['seabank', 'jago'] as PaymentProvider[]).map((bank) => (
                    <button
                      key={bank}
                      type="button"
                      onClick={() => setProvider(bank)}
                      className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-semibold transition ${
                        provider === bank ? 'border-warung-green bg-surface shadow-xs' : 'border-line opacity-75 hover:opacity-100'
                      }`}
                    >
                      <BankLogo provider={bank} />
                      <span>{bank === 'seabank' ? 'SeaBank' : 'Bank Jago'}</span>
                    </button>
                  ))}
                </div>

                <div className="rounded-xl border border-line bg-surface p-3 text-xs space-y-1.5">
                  <p className="text-warung-gray">
                    Nomor Rekening <strong>{provider === 'seabank' ? 'SeaBank' : 'Bank Jago'}</strong>:
                  </p>
                  {activeAccountNumber ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-base font-bold tracking-wider text-brand">{activeAccountNumber}</span>
                        <button
                          type="button"
                          onClick={() => copyAccountNumber(activeAccountNumber)}
                          className="btn-outline py-1! px-2.5! text-[11px]"
                        >
                          {copiedRek ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                          Salin
                        </button>
                      </div>
                      {activeAccountName && <p className="text-warung-gray">a.n. <strong>{activeAccountName}</strong></p>}
                    </>
                  ) : (
                    <p className="text-amber-600">Nomor rekening belum diatur oleh admin.</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Opsi 2: QRIS (DANA & GoPay) */}
          <div
            className={`rounded-xl border p-3 transition ${
              payment === 'qris' ? 'border-warung-green bg-warung-green/5' : 'border-line'
            }`}
          >
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="radio"
                name="payment"
                checked={payment === 'qris'}
                onChange={() => {
                  setPayment('qris');
                  if (!['dana', 'gopay'].includes(provider)) setProvider('dana');
                }}
                className="accent-[#1f5c3f]"
              />
              <div>
                <span className="block text-sm font-semibold">QRIS E-Wallet</span>
                <span className="block text-xs text-warung-gray">Scan barcode via DANA atau GoPay</span>
              </div>
            </label>

            {payment === 'qris' && (
              <div className="mt-3 space-y-3 border-t border-line pt-3">
                <div className="grid grid-cols-2 gap-2">
                  {(['dana', 'gopay'] as PaymentProvider[]).map((ewallet) => (
                    <button
                      key={ewallet}
                      type="button"
                      onClick={() => setProvider(ewallet)}
                      className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-semibold transition ${
                        provider === ewallet ? 'border-warung-green bg-surface shadow-xs' : 'border-line opacity-75 hover:opacity-100'
                      }`}
                    >
                      <BankLogo provider={ewallet} />
                      <span>{ewallet === 'dana' ? 'DANA' : 'GoPay'}</span>
                    </button>
                  ))}
                </div>

                <div className="flex flex-col items-center rounded-xl border border-line bg-white p-3 text-center text-neutral-900">
                  {activeQrUrl ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={activeQrUrl} alt={`QRIS ${provider}`} className="h-48 w-48 object-contain" />
                      <a
                        href={activeQrUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={`qris-${provider}.png`}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-100"
                      >
                        <Download className="size-3.5" /> Simpan Barcode {provider === 'dana' ? 'DANA' : 'GoPay'}
                      </a>
                    </>
                  ) : (
                    <p className="py-6 text-xs text-amber-700">
                      Barcode {provider === 'dana' ? 'DANA' : 'GoPay'} belum diunggah oleh admin.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Upload Bukti Pembayaran (Muncul untuk Transfer & QRIS) */}
          {(payment === 'bank_transfer' || payment === 'qris') && (
            <div className="rounded-xl border border-dashed border-warung-green/50 bg-warung-paper/60 p-3 text-xs space-y-2">
              <p className="font-semibold text-brand">Upload Bukti Pembayaran *</p>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3 py-2.5 font-medium hover:bg-black/5">
                {uploadingProof ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4 text-brand" />}
                <span>{uploadingProof ? 'Mengunggah foto…' : proofUrl ? 'Ganti Foto Bukti Bayar' : 'Pilih Foto / Screenshot Bukti'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingProof}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadProof(file);
                  }}
                />
              </label>
              {proofUrl && (
                <div className="overflow-hidden rounded-lg border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={proofUrl} alt="Bukti pembayaran" className="h-32 w-full object-cover" />
                </div>
              )}
            </div>
          )}

          {/* Opsi 3: COD */}
          <div
            className={`rounded-xl border p-3 transition ${
              !shippingEstimate.cod_allowed
                ? 'cursor-not-allowed border-line opacity-50'
                : payment === 'cod'
                  ? 'border-warung-green bg-warung-green/5'
                  : 'border-line'
            }`}
          >
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="radio"
                name="payment"
                disabled={!shippingEstimate.cod_allowed}
                checked={payment === 'cod'}
                onChange={() => setPayment('cod')}
                className="mt-1 accent-[#1f5c3f]"
              />
              <div>
                <span className="block text-sm font-semibold">COD (Bayar di Tempat)</span>
                <span className="block text-xs text-warung-gray">
                  {shippingEstimate.cod_allowed
                    ? 'Bayar tunai langsung saat barang sampai / diambil'
                    : `Tidak tersedia (maks. ${settings?.cod_max_km ?? 3} km & maks. ${formatRupiah(settings?.cod_max_amount ?? 300000)})`}
                </span>
              </div>
            </label>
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
          <div className="flex justify-between text-warung-gray">
            <span>Ongkos Kirim</span>
            <span>{shippingFee === 0 ? 'Gratis' : formatRupiah(shippingFee)}</span>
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

        <button onClick={handleCheckout} disabled={submitting || !shippingEstimate.allowed} className="btn-primary w-full py-3!">
          {submitting && <Loader2 className="size-4 animate-spin" />}
          Checkout Sekarang
        </button>
      </aside>
    </div>
  );
}