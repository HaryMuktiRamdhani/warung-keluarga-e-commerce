interface ReefiteLogoProps {
  /** 'full' = ikon keranjang + teks HTML Reefite | 'icon' = hanya ikon keranjang */
  variant?: 'full' | 'icon';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  imgClassName?: string;
  priority?: boolean;
}

const SIZE_MAP = {
  sm: { px: 34, box: 'h-[34px] w-[34px]', text: 'text-base' },
  md: { px: 42, box: 'h-[42px] w-[42px]', text: 'text-lg' },
  lg: { px: 56, box: 'h-14 w-14', text: 'text-2xl' },
  xl: { px: 76, box: 'h-[76px] w-[76px]', text: 'text-3xl' },
} as const;

export function ReefiteLogo({
  variant = 'full',
  size = 'md',
  className = '',
  imgClassName = '',
  priority = false,
}: ReefiteLogoProps) {
  const { px, box, text } = SIZE_MAP[size];

  return (
    <span className={`inline-flex select-none items-center gap-2.5 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/reefite-icon.png"
        alt="Logo Reefite"
        width={px}
        height={px}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        className={`${box} shrink-0 object-contain [filter:drop-shadow(0_1px_2px_rgba(217,119,6,0.28))] dark:[filter:drop-shadow(0_2px_8px_rgba(245,194,66,0.26))] ${imgClassName}`}
      />
      {variant === 'full' && (
        <span
          className={`font-display font-bold leading-none tracking-tight text-warung-ink ${text}`}
        >
          Reefite
        </span>
      )}
    </span>
  );
}