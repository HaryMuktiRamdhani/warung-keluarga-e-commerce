import { Reveal } from './Reveal';

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'center',
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: 'center' | 'left';
}) {
  const alignClass = align === 'center' ? 'mx-auto items-center text-center' : 'items-start text-left';
  return (
    <Reveal className={`flex max-w-2xl flex-col gap-3 ${alignClass}`}>
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      <h2 className="font-display text-3xl font-semibold text-warung-ink sm:text-4xl">{title}</h2>
      {description && <p className="text-base text-warung-gray">{description}</p>}
    </Reveal>
  );
}

/** Judul halaman (h1) dengan eyebrow, dipakai di semua halaman utama. */
export function PageHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description?: string }) {
  return (
    <Reveal className="flex flex-col gap-3">
      <span className="eyebrow">{eyebrow}</span>
      <h1 className="font-display text-3xl font-semibold text-warung-ink sm:text-4xl">{title}</h1>
      {description && <p className="max-w-xl text-base text-warung-gray">{description}</p>}
    </Reveal>
  );
}
