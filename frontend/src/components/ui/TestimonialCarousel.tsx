'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { TestimonialCard, type Testimonial } from './TestimonialCard';

/** Carousel ringan (scroll-snap) dengan autoplay 4,5 detik, jeda saat disentuh/hover, dan indikator titik. */
export function TestimonialCarousel({ items }: { items: Testimonial[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [perView, setPerView] = useState(1);
  const paused = useRef(false);
  const pages = Math.max(items.length - perView + 1, 1);

  useEffect(() => {
    const calc = () => setPerView(window.innerWidth >= 1024 ? 3 : window.innerWidth >= 640 ? 2 : 1);
    calc();
    window.addEventListener('resize', calc);
    return () => window.removeEventListener('resize', calc);
  }, []);

  const goTo = useCallback((i: number) => {
    const track = trackRef.current;
    const slide = track?.children[i] as HTMLElement | undefined;
    if (track && slide) track.scrollTo({ left: slide.offsetLeft - track.offsetLeft, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      if (paused.current) return;
      goTo((active + 1) % pages);
    }, 4500);
    return () => clearInterval(id);
  }, [active, pages, goTo]);

  function onScroll() {
    const track = trackRef.current;
    if (!track) return;
    const first = track.children[0] as HTMLElement | undefined;
    if (!first) return;
    const step = first.offsetWidth + 24;
    setActive(Math.min(Math.round(track.scrollLeft / step), pages - 1));
  }

  return (
    <div
      onMouseEnter={() => (paused.current = true)}
      onMouseLeave={() => (paused.current = false)}
      onTouchStart={() => (paused.current = true)}
      onTouchEnd={() => setTimeout(() => (paused.current = false), 4000)}
    >
      <div ref={trackRef} onScroll={onScroll} className="no-scrollbar flex snap-x snap-mandatory gap-6 overflow-x-auto pb-2">
        {items.map((t) => (
          <div key={t.id} className="w-full shrink-0 snap-start sm:w-[calc(50%-12px)] lg:w-[calc(33.333%-16px)]">
            <TestimonialCard testimonial={t} />
          </div>
        ))}
      </div>
      <div className="mt-6 flex justify-center gap-2" role="tablist" aria-label="Pilih testimoni">
        {Array.from({ length: pages }).map((_, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={active === i}
            aria-label={`Testimoni ${i + 1}`}
            onClick={() => goTo(i)}
            className={`h-2 cursor-pointer rounded-full transition-[width,background-color] duration-200 ${
              active === i ? 'w-6 bg-[#F5C242]' : 'w-2 bg-slate-300 dark:bg-white/20'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
