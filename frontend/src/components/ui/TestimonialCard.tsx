import { FaQuoteLeft, FaStar } from 'react-icons/fa';

export interface Testimonial {
  id: string;
  name: string;
  role: string;
  message: string;
  rating: number;
}

export function TestimonialCard({ testimonial }: { testimonial: Testimonial }) {
  return (
    <div className="flex h-full flex-col gap-4 rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-line">
      <FaQuoteLeft className="text-2xl text-warung-yellow" />
      <p className="flex-1 text-sm leading-relaxed text-warung-ink/85">{testimonial.message}</p>
      <div className="flex items-center gap-1 text-warung-yellow" aria-label={`Rating ${testimonial.rating} dari 5`}>
        {Array.from({ length: 5 }).map((_, i) => (
          <FaStar key={i} className={i < testimonial.rating ? 'opacity-100' : 'opacity-25'} size={13} />
        ))}
      </div>
      <div>
        <p className="font-display text-sm font-semibold text-warung-ink">{testimonial.name}</p>
        <p className="text-xs text-warung-gray">{testimonial.role}</p>
      </div>
    </div>
  );
}
