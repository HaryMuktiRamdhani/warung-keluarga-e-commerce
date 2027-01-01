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
  ShoppingBag,
  ShoppingBasket,
  ShoppingCart,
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

// Logo resmi: simpan di public/payments/<provider>.png
function BankLogo({ provider }: { provider: PaymentProvider }) {
  const [failed, setFailed] = useState(false);
  const color = { seabank: 'bg-[#FF5722]', jago: 'bg-[#F59E0B]', dana: 'bg-[#118EEA]', gopay: 'bg-[#00AED6]' };
  return (
    <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-white ring-1 ring-black/10">
      {failed ? (
        <span className={`grid size-full place-items-center text-[11px] font-bold uppercase text-white ${color[provider as keyof typeof color]}`}>{provider.slice(0, 2)}</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/payments/${provider}.png`} alt="" onError={() => setFailed(true)} className="size-full object-contain p-1" />
      )}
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
  const mountedRef = useRef(true);
  const viewerRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [ordered, setOrdered] = useState(false);
  const [preview, setPreview] = useState<{ src: string; alt: string; canSave: boolean } | null>(null);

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
            deliveryMethod === 'pickup' ? 'Ambil langsung di Toko' : address.trim(),
          customer_lat: deliveryMethod === 'delivery' ? customerLat : null,
          customer_lng: deliveryMethod === 'delivery' ? customerLng : null,
          payment_method: payment,
          payment_provider: payment === 'cod' ? null : provider,
          payment_proof_url: payment === 'cod' ? null : proofUrl,
          notes: notes.trim() || null,
          promo_code: appliedPromo?.code ?? null,
        }),
      });
      setOrdered(true);
      await new Promise((resolve) => setTimeout(resolve, 900));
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
  const itemCount = items.reduce((n, item) => n + item.quantity, 0);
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

  // Unduh lewat blob: atribut download diabaikan browser untuk URL beda domain.
  async function downloadImage(src: string, name: string) {
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error('unduh gagal');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const ext = (blob.type.split('/')[1] || 'png').split('+')[0].replace('jpeg', 'jpg');
      link.href = url;
      link.download = `${name.replace(/\s+/g, '-')}.${ext}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('Gagal mengunduh gambar. Coba lagi.');
    }
  }

  function openPreview(src: string, alt: string, canSave = false) {
    setPreview({ src, alt, canSave });
    viewerRef.current?.showModal();
  }

  const radio = (on: boolean) => (
    <span aria-hidden="true" className={`size-4 shrink-0 rounded-full border-2 transition-all ${on ? 'border-[5px] border-teal-500' : 'border-slate-300 dark:border-slate-600'}`} />
  );

  const providerRow = (key: PaymentProvider, label: string) => (
    <button type="button" key={key} onClick={() => setProvider(key)} aria-pressed={provider === key} className={`flex w-full cursor-pointer items-center gap-3 rounded-xl p-2.5 text-left text-sm font-semibold transition ${provider === key ? 'bg-white dark:bg-[#0F1419]' : 'hover:bg-white/60 dark:hover:bg-white/5'}`}>
      <BankLogo provider={key} />
      <span className="flex-1">{label}</span>
      {radio(provider === key)}
    </button>
  );

  const tabs = [
    { key: 'items' as const, label: 'Keranjang', icon: ShoppingBasket, done: true },
    { key: 'delivery' as const, label: 'Pengiriman', icon: Truck, done: deliveryDone },
    { key: 'payment' as const, label: 'Pembayaran', icon: Wallet, done: paymentDone },
  ];

  const zigzag = (deg: number, at: string) => {
    const mask = `conic-gradient(from ${deg}deg at ${at},#0000,#000 1deg 89deg,#0000 90deg) 50%/14px 100%`;
    return <div aria-hidden="true" className="h-2.5 bg-white dark:bg-[#171F28]" style={{ mask, WebkitMask: mask }} />;
  };
  const dash = <div className="my-2.5 border-t border-dashed border-neutral-400 dark:border-neutral-600" />;
  const row = (label: string, value: string, extra = '') => (
    <div className={`flex justify-between gap-3 ${extra}`}><span>{label}</span><span className="tabular-nums">{value}</span></div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="-mb-28 grid gap-4 lg:mb-0 lg:grid-cols-12 lg:gap-6">
        <div ref={panelRef} className="relative order-2 min-w-0 scroll-mt-24 lg:order-none lg:col-span-7 xl:col-span-8">
          <div className="flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-[#141B22] lg:absolute lg:inset-0">
            <nav aria-label="Langkah checkout" className="grid shrink-0 grid-cols-3 gap-1 p-2">
              {tabs.map(({ key, label, icon: Icon, done }) => (
                <button key={key} type="button" onClick={() => setStep(key)} aria-current={step === key ? 'step' : undefined} className={`relative min-w-0 cursor-pointer rounded-xl px-2 py-2.5 ${step === key ? 'text-[#141A21]' : 'text-slate-500 dark:text-slate-400'}`}>
                  {step === key && <motion.span layoutId="step-bg" className="absolute inset-0 rounded-xl bg-[#F5C242]" />}
                  <span className="relative flex flex-col items-center gap-1 sm:flex-row sm:justify-center sm:gap-2.5">
                    {(key === 'items' ? step !== 'items' : key === 'delivery' ? step === 'payment' && done : ordered) ? <Check className={`size-5 shrink-0 ${step === key ? '' : 'text-teal-500'}`} /> : <Icon className="size-5 shrink-0" />}
                    <span className="text-xs font-bold sm:text-sm">{label}</span>
                  </span>
                </button>
              ))}
            </nav>

            <motion.div key={step} data-lenis-prevent initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} className="max-h-[26rem] min-h-0 flex-none touch-pan-y overflow-y-auto p-2 text-[#141A21] dark:text-white lg:max-h-none lg:flex-1 lg:overscroll-contain lg:p-4">
              {step === 'items' && (
                <>
            <ul className={`grid gap-3 ${items.length > 1 ? 'xl:grid-cols-2' : ''}`}>
              <AnimatePresence initial={false}>
                {items.map((item) => {
                  const p = item.product;
                  const max = Number(p.stock) || 0;
                  return (
                    <motion.li key={item.id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.92 }} className="flex gap-3 rounded-xl bg-[#F7F8FA] p-2.5 dark:bg-[#171F28]">
                      <div className="grid size-20 shrink-0 sm:size-24 place-items-center overflow-hidden rounded-lg bg-white p-2">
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
                  <Link href="/produk" className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-[#F7F8FA] py-2.5 text-xs font-semibold text-slate-600 dark:bg-[#171F28] dark:text-slate-300">
                    <Plus className="size-4" /> Tambah produk lain
                  </Link>
                </>
              )}

              {step === 'delivery' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F7F8FA] p-1 dark:bg-[#0F1419] sm:w-80">
                    {([['delivery', 'Diantar kurir', Truck], ['pickup', 'Ambil di toko', Store]] as const).map(([key, label, Icon]) => (
                      <button key={key} type="button" onClick={() => setDeliveryMethod(key)} aria-pressed={deliveryMethod === key} className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${deliveryMethod === key ? 'bg-[#F5C242] text-[#141A21]' : 'text-slate-500 dark:text-slate-400'}`}>
                        <Icon className="size-4" /> {label}
                      </button>
                    ))}
                  </div>
                  {settings && (
                    <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <Clock className="size-3.5" /> Jam antar {settings.delivery_open_hour} – {settings.delivery_close_hour} WIB, maks. {settings.max_delivery_km} km
                    </p>
                  )}
                  {deliveryMethod === 'delivery' ? (
                    <div className={`grid gap-4 ${showMap ? 'md:grid-cols-[minmax(0,1fr)_15rem]' : ''}`}>
                      <div className="min-w-0 space-y-3">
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
                                className="w-full rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs font-medium text-[#141A21] outline-none transition focus:border-teal-500 dark:border-white/[0.08] dark:bg-[#0F1419] dark:text-white"
                              >
                                {DELIVERY_SLOTS.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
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
                              className="w-full resize-none rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-sm text-[#141A21] outline-none transition placeholder:text-slate-400 focus:border-teal-500 dark:border-white/[0.08] dark:bg-[#0F1419] dark:text-white dark:placeholder:text-slate-500"
                            />
                          </div>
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
                        <div className="flex justify-between rounded-xl bg-[#F7F8FA] px-3 py-2 text-xs dark:bg-[#171F28]">
                          <span>Ongkir {customerLat != null ? `(${shippingEstimate.distance_km} km)` : '(estimasi)'}</span>
                          <strong className="tabular-nums">{shippingFee === 0 ? 'Gratis' : formatRupiah(shippingFee)}</strong>
                        </div>
                        {!shippingEstimate.allowed && shippingEstimate.reason && (
                          <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">{shippingEstimate.reason}</p>
                        )}
                      </div>
                      {showMap && settings && (
                        <div className="mx-auto w-full max-w-60 space-y-1.5">
                          <div className="isolate aspect-square w-full overflow-hidden rounded-xl [&>*]:!h-full [&_.leaflet-container]:!h-full">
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
                          </div>
                          <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">Klik atau geser pin ke rumahmu</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="flex gap-2.5 rounded-xl bg-teal-500/10 p-3 text-xs leading-relaxed">
                      <Store className="size-4 shrink-0 text-teal-600 dark:text-teal-400" />
                      Ambil pesananmu di {settings?.store_name || 'Reefite'} setelah statusnya Siap Diambil. Bebas ongkir.
                    </p>
                  )}
                </div>
              )}

              {step === 'payment' && (
                <div className="space-y-2">
                  {([
                    ['bank_transfer', 'Transfer bank', 'SeaBank atau Bank Jago', Building2],
                    ['qris', 'QRIS', 'Scan pakai DANA atau GoPay', QrCode],
                    ['cod', 'Bayar di tempat (COD)', shippingEstimate.cod_allowed ? 'Tunai saat pesanan diterima' : `Maks. ${settings?.cod_max_km ?? 3} km dan ${formatRupiah(settings?.cod_max_amount ?? 300000)}`, Banknote],
                  ] as const).map(([key, label, desc, Icon]) => (
                    <div key={key} className="rounded-xl bg-[#F7F8FA] dark:bg-[#171F28]">
                      <button
                        type="button"
                        disabled={key === 'cod' && !shippingEstimate.cod_allowed}
                        aria-expanded={payment === key}
                        onClick={() => {
                          setPayment(key);
                          if (key === 'bank_transfer' && !['seabank', 'jago'].includes(provider)) setProvider('seabank');
                          if (key === 'qris' && !['dana', 'gopay'].includes(provider)) setProvider('dana');
                        }}
                        className="flex w-full cursor-pointer items-center gap-3 p-3 text-left disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Icon className="size-5 shrink-0" />
                        <span className="flex-1">
                          <span className="block text-sm font-bold">{label}</span>
                          <span className="block text-xs text-slate-500 dark:text-slate-400">{desc}</span>
                        </span>
                        {radio(payment === key)}
                      </button>

                      {payment === key && key === 'bank_transfer' && (
                        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="space-y-1 px-2 pb-2">
                          {providerRow('seabank', 'SeaBank')}
                          {providerRow('jago', 'Bank Jago')}
                          {activeAccountNumber ? (
                            <div className="flex items-center gap-2 px-2.5 pt-1">
                              <div className="min-w-0 flex-1">
                                <p className="font-mono text-sm font-bold tracking-wide">{activeAccountNumber}</p>
                                {activeAccountName && <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">a.n. {activeAccountName}</p>}
                              </div>
                              <button type="button" onClick={() => void copyAccountNumber(activeAccountNumber)} className="flex cursor-pointer items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold dark:bg-[#0F1419]">
                                {copiedRek ? <Check className="size-3.5 text-teal-500" /> : <Copy className="size-3.5" />}
                                {copiedRek ? 'Disalin' : 'Salin'}
                              </button>
                            </div>
                          ) : (
                            <p className="px-2.5 text-xs text-amber-600">Nomor rekening belum diatur admin.</p>
                          )}
                        </motion.div>
                      )}

                      {payment === key && key === 'qris' && (
                        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center gap-3 px-2 pb-3 sm:flex-row">
                          <div className="w-full flex-1 space-y-1">
                            {providerRow('dana', 'DANA')}
                            {providerRow('gopay', 'GoPay')}
                          </div>
                          {activeQrUrl ? (
                            <button type="button" onClick={() => openPreview(activeQrUrl, `QRIS ${providerName}`, true)} className="shrink-0 cursor-zoom-in rounded-xl bg-white p-2 text-center text-neutral-800 transition active:scale-95">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={activeQrUrl} alt={`QRIS ${providerName}`} className="aspect-square w-40 object-contain" />
                              <span className="text-[11px] font-semibold">Ketuk untuk perbesar</span>
                            </button>
                          ) : (
                            <p className="grid aspect-square w-40 place-items-center rounded-xl bg-white p-3 text-center text-xs text-amber-700">QRIS belum diunggah admin</p>
                          )}
                        </motion.div>
                      )}
                    </div>
                  ))}

                  {payment !== 'cod' && (
                    <div className="flex items-center gap-3 rounded-xl bg-[#F7F8FA] p-2.5 dark:bg-[#171F28]">
                      {proofUrl && (
                        <button type="button" onClick={() => openPreview(proofUrl, 'Bukti pembayaran')} aria-label="Lihat bukti pembayaran" className="size-14 shrink-0 cursor-zoom-in overflow-hidden rounded-lg bg-white">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={proofUrl} alt="Bukti pembayaran" className="size-full object-cover" />
                        </button>
                      )}
                      <p className="min-w-0 flex-1 text-xs font-semibold">{proofUrl ? 'Bukti terunggah' : 'Bukti pembayaran (wajib)'}</p>
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#141A21] px-3 py-2 text-xs font-semibold text-white dark:bg-white dark:text-[#141A21]">
                        {uploadingProof ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                        {uploadingProof ? 'Mengunggah…' : proofUrl ? 'Ganti' : 'Pilih foto'}
                        <input type="file" accept="image/*" className="sr-only" disabled={uploadingProof} onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadProof(file);
                          e.target.value = '';
                        }} />
                      </label>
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
                        className="w-full rounded-xl border border-black/[0.08] bg-[#F7F8FA] px-3 py-2 text-sm text-[#141A21] outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:bg-white dark:border-white/[0.08] dark:bg-[#171F28] dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-[#0F1419]"
                      />
                    </div>
                </div>
              )}
            </motion.div>
          </div>
        </div>

        <aside className="contents text-[#141A21] dark:text-white lg:col-span-5 lg:flex lg:min-h-[35rem] lg:flex-col lg:gap-3 xl:col-span-4">
          <div className="order-1 mx-2 flex flex-1 flex-col drop-shadow-md lg:order-none lg:mx-0">
            {zigzag(135, 'top')}
            <div className="flex flex-1 flex-col bg-white px-4 py-3 lg:px-5 font-mono text-xs text-neutral-900 dark:bg-[#171F28] dark:text-neutral-100">
              <p className="text-center text-base font-bold tracking-widest">Reefite</p>
              <p className="text-center text-[11px] text-neutral-500 dark:text-neutral-400">{new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</p>
              {dash}
              <ul data-lenis-prevent className="max-h-36 space-y-1.5 overflow-y-auto lg:max-h-32">
                {items.map((item) => (
                  <li key={item.id}>
                    <p className="truncate uppercase">{item.product.name}</p>
                    {row(`${item.quantity} x ${formatRupiah(item.product.price)}`, formatRupiah(item.quantity * Number(item.product.price)), 'text-neutral-600 dark:text-neutral-400')}
                  </li>
                ))}
              </ul>
              <div className="mt-auto">
                {dash}
                {row('Subtotal', formatRupiah(total))}
                {row('Ongkir', shippingFee === 0 ? 'Gratis' : formatRupiah(shippingFee))}
                {appliedPromo && row(`Diskon ${appliedPromo.code}`, `-${formatRupiah(appliedPromo.discount_amount)}`)}
                {dash}
                <motion.div key={finalTotal} initial={{ scale: 1.06 }} animate={{ scale: 1 }}>{row('TOTAL', formatRupiah(finalTotal), 'text-base font-bold')}</motion.div>
                {row('Metode', payment === 'cod' ? 'COD' : payment === 'qris' ? `QRIS ${providerName}` : `${providerName}`, 'mt-1 text-neutral-600 dark:text-neutral-400')}
                <div aria-hidden="true" className="mx-auto mt-3 h-6 w-44 lg:h-8 bg-[repeating-linear-gradient(90deg,currentColor_0_2px,#0000_2px_4px,currentColor_4px_5px,#0000_5px_8px,currentColor_8px_11px,#0000_11px_13px)]" />
                <p className="mt-1.5 text-center text-[11px]">Terima kasih sudah belanja</p>
              </div>
            </div>
            {zigzag(-45, 'bottom')}
          </div>
          <div className={`order-3 mx-2 lg:order-none lg:mx-0 ${step === 'payment' ? '' : 'hidden lg:block'}`}>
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
                    className="w-full min-w-0 rounded-xl border border-black/[0.08] bg-white px-3 py-2 font-mono text-xs uppercase text-[#141A21] outline-none transition focus:border-teal-500 dark:border-white/[0.08] dark:bg-[#0F1419] dark:text-white"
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
                      className="cursor-pointer rounded-full border border-black/10 bg-white px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#B8890D] transition hover:bg-[#F5C242] hover:text-[#141A21] dark:border-white/10 dark:bg-[#0F1419] dark:text-[#F5C242]"
                    >
                      {c.code}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          {ctaButton('hidden w-full shrink-0 lg:flex')}
        </aside>

        <dialog ref={viewerRef} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }} className="m-auto w-[min(92vw,24rem)] rounded-2xl bg-white text-neutral-900 backdrop:bg-black/75">
          <div className="p-3">
            {preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview.src} alt={preview.alt} className="max-h-[70vh] w-full object-contain" />
            )}
            <div className="mt-3 flex gap-2 text-sm font-semibold">
              {preview?.canSave && (
                <button type="button" onClick={() => void downloadImage(preview.src, preview.alt)} className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-neutral-100 py-2"><Download className="size-4" /> Simpan</button>
              )}
              <button type="button" onClick={() => viewerRef.current?.close()} className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-neutral-900 py-2 text-white"><X className="size-4" /> Tutup</button>
            </div>
          </div>
        </dialog>

        <div className="pointer-events-none fixed inset-x-0 bottom-[max(92px,calc(76px+env(safe-area-inset-bottom)))] z-40 px-4 lg:hidden">
          {/* Selama bar ini tampil, naikkan tombol WA & ke-atas milik FloatingShopDock (mobile saja). */}
          <style>{`@media (max-width: 1023.98px) { .pointer-events-none.fixed a[aria-label^="Chat WhatsApp"], button[aria-label="Kembali ke atas"] { translate: 0 -70px; } }`}</style>
          <motion.div initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 30 }} role="region" aria-label="Total belanja" className="pointer-events-auto flex items-center justify-between gap-3 rounded-full border border-black/[0.1] bg-white/95 p-2 pl-2.5 text-[#141A21] shadow-[0_14px_34px_-10px_rgba(20,26,33,0.18),0_2px_8px_-2px_rgba(20,26,33,0.08)] backdrop-blur-md dark:border-white/[0.14] dark:bg-[#19212C]/95 dark:text-white dark:shadow-[0_18px_50px_-14px_rgba(0,0,0,0.55)] sm:pl-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative grid size-10 shrink-0 place-items-center rounded-full bg-black/[0.05] dark:bg-white/10">
                <ShoppingCart className="size-4.5" />
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F5C242] px-1 font-mono text-[10px] font-bold leading-none tabular-nums text-[#141A21] ring-2 ring-white dark:ring-[#19212C]">
                  {itemCount > 99 ? '99+' : itemCount}
                </span>
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-slate-600 dark:text-slate-300">{itemCount} barang di keranjang</p>
                <p className="truncate font-mono text-sm font-bold leading-tight tabular-nums sm:text-[15px]">{formatRupiah(finalTotal)}</p>
              </div>
            </div>
            <button
              type="button"
              disabled={ctaDisabled}
              onClick={() => {
                cta.run();
                panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[#F5C242] px-4 py-2.5 text-xs font-bold text-[#141A21] transition hover:bg-[#E8B32E] active:scale-[0.97] disabled:opacity-55 sm:px-5 sm:text-sm"
            >
              {submitting && <Loader2 className="size-4 animate-spin" />}
              {step === 'payment' ? 'Buat pesanan' : 'Lanjut'}
              <ArrowRight className="size-4" />
            </button>
          </motion.div>
        </div>
      </div>
    </MotionConfig>
  );
}