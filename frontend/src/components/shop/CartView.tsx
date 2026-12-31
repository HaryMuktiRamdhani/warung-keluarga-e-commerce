'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowRight,
  Banknote,
  Building2,
  Check,
  ChevronDown,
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
  QrCode,
  ReceiptText,
  ShieldCheck,
  ShoppingBag,
  ShoppingBasket,
  Store,
  Tag,
  Trash2,
  Truck,
  Upload,
  Wallet,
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
import type {
  DeliveryMethod,
  Order,
  PaymentMethod,
  PaymentProvider,
  PromoCoupon,
  StoreSettings,
} from '@/lib/types';

type CartStep = 'items' | 'delivery' | 'payment';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const DELIVERY_SLOTS = [
  'Secepatnya (Jam Operasional)',
  'Pagi (08.00 – 11.00 WIB)',
  'Siang (13.00 – 16.00 WIB)',
  'Sore (16.30 – 19.30 WIB)',
];

function BankLogo({ provider }: { provider: PaymentProvider }) {
  if (provider === 'seabank') {
    return (
      <span className="inline-flex h-7 w-13 shrink-0 items-center justify-center rounded-lg bg-[#FF5722] px-1.5 text-[10px] font-extrabold tracking-tight text-white">
        SeaBank
      </span>
    );
  }
  if (provider === 'jago') {
    return (
      <span className="inline-flex h-7 w-13 shrink-0 items-center justify-center rounded-lg bg-[#F59E0B] px-1.5 text-[11px] font-extrabold text-neutral-950">
        Jago
      </span>
    );
  }
  if (provider === 'dana') {
    return (
      <span className="inline-flex h-7 w-13 shrink-0 items-center justify-center rounded-lg bg-[#118EEA] px-1.5 text-[11px] font-extrabold text-white">
        DANA
      </span>
    );
  }
  return (
    <span className="inline-flex h-7 w-13 shrink-0 items-center justify-center rounded-lg bg-[#00AED6] px-1.5 text-[10px] font-extrabold text-white">
      GoPay
    </span>
  );
}

function formatSavedAddress(addr: SavedAddress) {
  return addr.note ? `${addr.address} (Patokan: ${addr.note})` : addr.address;
}

function Section({
  title, summary, icon: Icon, open, done, onOpen, children,
}: {
  title: string; summary: string; icon: typeof Truck; open: boolean; done: boolean;
  onOpen: () => void; children: React.ReactNode;
}) {
  return (
    <section className={`overflow-hidden rounded-2xl border bg-white transition-colors dark:bg-[#141B22] ${open ? 'border-[#F5C242]' : 'border-black/[0.08] dark:border-white/[0.08]'}`}>
      <h2>
        <button type="button" onClick={onOpen} aria-expanded={open} className="flex w-full cursor-pointer items-center gap-3 p-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#F5C242]">
          <span className={`grid size-10 shrink-0 place-items-center rounded-xl transition-colors ${open ? 'bg-[#F5C242] text-[#141A21]' : done ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300' : 'bg-black/[0.05] text-slate-500 dark:bg-white/[0.07] dark:text-slate-400'}`}>
            {done && !open ? (
              <motion.span initial={{ scale: 0.4 }} animate={{ scale: 1 }}><Check className="size-5" /></motion.span>
            ) : (
              <Icon className="size-5" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-base font-bold text-[#141A21] dark:text-white">{title}</span>
            <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{summary}</span>
          </span>
          <ChevronDown className={`size-5 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: EASE_OUT }} className="overflow-hidden">
            <div className="border-t border-black/[0.06] p-4 dark:border-white/[0.08]">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export function CartView() {
  const { items, loading, total, setQuantity, removeItem, refresh, clearLocal } = useCart();
  const { profile, user } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const mountedRef = useRef(true);

  const [step, setStep] = useState<CartStep>('items');
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('delivery');
  const [deliverySlot, setDeliverySlot] = useState(DELIVERY_SLOTS[0]);
  const [address, setAddress] = useState('');
  const [addressTouched, setAddressTouched] = useState(false);

  // Alamat tersimpan dari halaman /pengaturan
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
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    title: string;
    discount_amount: number;
  } | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Muat preferensi pengguna & alamat tersimpan dari /pengaturan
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
    let active = true;
    refresh();
    apiFetch<PromoCoupon[]>('/api/promos')
      .then((res) => {
        if (active) setAvailablePromos(Array.isArray(res) ? res : []);
      })
      .catch(() => {
        if (active) setAvailablePromos([]);
      });
    apiFetch<StoreSettings>('/api/store-settings')
      .then((res) => {
        if (active) setSettings(res);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [refresh]);

  // Hitung ulang estimasi ongkir tiap kali metode kirim, pin lokasi, atau subtotal berubah
  useEffect(() => {
    let active = true;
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
        if (!active) return;
        setShippingEstimate(res);
        if (!res.cod_allowed && payment === 'cod') {
          setPayment('bank_transfer');
          setProvider('seabank');
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [deliveryMethod, customerLat, customerLng, total, payment]);

  // Hitung ulang kupon jika subtotal berubah
  useEffect(() => {
    if (!appliedPromo || total <= 0) return;
    let active = true;
    apiFetch<{ code: string; title: string; discount_amount: number }>('/api/promos/validate', {
      method: 'POST',
      body: JSON.stringify({ code: appliedPromo.code, subtotal: total }),
    })
      .then((res) => {
        if (active) setAppliedPromo(res);
      })
      .catch(() => {
        if (active) setAppliedPromo(null);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total]);

  const totalQty = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items],
  );

  const usablePromos = useMemo(
    () => availablePromos.filter((c) => c.discount_value > 0),
    [availablePromos],
  );

  const shippingFee = deliveryMethod === 'pickup' ? 0 : shippingEstimate.shipping_fee;
  const finalTotal = Math.max(0, total - (appliedPromo?.discount_amount ?? 0) + shippingFee);

  function handleUseCurrentGps() {
    if (!navigator.geolocation) {
      toast.error('Browser Anda tidak mendukung GPS');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!mountedRef.current) return;
        setCustomerLat(Number(pos.coords.latitude.toFixed(6)));
        setCustomerLng(Number(pos.coords.longitude.toFixed(6)));
        setShowMap(true);
        setLocatingGps(false);
        toast.success('Titik lokasi Anda berhasil ditemukan');
      },
      () => {
        if (!mountedRef.current) return;
        setLocatingGps(false);
        toast.error(
          'Gagal membaca GPS. Pastikan izin lokasi diaktifkan atau pilih titik di peta.',
        );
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
      const { error } = await supabase.storage
        .from('payment-proofs')
        .upload(filePath, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from('payment-proofs').getPublicUrl(filePath);
      if (!mountedRef.current) return;
      setProofUrl(data.publicUrl);
      toast.success('Bukti pembayaran berhasil diunggah!');
    } catch (e: unknown) {
      if (mountedRef.current) {
        toast.error(e instanceof Error ? e.message : 'Gagal mengunggah bukti pembayaran');
      }
    } finally {
      if (mountedRef.current) setUploadingProof(false);
    }
  }

  async function applyCoupon(targetCode?: string) {
    const codeToUse = (targetCode ?? promoInput).trim().toUpperCase();
    if (!codeToUse) return;
    setCheckingPromo(true);
    try {
      const res = await apiFetch<{ code: string; title: string; discount_amount: number }>(
        '/api/promos/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code: codeToUse, subtotal: total }),
        },
      );
      if (!mountedRef.current) return;
      setAppliedPromo(res);
      setPromoInput(res.code);
      toast.success(`Kupon ${res.code} berhasil diterapkan!`);
    } catch (e) {
      if (mountedRef.current) toast.error(errorMessage(e));
    } finally {
      if (mountedRef.current) setCheckingPromo(false);
    }
  }

  async function copyAccountNumber(num: string) {
    try {
      await navigator.clipboard.writeText(num);
      setCopiedRek(true);
      toast.success('Nomor rekening disalin!');
      setTimeout(() => {
        if (mountedRef.current) setCopiedRek(false);
      }, 2000);
    } catch {
      toast.error('Gagal menyalin nomor rekening. Salin secara manual.');
    }
  }

  async function handleCheckout() {
    if (deliveryMethod === 'delivery') {
      if (!shippingEstimate.allowed) {
        setStep('delivery');
        toast.error(shippingEstimate.reason || 'Lokasi berada di luar jangkauan pengantaran');
        return;
      }
      if (address.trim().length < 10) {
        setStep('delivery');
        toast.error('Alamat pengiriman minimal 10 karakter');
        return;
      }
    }
    if ((payment === 'bank_transfer' || payment === 'qris') && !proofUrl) {
      setStep('payment');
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
          shipping_address:
            deliveryMethod === 'pickup' ? 'Ambil langsung di Warung' : address.trim(),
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
      if (mountedRef.current) setSubmitting(false);
    }
  }

  if (loading && items.length === 0) {
    return (
      <div className="grid min-h-[320px] place-items-center rounded-3xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
        <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
          <Loader2 className="size-7 animate-spin text-[#B8890D] dark:text-[#F5C242]" />
          <span className="text-sm font-medium">Memuat keranjang…</span>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <MotionConfig reducedMotion="user">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: EASE_OUT }}
          className="mx-auto mt-6 flex max-w-md flex-col items-center rounded-3xl border border-black/[0.07] bg-white px-6 py-14 text-center dark:border-white/[0.08] dark:bg-[#141B22]"
        >
          <div className="flex size-14 items-center justify-center rounded-2xl bg-[#F7F8FA] text-slate-400 dark:bg-[#171F28] dark:text-slate-500">
            <ShoppingBag className="size-6" />
          </div>
          <h2 className="mt-4 font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white">
            Keranjang Anda masih kosong
          </h2>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Yuk, pilih sembako, makanan, minuman, atau BBM eceran terlebih dahulu.
          </p>
          <Link
            href="/produk"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#F5C242] px-6 py-2.5 text-sm font-bold text-[#141A21] transition hover:bg-[#E8B32E]"
          >
            Mulai Belanja
            <ArrowRight className="size-4" />
          </Link>
        </motion.div>
      </MotionConfig>
    );
  }

  const activeAccountNumber =
    provider === 'seabank' ? settings?.seabank_account_number : settings?.jago_account_number;
  const activeAccountName =
    provider === 'seabank' ? settings?.seabank_account_name : settings?.jago_account_name;
  const activeQrUrl = provider === 'dana' ? settings?.dana_qr_url : settings?.gopay_qr_url;

  const deliveryDone = deliveryMethod === 'pickup' || (address.trim().length >= 10 && shippingEstimate.allowed);
  const paymentDone = payment === 'cod' || Boolean(proofUrl);
  const providerName = { seabank: 'SeaBank', jago: 'Bank Jago', dana: 'DANA', gopay: 'GoPay' }[provider as 'seabank' | 'jago' | 'dana' | 'gopay'];
  const cta =
    step === 'items'
      ? { label: 'Lanjut ke pengiriman', run: () => setStep('delivery') }
      : step === 'delivery'
        ? { label: 'Lanjut ke pembayaran', run: () => setStep('payment') }
        : { label: 'Buat pesanan', run: () => void handleCheckout() };
  const ctaDisabled = step === 'payment' && (submitting || !shippingEstimate.allowed);

  const ctaButton = (extra: string) => (
    <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={cta.run} disabled={ctaDisabled} className={`group flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F5C242] text-sm font-bold text-[#141A21] transition-colors hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-55 ${extra}`}>
      {submitting && <Loader2 className="size-4 animate-spin" />}
      {cta.label}
      <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
    </motion.button>
  );

  const qtyButton = 'grid size-9 cursor-pointer place-items-center rounded-lg transition active:scale-90 disabled:cursor-not-allowed disabled:opacity-35';

  return (
    <MotionConfig reducedMotion="user">
      <div className="grid items-start gap-4 lg:grid-cols-12 lg:gap-6">
        <div className="min-w-0 space-y-3 lg:col-span-7 xl:col-span-8">
          <Section title="Barang belanjaan" summary={`${totalQty} barang, ${formatRupiah(total)}`} icon={ShoppingBasket} open={step === 'items'} done={step !== 'items'} onOpen={() => setStep('items')}>
            <ul className={`grid gap-3 ${items.length > 1 ? 'xl:grid-cols-2' : ''}`}>
              <AnimatePresence initial={false}>
                {items.map((item) => {
                  const p = item.product;
                  const max = Number(p.stock) || 0;
                  return (
                    <motion.li key={item.id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.92 }} className="flex gap-3 rounded-xl bg-[#F7F8FA] p-2.5 dark:bg-[#171F28]">
                      <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-lg bg-white p-2">
                        {p.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.image_url} alt={p.name} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-contain" />
                        ) : (
                          <ImageOff className="size-6 text-slate-300" />
                        )}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
                        <div className="flex items-start gap-1">
                          <div className="min-w-0 flex-1">
                            <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-[#141A21] dark:text-white">{p.name}</h3>
                            <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{formatRupiah(p.price)} / {p.unit}</p>
                            {item.quantity >= max && <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">Stok maksimal</p>}
                          </div>
                          <button type="button" onClick={() => removeItem(item.id)} aria-label={`Hapus ${p.name}`} className={`${qtyButton} text-slate-400 hover:bg-rose-500/10 hover:text-rose-500`}>
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <div className="inline-flex items-center rounded-xl border border-black/[0.08] bg-white text-[#141A21] dark:border-white/[0.1] dark:bg-[#0F1419] dark:text-white">
                            <button type="button" onClick={() => setQuantity(item.id, item.quantity - 1)} disabled={item.quantity <= 1} aria-label={`Kurangi ${p.name}`} className={qtyButton}><Minus className="size-3.5" /></button>
                            <span className="w-7 overflow-hidden text-center text-sm font-bold tabular-nums">
                              <motion.span key={item.quantity} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="block">{item.quantity}</motion.span>
                            </span>
                            <button type="button" onClick={() => setQuantity(item.id, item.quantity + 1)} disabled={item.quantity >= max} aria-label={`Tambah ${p.name}`} className={qtyButton}><Plus className="size-3.5" /></button>
                          </div>
                          <p className="text-sm font-bold tabular-nums text-[#141A21] dark:text-white">{formatRupiah(item.quantity * Number(p.price))}</p>
                        </div>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
            <Link href="/produk" className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-black/[0.15] py-2.5 text-xs font-semibold text-slate-600 transition hover:border-[#F5C242] dark:border-white/[0.15] dark:text-slate-300">
              <Plus className="size-4" /> Tambah produk lain
            </Link>
          </Section>

          <Section title="Pengiriman" summary={deliveryMethod === 'pickup' ? 'Ambil di warung, gratis' : address.trim() || 'Alamat belum diisi'} icon={Truck} open={step === 'delivery'} done={deliveryDone} onOpen={() => setStep('delivery')}>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setDeliveryMethod('delivery')}
                        className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-xs font-semibold transition sm:text-sm ${
                          deliveryMethod === 'delivery'
                            ? 'border-[#F5C242] bg-[#F5C242] text-[#141A21]'
                            : 'border-black/[0.08] bg-[#F7F8FA] text-slate-600 hover:border-black/[0.18] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300'
                        }`}
                      >
                        <Truck className="size-4" />
                        <span>Diantar Kurir</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeliveryMethod('pickup')}
                        className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-xs font-semibold transition sm:text-sm ${
                          deliveryMethod === 'pickup'
                            ? 'border-[#F5C242] bg-[#F5C242] text-[#141A21]'
                            : 'border-black/[0.08] bg-[#F7F8FA] text-slate-600 hover:border-black/[0.18] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300'
                        }`}
                      >
                        <Store className="size-4" />
                        <span>Ambil di Warung</span>
                      </button>
                    </div>

                    {settings && (
                      <p className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <Clock className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" />
                        <span>
                          Jam antar:{' '}
                          <strong className="font-mono font-semibold text-[#141A21] dark:text-slate-200">
                            {settings.delivery_open_hour} – {settings.delivery_close_hour} WIB
                          </strong>
                        </span>
                        {deliveryMethod === 'delivery' && (
                          <span>
                            · Maks. jarak{' '}
                            <strong className="font-mono">{settings.max_delivery_km} km</strong>
                          </span>
                        )}
                      </p>
                    )}

                    <div className="mt-4">
                      {deliveryMethod === 'delivery' ? (
                        <div className="space-y-3 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3.5 dark:border-white/[0.08] dark:bg-[#171F28]">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor="slot"
                                className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                              >
                                Jadwal Antar
                              </label>
                              <select
                                id="slot"
                                value={deliverySlot}
                                onChange={(e) => setDeliverySlot(e.target.value)}
                                className="w-full rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs font-medium text-[#141A21] outline-none transition focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#0F1419] dark:text-white"
                              >
                                {DELIVERY_SLOTS.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex flex-col justify-end">
                              <div className="flex items-center justify-between rounded-xl border border-black/[0.06] bg-white px-3 py-2 text-xs dark:border-white/[0.08] dark:bg-[#0F1419]">
                                <span className="text-slate-500 dark:text-slate-400">
                                  {customerLat != null
                                    ? `${shippingEstimate.distance_km} km`
                                    : 'Estimasi (~1 km)'}
                                </span>
                                <span className="font-mono font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                                  {shippingFee === 0 ? 'GRATIS' : formatRupiah(shippingFee)}
                                </span>
                              </div>
                            </div>
                          </div>

                          {savedAddresses.length > 0 && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                <span>Alamat Tersimpan</span>
                                <Link
                                  href="/pengaturan"
                                  className="text-[#B8890D] hover:underline dark:text-[#F5C242]"
                                >
                                  Kelola
                                </Link>
                              </div>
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
                                          ? 'border-[#141A21] bg-[#141A21] text-white dark:border-white dark:bg-white dark:text-[#141A21]'
                                          : 'border-black/[0.08] bg-white text-slate-600 hover:border-black/[0.2] dark:border-white/[0.08] dark:bg-[#0F1419] dark:text-slate-300'
                                      }`}
                                    >
                                      <Home className="size-3" />
                                      {addr.label}
                                      {addr.isDefault && ' (Utama)'}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div>
                            <label
                              htmlFor="address"
                              className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                            >
                              Alamat Lengkap *
                            </label>
                            <textarea
                              id="address"
                              rows={2}
                              placeholder="Nama jalan, RT/RW, nomor rumah, patokan…"
                              value={address}
                              onChange={(e) => {
                                setAddressTouched(true);
                                setAddress(e.target.value);
                              }}
                              className="w-full resize-none rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-sm text-[#141A21] outline-none transition placeholder:text-slate-400 focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#0F1419] dark:text-white dark:placeholder:text-slate-500"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              Titik peta (opsional untuk hitung ongkir)
                            </span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={handleUseCurrentGps}
                                disabled={locatingGps}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-black/[0.1] bg-white px-3 py-1 text-[11px] font-semibold text-[#141A21] transition hover:border-black/[0.25] disabled:opacity-60 dark:border-white/[0.12] dark:bg-[#0F1419] dark:text-white"
                              >
                                {locatingGps ? (
                                  <Loader2 className="size-3 animate-spin" />
                                ) : (
                                  <LocateFixed className="size-3" />
                                )}
                                GPS Saya
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowMap((v) => !v)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-black/[0.1] bg-white px-3 py-1 text-[11px] font-semibold text-[#141A21] transition hover:border-black/[0.25] dark:border-white/[0.12] dark:bg-[#0F1419] dark:text-white"
                              >
                                <MapPin className="size-3" />
                                {showMap ? 'Tutup Peta' : 'Pilih di Peta'}
                              </button>
                            </div>
                          </div>

                          {showMap && settings && (
                            <div className="space-y-1.5 pt-1">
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
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Klik atau geser pin merah ke lokasi rumah Anda.
                              </p>
                            </div>
                          )}

                          {!shippingEstimate.allowed && shippingEstimate.reason && (
                            <p className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300">
                              {shippingEstimate.reason}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 text-xs text-emerald-900 dark:text-emerald-200">
                          <Store className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <p className="leading-relaxed">
                            Pesanan disiapkan di{' '}
                            <strong>{settings?.store_name || 'Reefite'}</strong>. Gratis ongkir
                            (Rp 0) dan dapat langsung diambil setelah status pesanan{' '}
                            <strong>Siap Diambil</strong>.
                          </p>
                        </div>
                      )}
                    </div>
          </Section>

          <Section title="Pembayaran" summary={payment === 'cod' ? 'Bayar di tempat (COD)' : `${providerName}, ${proofUrl ? 'bukti sudah diunggah' : 'bukti belum diunggah'}`} icon={Wallet} open={step === 'payment'} done={paymentDone} onOpen={() => setStep('payment')}>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { key: 'bank_transfer' as const, label: 'Transfer', icon: Building2, disabled: false },
                          { key: 'qris' as const, label: 'QRIS', icon: QrCode, disabled: false },
                          {
                            key: 'cod' as const,
                            label: 'COD',
                            icon: Banknote,
                            disabled: !shippingEstimate.cod_allowed,
                          },
                        ] as const
                      ).map(({ key, label, icon: Icon, disabled }) => {
                        const active = payment === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              setPayment(key);
                              if (key === 'bank_transfer' && !['seabank', 'jago'].includes(provider)) {
                                setProvider('seabank');
                              }
                              if (key === 'qris' && !['dana', 'gopay'].includes(provider)) {
                                setProvider('dana');
                              }
                            }}
                            className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border py-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 sm:flex-row sm:gap-2 sm:text-[13px] ${
                              active
                                ? 'border-[#F5C242] bg-[#F5C242] text-[#141A21]'
                                : 'border-black/[0.08] bg-[#F7F8FA] text-slate-600 hover:border-black/[0.18] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300'
                            }`}
                          >
                            <Icon className="size-4" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-3.5">
                      <AnimatePresence mode="wait" initial={false}>
                        {payment === 'bank_transfer' && (
                          <motion.div
                            key="pay-bank"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.16, ease: EASE_OUT }}
                            className="space-y-3 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3.5 dark:border-white/[0.08] dark:bg-[#171F28]"
                          >
                            <div className="grid grid-cols-2 gap-2">
                              {(['seabank', 'jago'] as PaymentProvider[]).map((bank) => (
                                <button
                                  key={bank}
                                  type="button"
                                  onClick={() => setProvider(bank)}
                                  className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-semibold transition ${
                                    provider === bank
                                      ? 'border-[#F5C242] bg-white text-[#141A21] dark:bg-[#0F1419] dark:text-white'
                                      : 'border-black/[0.06] bg-white/60 text-slate-500 hover:text-[#141A21] dark:border-white/[0.06] dark:bg-[#0F1419]/60 dark:text-slate-400'
                                  }`}
                                >
                                  <BankLogo provider={bank} />
                                  <span>{bank === 'seabank' ? 'SeaBank' : 'Bank Jago'}</span>
                                </button>
                              ))}
                            </div>

                            <div className="rounded-xl border border-black/[0.06] bg-white p-3 text-xs dark:border-white/[0.08] dark:bg-[#0F1419]">
                              <p className="text-slate-500 dark:text-slate-400">
                                Nomor Rekening{' '}
                                <strong className="text-[#141A21] dark:text-white">
                                  {provider === 'seabank' ? 'SeaBank' : 'Bank Jago'}
                                </strong>
                              </p>
                              {activeAccountNumber ? (
                                <>
                                  <div className="mt-1.5 flex items-center justify-between gap-2">
                                    <span className="font-mono text-base font-bold tracking-wider text-[#B8890D] dark:text-[#F5C242]">
                                      {activeAccountNumber}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => void copyAccountNumber(activeAccountNumber)}
                                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-black/[0.1] px-3 py-1 text-[11px] font-semibold text-[#141A21] transition hover:bg-black/[0.04] dark:border-white/[0.14] dark:text-white dark:hover:bg-white/[0.08]"
                                    >
                                      {copiedRek ? (
                                        <Check className="size-3.5 text-emerald-600" />
                                      ) : (
                                        <Copy className="size-3.5" />
                                      )}
                                      {copiedRek ? 'Disalin' : 'Salin'}
                                    </button>
                                  </div>
                                  {activeAccountName && (
                                    <p className="mt-1 text-slate-500 dark:text-slate-400">
                                      a.n.{' '}
                                      <strong className="text-[#141A21] dark:text-slate-200">
                                        {activeAccountName}
                                      </strong>
                                    </p>
                                  )}
                                </>
                              ) : (
                                <p className="mt-1 text-amber-600 dark:text-amber-400">
                                  Nomor rekening belum diatur oleh admin.
                                </p>
                              )}
                            </div>
                          </motion.div>
                        )}

                        {payment === 'qris' && (
                          <motion.div
                            key="pay-qris"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.16, ease: EASE_OUT }}
                            className="space-y-3 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3.5 dark:border-white/[0.08] dark:bg-[#171F28]"
                          >
                            <div className="grid grid-cols-2 gap-2">
                              {(['dana', 'gopay'] as PaymentProvider[]).map((ewallet) => (
                                <button
                                  key={ewallet}
                                  type="button"
                                  onClick={() => setProvider(ewallet)}
                                  className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-semibold transition ${
                                    provider === ewallet
                                      ? 'border-[#F5C242] bg-white text-[#141A21] dark:bg-[#0F1419] dark:text-white'
                                      : 'border-black/[0.06] bg-white/60 text-slate-500 hover:text-[#141A21] dark:border-white/[0.06] dark:bg-[#0F1419]/60 dark:text-slate-400'
                                  }`}
                                >
                                  <BankLogo provider={ewallet} />
                                  <span>{ewallet === 'dana' ? 'DANA' : 'GoPay'}</span>
                                </button>
                              ))}
                            </div>

                            <div className="flex flex-col items-center rounded-xl border border-black/[0.06] bg-white p-3.5 text-center text-neutral-900">
                              {activeQrUrl ? (
                                <>
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={activeQrUrl}
                                    alt={`QRIS ${provider}`}
                                    className="h-44 w-44 object-contain"
                                  />
                                  <a
                                    href={activeQrUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    download={`qris-${provider}.png`}
                                    className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-neutral-300 px-3.5 py-1.5 text-xs font-semibold text-neutral-800 transition hover:bg-neutral-100"
                                  >
                                    <Download className="size-3.5" />
                                    Simpan Barcode {provider === 'dana' ? 'DANA' : 'GoPay'}
                                  </a>
                                </>
                              ) : (
                                <p className="py-5 text-xs text-amber-700">
                                  Barcode {provider === 'dana' ? 'DANA' : 'GoPay'} belum diunggah
                                  oleh admin.
                                </p>
                              )}
                            </div>
                          </motion.div>
                        )}

                        {payment === 'cod' && (
                          <motion.div
                            key="pay-cod"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.16, ease: EASE_OUT }}
                            className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3.5 text-xs text-slate-600 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300"
                          >
                            {shippingEstimate.cod_allowed ? (
                              <p className="leading-relaxed">
                                Bayar tunai langsung saat pesanan sampai atau ketika diambil di
                                warung. Siapkan uang pas bila memungkinkan.
                              </p>
                            ) : (
                              <p className="text-rose-600 dark:text-rose-400">
                                COD tidak tersedia (maks. {settings?.cod_max_km ?? 3} km & maks.{' '}
                                {formatRupiah(settings?.cod_max_amount ?? 300000)}).
                              </p>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Upload Bukti Pembayaran (Hanya untuk Transfer & QRIS) */}
                    {(payment === 'bank_transfer' || payment === 'qris') && (
                      <div className="mt-3.5 space-y-2 rounded-2xl border border-dashed border-[#B8890D]/40 bg-[#FBF7EB]/60 p-3.5 text-xs dark:border-[#F5C242]/35 dark:bg-[#1A2018]/60">
                        <p className="font-semibold text-[#141A21] dark:text-white">
                          Upload Bukti Pembayaran *
                        </p>
                        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-black/[0.08] bg-white px-3 py-2.5 font-semibold text-[#141A21] transition hover:bg-black/[0.03] dark:border-white/[0.1] dark:bg-[#0F1419] dark:text-white dark:hover:bg-white/[0.05]">
                          {uploadingProof ? (
                            <Loader2 className="size-4 animate-spin text-[#B8890D] dark:text-[#F5C242]" />
                          ) : (
                            <Upload className="size-4 text-[#B8890D] dark:text-[#F5C242]" />
                          )}
                          <span>
                            {uploadingProof
                              ? 'Mengunggah foto…'
                              : proofUrl
                                ? 'Ganti Foto Bukti Bayar'
                                : 'Pilih Foto / Screenshot Bukti'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingProof}
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handleUploadProof(file);
                            }}
                          />
                        </label>
                        {proofUrl && (
                          <div className="overflow-hidden rounded-xl border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#0F1419]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={proofUrl}
                              alt="Bukti pembayaran"
                              className="h-32 w-full object-contain p-1"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Catatan Pesanan */}
                    <div className="mt-4">
                      <label
                        htmlFor="notes"
                        className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                      >
                        Catatan{' '}
                        <span className="font-normal normal-case opacity-80">(opsional)</span>
                      </label>
                      <input
                        id="notes"
                        maxLength={500}
                        placeholder="Contoh: titip di teras rumah, jangan pakai plastik…"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full rounded-xl border border-black/[0.08] bg-[#F7F8FA] px-3 py-2 text-sm text-[#141A21] outline-none transition placeholder:text-slate-400 focus:border-[#F5C242] focus:bg-white dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-[#0F1419]"
                      />
                    </div>
          </Section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:col-span-5 xl:col-span-4">
          <div className="space-y-4 rounded-t-2xl bg-white p-4 dark:bg-[#171F28] sm:p-5">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#141A21] dark:text-white">
              <ReceiptText className="size-5 text-[#B8890D] dark:text-[#F5C242]" /> Struk belanja
            </h2>
            <ul className="max-h-32 space-y-1 overflow-y-auto font-mono text-xs text-slate-600 dark:text-slate-300">
              {items.map((item) => (
                <li key={item.id} className="flex justify-between gap-3">
                  <span className="truncate">{item.quantity}x {item.product.name}</span>
                  <span className="shrink-0 tabular-nums">{formatRupiah(item.quantity * Number(item.product.price))}</span>
                </li>
              ))}
            </ul>
            {/* Kode Promo */}
            <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3 dark:border-white/[0.08] dark:bg-[#171F28]">
              <label
                htmlFor="promo"
                className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#B8890D] dark:text-[#F5C242]"
              >
                <Tag className="size-3.5" />
                Kode Promo / Voucher
              </label>
              {appliedPromo ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
                  <div>
                    <p className="font-mono font-bold">{appliedPromo.code}</p>
                    <p>Hemat {formatRupiah(appliedPromo.discount_amount)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedPromo(null);
                      setPromoInput('');
                    }}
                    aria-label="Hapus kupon"
                    className="cursor-pointer rounded-full p-1 hover:bg-black/10"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    id="promo"
                    placeholder="Masukkan kode…"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    className="w-full min-w-0 rounded-xl border border-black/[0.08] bg-white px-3 py-2 font-mono text-xs uppercase text-[#141A21] outline-none transition focus:border-[#F5C242] dark:border-white/[0.08] dark:bg-[#0F1419] dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void applyCoupon()}
                    disabled={checkingPromo || !promoInput.trim()}
                    className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-black/[0.04] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.14] dark:bg-[#0F1419] dark:text-white dark:hover:bg-white/[0.08]"
                  >
                    {checkingPromo ? <Loader2 className="size-3.5 animate-spin" /> : 'Pakai'}
                  </button>
                </div>
              )}

              {!appliedPromo && usablePromos.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {usablePromos.slice(0, 4).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => void applyCoupon(c.code)}
                      className="cursor-pointer rounded-full border border-[#B8890D]/30 bg-white px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#B8890D] transition hover:bg-[#F5C242] hover:text-[#141A21] dark:border-[#F5C242]/30 dark:bg-[#0F1419] dark:text-[#F5C242]"
                    >
                      {c.code}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {/* Rincian Angka */}
            <div className="space-y-2 border-t border-dashed border-black/[0.1] pt-3.5 text-sm dark:border-white/[0.12]">
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Subtotal ({totalQty} barang)</span>
                <span className="font-mono font-medium tabular-nums text-[#141A21] dark:text-slate-200">
                  {formatRupiah(total)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Ongkos Kirim</span>
                <span className="font-mono font-medium tabular-nums text-[#141A21] dark:text-slate-200">
                  {shippingFee === 0 ? 'Gratis' : formatRupiah(shippingFee)}
                </span>
              </div>
              {appliedPromo && (
                <div className="flex justify-between text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <span>Diskon ({appliedPromo.code})</span>
                  <span className="font-mono tabular-nums">
                    -{formatRupiah(appliedPromo.discount_amount)}
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
                <span className="text-sm font-semibold text-[#141A21] dark:text-white">
                  Total Bayar
                </span>
                <motion.span key={finalTotal} initial={{ scale: 1.12 }} animate={{ scale: 1 }} className="font-mono text-xl font-bold tabular-nums text-[#B8890D] dark:text-[#F5C242]">
                  {formatRupiah(finalTotal)}
                </motion.span>
              </div>
            </div>
            {ctaButton('hidden w-full lg:flex')}
            <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="size-3.5 text-teal-600 dark:text-teal-400" /> Cek lagi pesananmu sebelum dikirim
            </p>
          </div>
          <div aria-hidden="true" className="h-3 bg-white [mask:conic-gradient(from_-45deg_at_bottom,#0000,#000_1deg_89deg,#0000_90deg)_50%/16px_100%] dark:bg-[#171F28]" />
        </aside>

        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-black/[0.08] bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] dark:border-white/[0.1] dark:bg-[#0F1419] lg:hidden">
          <div className="mx-auto flex max-w-lg items-center gap-3">
            <div className="min-w-0 shrink-0">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Total bayar</p>
              <motion.p key={finalTotal} initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="text-base font-bold tabular-nums text-[#141A21] dark:text-white">{formatRupiah(finalTotal)}</motion.p>
            </div>
            {ctaButton('min-w-0 flex-1 px-3')}
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}