export interface FlyToCartOptions {
  /** Elemen gambar produk (<img>) sebagai titik awal animasi */
  sourceEl: HTMLElement | null;
  /** URL gambar produk untuk kloning visual */
  imageSrc?: string | null;
  /** Elemen cadangan jika sourceEl belum siap (misal tombol +) */
  fallbackEl?: HTMLElement | null;
  /** Durasi terbang dalam milidetik (default 640ms) */
  duration?: number;
}

export interface FlyFromCartOptions {
  /** Elemen gambar produk (<img>) tujuan animasi kembali ke katalog */
  destEl: HTMLElement | null;
  /** Elemen kartu/frame gambar produk yang diberi efek bounce saat mendarat */
  pulseEl?: HTMLElement | null;
  /** URL gambar produk untuk kloning visual */
  imageSrc?: string | null;
  /** Elemen cadangan jika destEl belum siap (misal tombol -) */
  fallbackEl?: HTMLElement | null;
  /** Durasi terbang dalam milidetik (default 620ms) */
  duration?: number;
}

type CartBumpDirection = 'add' | 'remove';

function findVisibleCartTarget(): HTMLElement | null {
  if (typeof document === 'undefined') return null;

  const primary = Array.from(
    document.querySelectorAll<HTMLElement>('[data-cart-target="true"]'),
  );
  for (const el of primary) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return el;
  }

  const fallback = Array.from(
    document.querySelectorAll<HTMLElement>('[data-cart-target-fallback="true"]'),
  );
  for (const el of fallback) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return el;
  }

  return null;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function spawnRipple(
  target: HTMLElement,
  color: string,
  baseSize = 36,
  maxScale = 1.95,
  duration = 420,
) {
  const rect = target.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const ring = document.createElement('span');
  ring.setAttribute('aria-hidden', 'true');
  Object.assign(ring.style, {
    position: 'fixed',
    left: `${rect.left + rect.width / 2 - baseSize / 2}px`,
    top: `${rect.top + rect.height / 2 - baseSize / 2}px`,
    width: `${baseSize}px`,
    height: `${baseSize}px`,
    borderRadius: '9999px',
    border: `2px solid ${color}`,
    pointerEvents: 'none',
    zIndex: '9998',
    willChange: 'transform, opacity',
  });

  document.body.appendChild(ring);

  if (typeof ring.animate === 'function') {
    const anim = ring.animate(
      [
        { transform: 'scale(0.7)', opacity: 0.92 },
        { transform: `scale(${maxScale})`, opacity: 0 },
      ],
      { duration, easing: 'ease-out' },
    );
    anim.finished.catch(() => undefined).finally(() => ring.remove());
  } else {
    ring.remove();
  }
}

function bumpCartTarget(target: HTMLElement, direction: CartBumpDirection = 'add') {
  try {
    // 1. Efek membal pada ikon keranjang
    if (typeof target.animate === 'function') {
      const keyframes =
        direction === 'add'
          ? [
              { transform: 'scale(1) rotate(0deg)' },
              { transform: 'scale(1.26) rotate(-10deg)' },
              { transform: 'scale(0.92) rotate(6deg)' },
              { transform: 'scale(1.08) rotate(0deg)' },
              { transform: 'scale(1) rotate(0deg)' },
            ]
          : [
              { transform: 'scale(1) rotate(0deg)' },
              { transform: 'scale(0.82) rotate(10deg)' },
              { transform: 'scale(1.18) rotate(-6deg)' },
              { transform: 'scale(0.96) rotate(0deg)' },
              { transform: 'scale(1) rotate(0deg)' },
            ];

      target.animate(keyframes, {
        duration: 420,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      });
    }

    // 2. Efek pop pada angka badge hijau
    const badge =
      target.querySelector<HTMLElement>('[data-cart-badge="true"]') ??
      target.parentElement?.querySelector<HTMLElement>('[data-cart-badge="true"]');

    if (badge && typeof badge.animate === 'function') {
      const badgeKeyframes =
        direction === 'add'
          ? [
              { transform: 'scale(1)' },
              { transform: 'scale(1.48)' },
              { transform: 'scale(0.9)' },
              { transform: 'scale(1)' },
            ]
          : [
              { transform: 'scale(1)' },
              { transform: 'scale(0.76)' },
              { transform: 'scale(1.28)' },
              { transform: 'scale(1)' },
            ];

      badge.animate(badgeKeyframes, {
        duration: 360,
        easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      });
    }

    // 3. Ripple ring dari ikon keranjang (hijau saat masuk, kuning/amber saat keluar)
    const ringColor =
      direction === 'add' ? 'rgba(16, 185, 129, 0.85)' : 'rgba(245, 158, 11, 0.88)';
    spawnRipple(target, ringColor, 36, 1.95, 420);
  } catch {
    // Abaikan jika Web Animations API tidak didukung browser lama
  }
}

function pulseProductTarget(target: HTMLElement) {
  try {
    if (typeof target.animate === 'function') {
      target.animate(
        [
          {
            transform: 'scale(1)',
            boxShadow: '0 0 0 0 rgba(245, 158, 11, 0)',
          },
          {
            transform: 'scale(1.07)',
            boxShadow: '0 0 0 3px rgba(245, 158, 11, 0.6)',
          },
          {
            transform: 'scale(0.97)',
            boxShadow: '0 0 0 2px rgba(16, 185, 129, 0.3)',
          },
          {
            transform: 'scale(1.02)',
            boxShadow: '0 0 0 0 rgba(16, 185, 129, 0)',
          },
          {
            transform: 'scale(1)',
            boxShadow: '0 0 0 0 rgba(16, 185, 129, 0)',
          },
        ],
        {
          duration: 460,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        },
      );
    }

    const rect = target.getBoundingClientRect();
    const baseSize = Math.min(Math.max(Math.min(rect.width, rect.height) * 0.62, 54), 112);
    spawnRipple(target, 'rgba(245, 158, 11, 0.85)', baseSize, 1.65, 440);
  } catch {
    // Abaikan jika Web Animations API tidak didukung browser lama
  }
}

function createGhostElement(
  centerX: number,
  centerY: number,
  size: number,
  imageSrc: string | null | undefined,
  accent: CartBumpDirection,
  initialScale: number,
  initialOpacity: number,
): HTMLDivElement {
  const ghost = document.createElement('div');
  ghost.setAttribute('aria-hidden', 'true');

  const isAdd = accent === 'add';
  const ringColor = isAdd ? 'rgba(16, 185, 129, 0.55)' : 'rgba(245, 158, 11, 0.65)';
  const fallbackBg = isAdd ? '#059669' : '#f59e0b';

  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${centerX - size / 2}px`,
    top: `${centerY - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: '18px',
    background: imageSrc ? '#ffffff' : fallbackBg,
    padding: imageSrc ? '6px' : '0',
    boxShadow: `0 16px 36px rgba(15, 23, 42, 0.28), 0 0 0 2px ${ringColor}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    pointerEvents: 'none',
    zIndex: '9999',
    willChange: 'transform, opacity',
    transformOrigin: 'center center',
    transform: `translate3d(0, 0, 0) scale(${initialScale})`,
    opacity: `${initialOpacity}`,
  });

  if (imageSrc) {
    const img = document.createElement('img');
    img.src = imageSrc;
    img.alt = '';
    img.decoding = 'async';
    Object.assign(img.style, {
      width: '100%',
      height: '100%',
      objectFit: 'contain',
      borderRadius: '12px',
      display: 'block',
    });
    ghost.appendChild(img);
  } else {
    ghost.innerHTML =
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>';
  }

  return ghost;
}

/**
 * Animasi gambar produk terbang melengkung dari katalog → ikon Keranjang di Navbar.
 */
export function flyToCart({
  sourceEl,
  imageSrc,
  fallbackEl = null,
  duration = 640,
}: FlyToCartOptions) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const target = findVisibleCartTarget();
  const origin = sourceEl ?? fallbackEl;
  if (!target || !origin) return;

  if (prefersReducedMotion()) {
    bumpCartTarget(target, 'add');
    return;
  }

  const from = origin.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  if (from.width === 0 || from.height === 0 || to.width === 0 || to.height === 0) {
    bumpCartTarget(target, 'add');
    return;
  }

  const startSize = Math.min(Math.max(Math.min(from.width, from.height) * 0.85, 52), 116);
  const x0 = from.left + from.width / 2;
  const y0 = from.top + from.height / 2;
  const x1 = to.left + to.width / 2;
  const y1 = to.top + to.height / 2;

  const dx = x1 - x0;
  const dy = y1 - y0;
  const distance = Math.hypot(dx, dy);
  const arcLift = Math.min(Math.max(distance * 0.24, 64), 165);
  const bowX = Math.abs(dx) < 90 ? 64 : 0;
  const cx = x0 + dx * 0.46 + bowX;
  const cy = Math.max(24, Math.min(y0, y1) - arcLift);

  const ghost = createGhostElement(x0, y0, startSize, imageSrc, 'add', 1, 1);
  document.body.appendChild(ghost);

  let finished = false;
  let rafId = 0;

  const finish = () => {
    if (finished) return;
    finished = true;
    if (rafId) cancelAnimationFrame(rafId);
    window.clearTimeout(safetyTimer);
    ghost.remove();
    const latestTarget = findVisibleCartTarget() ?? target;
    bumpCartTarget(latestTarget, 'add');
  };

  const safetyTimer = window.setTimeout(finish, duration + 260);
  const startTime = performance.now();
  const tiltDir = dx >= 0 ? 1 : -1;

  const step = (now: number) => {
    if (finished) return;

    const raw = Math.min((now - startTime) / duration, 1);
    const e = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
    const inv = 1 - e;

    const x = inv * inv * x0 + 2 * inv * e * cx + e * e * x1;
    const y = inv * inv * y0 + 2 * inv * e * cy + e * e * y1;
    const scale = Math.max(0.2, 1 - 0.78 * Math.pow(e, 0.9));
    const rotate = tiltDir * 14 * Math.sin(e * Math.PI);
    const opacity = raw < 0.78 ? 1 : Math.max(0, 1 - (raw - 0.78) / 0.22);

    ghost.style.transform = `translate3d(${x - x0}px, ${y - y0}px, 0) scale(${scale}) rotate(${rotate}deg)`;
    ghost.style.opacity = `${opacity}`;

    if (raw < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      finish();
    }
  };

  rafId = requestAnimationFrame(step);
}

/**
 * Animasi gambar produk terbang balik melengkung dari ikon Keranjang di Navbar → kartu produk di katalog.
 */
export function flyFromCart({
  destEl,
  pulseEl = null,
  imageSrc,
  fallbackEl = null,
  duration = 620,
}: FlyFromCartOptions) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const originCart = findVisibleCartTarget();
  const destination = destEl ?? fallbackEl;
  const landingPulseTarget = pulseEl ?? destEl ?? fallbackEl;
  if (!originCart || !destination) return;

  // Picu animasi pop-out pada ikon keranjang & badge tepat saat item keluar
  bumpCartTarget(originCart, 'remove');

  if (prefersReducedMotion()) {
    if (landingPulseTarget) pulseProductTarget(landingPulseTarget);
    return;
  }

  const from = originCart.getBoundingClientRect();
  const to = destination.getBoundingClientRect();
  if (from.width === 0 || from.height === 0 || to.width === 0 || to.height === 0) {
    if (landingPulseTarget) pulseProductTarget(landingPulseTarget);
    return;
  }

  const endSize = Math.min(Math.max(Math.min(to.width, to.height) * 0.85, 52), 116);
  const x0 = from.left + from.width / 2;
  const y0 = from.top + from.height / 2;
  const x1 = to.left + to.width / 2;
  const y1 = to.top + to.height / 2;

  const dx = x1 - x0;
  const dy = y1 - y0;
  const bowX = Math.abs(dx) < 90 ? -64 : 0;
  const cx = dy >= 0 ? x0 + dx * 0.6 + bowX : x0 + dx * 0.5;
  const cy = dy >= 0 ? y0 + dy * 0.2 : Math.max(20, Math.min(y0, y1) - 48);

  const ghost = createGhostElement(x0, y0, endSize, imageSrc, 'remove', 0.24, 0.4);
  document.body.appendChild(ghost);

  let finished = false;
  let rafId = 0;

  const finish = () => {
    if (finished) return;
    finished = true;
    if (rafId) cancelAnimationFrame(rafId);
    window.clearTimeout(safetyTimer);
    ghost.remove();
    if (landingPulseTarget && landingPulseTarget.isConnected) {
      pulseProductTarget(landingPulseTarget);
    }
  };

  const safetyTimer = window.setTimeout(finish, duration + 260);
  const startTime = performance.now();
  const tiltDir = dx >= 0 ? 1 : -1;

  const step = (now: number) => {
    if (finished) return;

    const raw = Math.min((now - startTime) / duration, 1);
    const e = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
    const inv = 1 - e;

    const x = inv * inv * x0 + 2 * inv * e * cx + e * e * x1;
    const y = inv * inv * y0 + 2 * inv * e * cy + e * e * y1;
    const scale = 0.24 + 0.76 * Math.pow(e, 0.85);
    const rotate = tiltDir * 14 * Math.sin(e * Math.PI);
    const opacity =
      raw < 0.14
        ? 0.4 + (raw / 0.14) * 0.6
        : raw > 0.84
          ? Math.max(0, 1 - (raw - 0.84) / 0.16)
          : 1;

    ghost.style.transform = `translate3d(${x - x0}px, ${y - y0}px, 0) scale(${scale}) rotate(${rotate}deg)`;
    ghost.style.opacity = `${opacity}`;

    if (raw < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      finish();
    }
  };

  rafId = requestAnimationFrame(step);
}