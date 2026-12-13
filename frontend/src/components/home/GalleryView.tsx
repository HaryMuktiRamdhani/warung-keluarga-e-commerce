'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Images,
  Loader2,
  Maximize2,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { site } from '@/lib/site';

interface PublicGalleryItem {
  id: string;
  title: string;
  category: string;
  description: string | null;
  image_url: string;
  is_featured: boolean;
}

const CATEGORIES = ['Semua', 'Warung', 'Produk', 'Rak Barang', 'BBM', 'Area Depan'];

export function GalleryView() {
  const [items, setItems] = useState<PublicGalleryItem[] | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('Semua');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from('gallery_items')
      .select('id, title, category, description, image_url, is_featured')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        setItems((data as PublicGalleryItem[]) ?? []);
      });
  }, []);

  const categories = useMemo(() => {
    const dynamicCats = (items ?? []).map((i) => i.category.trim()).filter(Boolean);
    return Array.from(new Set([...CATEGORIES, ...dynamicCats]));
  }, [items]);

  const filtered = useMemo(() => {
    if (!items) return [];
    if (activeCategory === 'Semua') return items;
    return items.filter((i) => i.category.toLowerCase() === activeCategory.toLowerCase());
  }, [items, activeCategory]);

  // Navigasi keyboard untuk Lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % filtered.length));
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) => (prev === null ? null : (prev - 1 + filtered.length) % filtered.length));
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, filtered.length]);

  const currentPhoto = lightboxIndex !== null ? filtered[lightboxIndex] : null;

  return (
    <div className="min-h-screen pb-20">
      {/* Hero Header Galeri */}
      <section className="relative overflow-hidden border-b border-line bg-linear-to-b from-warung-green-dark via-warung-green-dark to-warung-paper py-14 text-white dark:to-transparent sm:py-18">
        <div className="container-page">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-warung-yellow backdrop-blur-xs">
              <Camera className="size-3.5" /> Dokumentasi & Suasana
            </span>
            <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
              Galeri {site.namaWarung}
            </h1>
            <p className="text-sm leading-relaxed text-white/80 sm:text-base">
              Intip lebih dekat suasana warung, kelengkapan rak sembako, produk segar harian, hingga area layanan BBM
              eceran kami.
            </p>
          </div>

          {/* Filter Kategori */}
          <div className="-mx-4 mt-8 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {categories.map((cat) => {
              const active = activeCategory === cat;
              const count =
                cat === 'Semua'
                  ? (items ?? []).length
                  : (items ?? []).filter((i) => i.category.toLowerCase() === cat.toLowerCase()).length;

              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`shrink-0 cursor-pointer rounded-full px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? 'bg-warung-yellow text-warung-green-dark shadow-md'
                      : 'bg-white/10 text-white/85 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {cat} <span className="opacity-75">({count})</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Grid Galeri Bento / Masonry */}
      <section className="container-page pt-10">
        {items === null ? (
          <div className="grid place-items-center py-24 text-warung-gray">
            <Loader2 className="size-8 animate-spin text-brand" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="card mx-auto max-w-lg px-6 py-16 text-center">
            <Images className="mx-auto size-10 text-warung-gray/50" />
            <h2 className="mt-3 font-display text-lg font-bold text-warung-ink">Belum Ada Foto</h2>
            <p className="mt-1 text-sm text-warung-gray">
              Dokumentasi foto untuk kategori <strong>{activeCategory}</strong> belum tersedia saat ini.
            </p>
          </div>
        ) : (
          <div className="grid auto-rows-60 grid-cols-1 gap-4 sm:grid-cols-2 lg:auto-rows-65 lg:grid-cols-4">
            {filtered.map((item, idx) => {
              // Foto unggulan tampil 2x2 di layar besar agar layout bento dinamis
              const spanClass = item.is_featured
                ? 'sm:col-span-2 sm:row-span-2'
                : idx % 7 === 0 && filtered.length > 4
                  ? 'lg:col-span-2'
                  : '';

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className={`group relative cursor-pointer overflow-hidden rounded-3xl border border-line bg-surface text-left shadow-soft transition hover:-translate-y-0.5 hover:border-warung-green/50 hover:shadow-soft-lg ${spanClass}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.image_url}
                    alt={item.title}
                    loading="lazy"
                    className="size-full object-cover transition duration-500 group-hover:scale-105"
                  />

                  {/* Gradient Overlay */}
                  <div className="absolute inset-0 bg-linear-to-t from-black/85 via-black/20 to-transparent opacity-80 transition group-hover:opacity-95" />

                  {/* Badge Atas */}
                  <div className="absolute left-3.5 top-3.5 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                      <Tag className="size-3 text-warung-yellow" /> {item.category}
                    </span>
                    {item.is_featured && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-warung-yellow px-2.5 py-1 text-[10px] font-bold text-warung-green-dark">
                        <Sparkles className="size-3" /> Sorotan
                      </span>
                    )}
                  </div>

                  {/* Ikon Zoom */}
                  <span className="absolute right-3.5 top-3.5 flex size-9 items-center justify-center rounded-full bg-black/50 text-white opacity-0 backdrop-blur-xs transition group-hover:opacity-100">
                    <Maximize2 className="size-4" />
                  </span>

                  {/* Caption Bawah */}
                  <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                    <h3
                      className={`font-display font-bold text-white ${
                        item.is_featured ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'
                      }`}
                    >
                      {item.title}
                    </h3>
                    {item.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-white/80">{item.description}</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Lightbox Modal Layar Penuh */}
      {currentPhoto && lightboxIndex !== null && (
        <div
          onClick={() => setLightboxIndex(null)}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
        >
          {/* Tombol Tutup */}
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            aria-label="Tutup"
            className="absolute right-4 top-4 z-10 flex size-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
          >
            <X className="size-5" />
          </button>

          {/* Tombol Sebelumnya */}
          {filtered.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex((lightboxIndex - 1 + filtered.length) % filtered.length);
              }}
              aria-label="Foto sebelumnya"
              className="absolute left-3 top-1/2 z-10 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 sm:left-6"
            >
              <ChevronLeft className="size-6" />
            </button>
          )}

          {/* Konten Foto */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[88vh] max-w-4xl cursor-default flex-col items-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentPhoto.image_url}
              alt={currentPhoto.title}
              className="max-h-[72vh] w-auto rounded-2xl object-contain shadow-2xl"
            />
            <div className="mt-4 max-w-xl text-center text-white">
              <span className="inline-block rounded-full bg-warung-yellow/20 px-3 py-0.5 text-xs font-semibold text-warung-yellow">
                {currentPhoto.category} · {lightboxIndex + 1} / {filtered.length}
              </span>
              <h3 className="mt-1.5 font-display text-lg font-bold sm:text-xl">{currentPhoto.title}</h3>
              {currentPhoto.description && (
                <p className="mt-1 text-xs leading-relaxed text-white/80 sm:text-sm">{currentPhoto.description}</p>
              )}
            </div>
          </div>

          {/* Tombol Berikutnya */}
          {filtered.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex((lightboxIndex + 1) % filtered.length);
              }}
              aria-label="Foto berikutnya"
              className="absolute right-3 top-1/2 z-10 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 sm:right-6"
            >
              <ChevronRight className="size-6" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}