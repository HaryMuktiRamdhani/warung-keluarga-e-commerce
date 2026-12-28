export interface FlyToCartOptions {
  /** Elemen gambar produk (<img>) sebagai titik awal animasi */
  sourceEl: HTMLElement | null;
  /** URL gambar produk untuk kloning visual */
  imageSrc?: string | null;
  /** Elemen cadangan jika sourceEl belum siap (misal tombol +) */
  fallbackEl?: HTMLElement | null;
  /** Durasi terbang dalam milidetik (default 650ms) */
  duration?: number;
}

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

function bumpCartTarget(target: HTMLElement) {
  try {
    // 1. Efek membal halus pada ikon keranjang
    if (typeof target.animate === 'function') {
      target.animate(
        [
          { transform: 'scale(1) rotate(0deg)' },
          { transform: 'scale(1.26) rotate(-10deg)' },
          { transform: 'scale(0.92) rotate(6deg)' },
          { transform: 'scale(1.08) rotate(0deg)' },
          { transform: 'scale(1) rotate(0deg)' },
        ],
        {
          duration: 420,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        },
      );
    }

    // 2. Efek pop pada angka badge hijau
    const badge =
      target.querySelector<HTMLElement>('[data-cart-badge="true"]') ??
      target.parentElement?.querySelector<HTMLElement>('[data-cart-badge="true"]');

    if (badge && typeof badge.animate === 'function') {
      badge.animate(
        [
          { transform: 'scale(1)' },
          { transform: 'scale(1.48)' },
          { transform: 'scale(0.9)' },
          { transform: 'scale(1)' },
        ],
        {
          duration: 360,
          easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
        },
      );
    }

    // 3. Ripple ring emerald yang mengembang dari ikon keranjang
    const rect = target.getBoundingClientRect();
    const ring = document.createElement('span');
    ring.setAttribute('aria-hidden', 'true');
    Object.assign(ring.style, {
      position: 'fixed',
      left: `${rect.left + rect.width / 2 - 18}px`,
      top: `${rect.top + rect.height / 2 - 18}px`,
      width: '36px',
      height: '36px',
      borderRadius: '9999px',
      border: '2px solid rgba(16, 185, 129, 0.85)',
      pointerEvents: 'none',
      zIndex: '9998',
      willChange: 'transform, opacity',
    });

    document.body.appendChild(ring);

    if (typeof ring.animate === 'function') {
      const anim = ring.animate(
        [
          { transform: 'scale(0.7)', opacity: 0.9 },
          { transform: 'scale(1.95)', opacity: 0 },
        ],
        { duration: 420, easing: 'ease-out' },
      );
      anim.finished.catch(() => {}).finally(() => ring.remove());
    } else {
      ring.remove();
    }
  } catch {
    // Abaikan jika Web Animations API tidak didukung browser lama
  }
}

export function flyToCart({
  sourceEl,
  imageSrc,
  fallbackEl = null,
  duration = 650,
}: FlyToCartOptions) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const target = findVisibleCartTarget();
  const origin = sourceEl ?? fallbackEl;
  if (!target || !origin) return;

  // Hormati pengaturan aksesibilitas pengguna (reduced motion)
  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (prefersReduced) {
    bumpCartTarget(target);
    return;
  }

  const from = origin.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  if (from.width === 0 || from.height === 0 || to.width === 0 || to.height === 0) {
    bumpCartTarget(target);
    return;
  }

  const startSize = Math.min(Math.max(Math.min(from.width, from.height) * 0.85, 52), 116);
  const x0 = from.left + from.width / 2;
  const y0 = from.top + from.height / 2;
  const x1 = to.left + to.width / 2;
  const y1 = to.top + to.height / 2;

  // Titik kontrol kurva Bézier kuadratik melengkung ke atas
  const dx = x1 - x0;
  const dy = y1 - y0;
  const distance = Math.hypot(dx, dy);
  const arcLift = Math.min(Math.max(distance * 0.24, 64), 165);
  const cx = x0 + dx * 0.46;
  const cy = Math.max(24, Math.min(y0, y1) - arcLift);

  // Buat elemen kloning mengambang (gambar asli di grid tidak pernah dipindah)
  const ghost = document.createElement('div');
  ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${x0 - startSize / 2}px`,
    top: `${y0 - startSize / 2}px`,
    width: `${startSize}px`,
    height: `${startSize}px`,
    borderRadius: '18px',
    background: imageSrc ? '#ffffff' : '#059669',
    padding: imageSrc ? '6px' : '0',
    boxShadow: '0 16px 36px rgba(15, 23, 42, 0.28), 0 0 0 2px rgba(16, 185, 129, 0.55)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    pointerEvents: 'none',
    zIndex: '9999',
    willChange: 'transform, opacity',
    transformOrigin: 'center center',
    transform: 'translate3d(0, 0, 0) scale(1)',
    opacity: '1',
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

  document.body.appendChild(ghost);

  let finished = false;
  let rafId = 0;

  const finish = () => {
    if (finished) return;
    finished = true;
    if (rafId) cancelAnimationFrame(rafId);
    ghost.remove();
    const latestTarget = findVisibleCartTarget() ?? target;
    bumpCartTarget(latestTarget);
  };

  // Pengaman jika tab di-minimize agar elemen tidak tertinggal di DOM
  const safetyTimer = window.setTimeout(finish, duration + 260);
  const startTime = performance.now();
  const tiltDir = dx >= 0 ? 1 : -1;

  const step = (now: number) => {
    if (finished) return;

    const raw = Math.min((now - startTime) / duration, 1);
    // Ease-in-out cubic untuk akselerasi awal lembut dan mendarat mulus
    const e = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
    const inv = 1 - e;

    const x = inv * inv * x0 + 2 * inv * e * cx + e * e * x1;
    const y = inv * inv * y0 + 2 * inv * e * cy + e * e * y1;
    const scale = Math.max(0.18, 1 - 0.8 * Math.pow(e, 0.9));
    const rotate = tiltDir * 14 * Math.sin(e * Math.PI);
    const opacity = raw < 0.78 ? 1 : Math.max(0, 1 - (raw - 0.78) / 0.22);

    ghost.style.transform = `translate3d(${x - x0}px, ${y - y0}px, 0) scale(${scale}) rotate(${rotate}deg)`;
    ghost.style.opacity = `${opacity}`;

    if (raw < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      window.clearTimeout(safetyTimer);
      finish();
    }
  };

  rafId = requestAnimationFrame(step);
}