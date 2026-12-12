'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Camera, CheckCircle2, Loader2, Mail, MapPin, Package, Phone, Save, Trash2, User } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { compressImage } from '@/lib/image';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/providers/ToastProvider';

const AVATAR_BUCKET = 'avatars';
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function ProfileView() {
  const { user, profile, refreshProfile } = useAuth();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const avatarUrl = (profile as { avatar_url?: string | null } | null)?.avatar_url ?? null;

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name || '');
    setPhone(profile.phone || '');
    setAddress(profile.address || '');
  }, [profile]);

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Format foto harus JPG, PNG, atau WebP');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Ukuran foto maksimal 10 MB');
      return;
    }

    setUploadingAvatar(true);
    try {
      const supabase = createClient();
      const compressed = await compressImage(file);
      const ext = compressed.type === 'image/webp' ? 'webp' : compressed.type === 'image/png' ? 'png' : 'jpg';
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from(AVATAR_BUCKET)
        .upload(path, compressed, { contentType: compressed.type, cacheControl: '31536000' });

      if (uploadError) throw uploadError;

      const publicUrl = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', user.id);

      if (updateError) throw updateError;

      await refreshProfile();
      toast.success('Foto profil berhasil diperbarui!');
    } catch {
      toast.error('Gagal mengunggah foto profil');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    if (!user || !avatarUrl) return;
    setUploadingAvatar(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('profiles')
        .update({ avatar_url: null })
        .eq('id', user.id);

      if (error) throw error;

      await refreshProfile();
      toast.success('Foto profil dihapus');
    } catch {
      toast.error('Gagal menghapus foto profil');
    } finally {
      setUploadingAvatar(false);
    }
  }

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
        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploadingAvatar}
              aria-label="Ubah foto profil"
              className="group relative grid size-16 place-items-center overflow-hidden rounded-full border-2 border-warung-green/30 bg-warung-green/10 text-brand transition hover:border-warung-green"
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={profile.full_name || 'Foto Profil'}
                  referrerPolicy="no-referrer"
                  className="size-full object-cover"
                />
              ) : (
                <User className="size-7" />
              )}

              <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition group-hover:opacity-100">
                {uploadingAvatar ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}
              </span>
            </button>

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploadingAvatar}
              title="Ganti foto profil"
              className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full border border-surface bg-warung-green text-white shadow-sm transition hover:bg-warung-green-dark"
            >
              {uploadingAvatar ? <Loader2 className="size-3.5 animate-spin" /> : <Camera className="size-3.5" />}
            </button>

            <input
              ref={fileRef}
              type="file"
              accept={ALLOWED_TYPES.join(',')}
              className="hidden"
              onChange={handleAvatarChange}
            />
          </div>

          <div className="min-w-0">
            <h2 className="truncate text-base font-bold sm:text-lg">{profile.full_name || 'Pelanggan Warung'}</h2>
            <p className="flex items-center gap-1.5 truncate text-xs text-warung-gray sm:text-sm">
              <Mail className="size-3.5 shrink-0" /> {user.email || profile.email || '-'}
            </p>
            <div className="mt-1.5 flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploadingAvatar}
                className="font-medium text-brand hover:underline"
              >
                {avatarUrl ? 'Ganti foto profil' : 'Tambah foto profil'}
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  disabled={uploadingAvatar}
                  className="inline-flex items-center gap-1 text-rose-500 hover:underline"
                >
                  <Trash2 className="size-3" /> Hapus
                </button>
              )}
            </div>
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