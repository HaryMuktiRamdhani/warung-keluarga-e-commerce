'use client';

import { useState } from 'react';
import { FaEnvelope, FaWhatsapp } from 'react-icons/fa';
import { site, waLink } from '@/lib/site';

export function ContactForm() {
  const [form, setForm] = useState({ name: '', phone: '', message: '' });
  const [errors, setErrors] = useState<{ name?: string; message?: string }>({});
  const [sent, setSent] = useState(false);

  function validate() {
    const next: typeof errors = {};
    if (!form.name.trim()) next.name = 'Nama wajib diisi';
    if (!form.message.trim()) next.message = 'Pesan wajib diisi';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  const text = () => `Halo ${site.namaWarung},\nNama: ${form.name}\nNo. HP: ${form.phone || '-'}\nPesan: ${form.message}`;

  function sendWhatsapp() {
    if (!validate()) return;
    window.open(waLink(text()), '_blank', 'noopener,noreferrer');
    setSent(true);
  }

  function sendEmail() {
    if (!validate()) return;
    window.location.href = `mailto:${site.email}?subject=${encodeURIComponent('Pesan dari Website - ' + form.name)}&body=${encodeURIComponent(text())}`;
    setSent(true);
  }

  return (
    <form className="flex flex-col gap-4" noValidate onSubmit={(e) => e.preventDefault()}>
      <div>
        <label htmlFor="c-name" className="label">
          Nama
        </label>
        <input id="c-name" className="input !py-3" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} aria-invalid={Boolean(errors.name)} placeholder="Nama lengkap Anda" />
        {errors.name && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.name}</p>}
      </div>
      <div>
        <label htmlFor="c-phone" className="label">
          Nomor HP (opsional)
        </label>
        <input id="c-phone" type="tel" className="input !py-3" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="08xx xxxx xxxx" />
      </div>
      <div>
        <label htmlFor="c-message" className="label">
          Pesan
        </label>
        <textarea id="c-message" rows={4} className="input resize-none !py-3" value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} aria-invalid={Boolean(errors.message)} placeholder="Tuliskan pertanyaan atau pesan Anda..." />
        {errors.message && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.message}</p>}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={sendWhatsapp} className="btn-primary flex-1 !py-3">
          <FaWhatsapp /> Kirim via WhatsApp
        </button>
        <button type="button" onClick={sendEmail} className="btn-outline flex-1 !py-3">
          <FaEnvelope /> Kirim via Email
        </button>
      </div>
      {sent && <p className="text-sm text-brand">Pesan Anda sedang disiapkan untuk dikirim.</p>}
    </form>
  );
}
