import { FaQuoteLeft, FaStar } from 'react-icons/fa';

export interface Testimonial {
  id: string;
  name: string;
  role: string;
  message: string;
  rating: number;
}

export function TestimonialCard({ testimonial }: { testimonial: Testimonial }) {
  const initial = (testimonial.name.trim()[0] || 'P').toUpperCase();

  return (
    <div className="flex h-full flex-col gap-4 rounded-2xl border border-line bg-surface p-6 shadow-soft transition-[border-color,box-shadow] duration-200 hover:border-[#F5C242]/40">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 text-[#F5C242]" aria-label={`Rating ${testimonial.rating} dari 5`}>
          {Array.from({ length: 5 }).map((_, i) => (
            <FaStar key={i} className={i < testimonial.rating ? 'opacity-100' : 'opacity-20'} size={13} />
          ))}
        </div>
        <FaQuoteLeft className="text-sm text-[#F5C242] opacity-30" aria-hidden="true" />
      </div>

      <p className="flex-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {testimonial.message}
      </p>

      <div className="flex items-center gap-3 border-t border-line pt-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#F5C242]/15 font-display text-sm font-bold text-[#9A6F00] dark:text-[#F5C242]">
          {initial}
        </span>
        <div className="min-w-0">
          <p className="truncate font-display text-sm font-semibold text-[#141A21] dark:text-white">
            {testimonial.name}
          </p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{testimonial.role}</p>
        </div>
      </div>
    </div>
  );
}
