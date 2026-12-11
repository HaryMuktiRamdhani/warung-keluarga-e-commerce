'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Loader2, Mail, MapPin, Package, Phone, Save, User } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';

export function ProfileView() {
  const { user, profile, refreshProfile } = useAuth();
  const toast = useToast();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name || '');
    setPhone(profile.phone || '');
    setAddress(profile.address || '');
  }, [profile]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;

    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();
    const cleanAddress = address.trim();

    if (cleanName.length < 2) {
      toast.error('Nama lengkap minimal 2 karakter');
      return;
    }

    if (cleanPhone && !/^[0-9+\s()-]{8,20}$/.test(cleanPhone)) {
      toast.error('Format nomor HP tidak valid (contoh: 08123456789)');
      return;
    }

    if (cleanAddress && cleanAddress.length < 10) {
      toast.error('Alamat lengkap minimal 10 karakter agar mudah diantar');
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: cleanName,
          phone: cleanPhone || null,
          address: cleanAddress || null,
        })
        .eq('id', user.id);

      if (error) throw error;

      await refreshProfile();
      toast.success('Profil dan alamat berhasil disimpan!');
    } catch {
      toast.error('Gagal menyimpan perubahan profil');
    } finally {
      setSaving(false);
    }
  }

  if (!user || !profile) {
    return (
      <div className="grid place-items-center py-24 text-warung-gray">
        <Loader2 className="size-8 animate-spin" />
      </div>
    );
  }

  const isComplete = Boolean(profile.phone && profile.address);

  return (
    <div className="space-y-6">
      <div className="card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-warung-green/10 text-brand">
            <User className="size-6" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold sm:text-lg">{profile.full_name || 'Pelanggan Warung'}</h2>
            <p className="flex items-center gap-1.5 truncate text-xs text-warung-gray sm:text-sm">
              <Mail className="size-3.5 shrink-0" /> {user.email || profile.email || '-'}
            </p>
          </div>
        </div>

        <Link href="/orders" className="btn-outline shrink-0 py-2! text-sm">
          <Package className="size-4" /> Riwayat Pesanan
        </Link>
      </div>

      {!isComplete && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
          Lengkapi <strong>Nomor WhatsApp/HP</strong> dan <strong>Alamat Pengiriman Utama</strong> di bawah ini agar proses checkout berikutnya otomatis terisi.
        </div>
      )}

      <form onSubmit={handleSubmit} className="card space-y-5 p-5 sm:p-6">
        <div>
          <label htmlFor="full_name" className="mb-1.5 block text-sm font-medium">
            Nama Lengkap <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
            <input
              id="full_name"
              type="text"
              required
              maxLength={100}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Contoh: Budi Santoso"
              className="w-full rounded-xl border border-line bg-warung-paper py-2.5 pl-10 pr-4 text-sm focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="phone" className="mb-1.5 block text-sm font-medium">
            Nomor WhatsApp / HP
          </label>
          <div className="relative">
            <Phone className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-warung-gray" />
            <input
              id="phone"
              type="tel"
              maxLength={20}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Contoh: 081234567890"
              className="w-full rounded-xl border border-line bg-warung-paper py-2.5 pl-10 pr-4 text-sm focus:border-brand focus:outline-none"
            />
          </div>
          <p className="mt-1 text-xs text-warung-gray">Digunakan kurir warung untuk konfirmasi pengantaran pesanan.</p>
        </div>

        <div>
          <label htmlFor="address" className="mb-1.5 block text-sm font-medium">
            Alamat Pengiriman Utama
          </label>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3.5 top-3 size-4 text-warung-gray" />
            <textarea
              id="address"
              rows={3}
              maxLength={500}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Tulis alamat lengkap beserta patokan (contoh: Jl. Melati No. 12, RT 02/RW 05, depan mushola)"
              className="w-full rounded-xl border border-line bg-warung-paper py-2.5 pl-10 pr-4 text-sm focus:border-brand focus:outline-none"
            />
          </div>
          <p className="mt-1 text-xs text-warung-gray">Alamat ini akan otomatis terisi saat Anda melakukan checkout.</p>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
          {isComplete ? (
            <span className="flex items-center gap-1.5 text-xs font-medium text-brand">
              <CheckCircle2 className="size-4" /> Data pengiriman lengkap
            </span>
          ) : (
            <span className="text-xs text-warung-gray">Minimal 10 karakter untuk alamat</span>
          )}

          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Simpan Profil
          </button>
        </div>
      </form>
    </div>
  );
}