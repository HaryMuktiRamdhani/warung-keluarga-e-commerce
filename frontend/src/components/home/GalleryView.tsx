'use client';

import { useCallback, useMemo, useState } from 'react';
import { PageHeading } from '@/components/ui/SectionHeading';
import { Reveal } from '@/components/ui/Reveal';
import { CategoryFilter } from '@/components/ui/CategoryFilter';
import { GalleryCard, type GalleryItem } from '@/components/ui/GalleryCard';
import { ImageLightbox } from '@/components/ui/ImageLightbox';
import gallery from '@/content/gallery.json';

const CATEGORIES = [
  { value: 'semua', label: 'Semua' },
  { value: 'warung', label: 'Warung' },
  { value: 'produk', label: 'Produk' },
  { value: 'rak-barang', label: 'Rak Barang' },
  { value: 'bbm', label: 'BBM' },
  { value: 'area-depan', label: 'Area Depan' },
];

export function GalleryView() {
  const [category, setCategory] = useState('semua');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const filtered = useMemo(
    () => (category === 'semua' ? gallery : gallery.filter((g) => g.category === category)) as GalleryItem[],
    [category],
  );
  const activeItem = activeIndex !== null ? (filtered[activeIndex] ?? null) : null;

  const close = useCallback(() => setActiveIndex(null), []);
  const next = useCallback(() => setActiveIndex((i) => (i === null ? i : (i + 1) % filtered.length)), [filtered.length]);
  const prev = useCallback(() => setActiveIndex((i) => (i === null ? i : (i - 1 + filtered.length) % filtered.length)), [filtered.length]);

  return (
    <>
      <section className="container-page py-14">
        <PageHeading eyebrow="Dokumentasi" title="Galeri Warung" description="Lihat suasana warung, produk, dan area layanan kami dari dekat." />
        <Reveal delay={0.1} className="mt-8">
          <CategoryFilter
            categories={CATEGORIES}
            active={category}
            onChange={(c) => {
              setCategory(c);
              setActiveIndex(null);
            }}
          />
        </Reveal>
        {filtered.length === 0 ? (
          <p className="mt-16 text-center text-sm text-warung-gray">Belum ada foto pada kategori ini.</p>
        ) : (
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {filtered.map((item, i) => (
              <GalleryCard key={item.id} item={item} onOpen={() => setActiveIndex(i)} />
            ))}
          </div>
        )}
      </section>
      <ImageLightbox item={activeItem} onClose={close} onNext={next} onPrev={prev} />
    </>
  );
}
