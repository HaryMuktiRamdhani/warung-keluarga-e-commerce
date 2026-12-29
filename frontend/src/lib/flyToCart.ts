import { getCachedCutout, resolveProductCutout, type CutoutResult } from './productCutout';

export type RectLike = Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'>;

export interface FlyToCartOptions {
  /** Elemen gambar produk (<img>) sebagai titik awal animasi */
  sourceEl?: HTMLElement | null;
  /** Snapshot rect awal (misalnya saat modal produk langsung ditutup setelah klik Tambah) */
  sourceRect?: RectLike | null;
  /** URL gambar produk untuk kloning cutout transparan */
  imageSrc?: string | null;
  /** Elemen cadangan jika sourceEl belum siap (misal tombol +) */
  fallbackEl?: HTMLElement | null;
  /** Durasi terbang dalam milidetik (default 640ms) */
  duration?: number;
}

export interface FlyFromCartOptions {
  /** Elemen gambar produk (<img>) tujuan animasi kembali ke katalog */
  destEl?: HTMLElement | null;
  /** Snapshot rect tujuan jika destEl berpotensi ter-unmount */
  destRect?: RectLike | null;
  /** Elemen kartu/frame gambar produk yang diberi efek bounce saat mendarat */
  pulseEl?: HTMLElement | null;
  /** URL gambar produk untuk kloning cutout transparan */
  imageSrc?: string | null;
  /** Elemen cadangan jika destEl belum siap (misal tombol -) */
  fallbackEl?: HTMLElement | null;
  /** Durasi terbang dalam milidetik (default 620ms) */
  duration?: number;
}

type CartBumpDirection = 'add' | 'remove';

function isValidRect(rect: RectLike | null | undefined): rect is RectLike {
  return Boolean(rect && rect.width > 0 && rect.height > 0);
}

function getElementRect(el: HTMLElement | null | undefined): RectLike | null {
  if (!el || !el.isConnected) return null;
  const rect = el.getBoundingClientRect();
  return isValidRect(rect) ? rect : null;
}

function resolveRect(
  primaryEl: HTMLElement | null | undefined,
  snapshotRect: RectLike | null | undefined,
  fallbackEl: HTMLElement | null | undefined,
): RectLike | null {
  return (
    getElementRect(primaryEl) ??
    (isValidRect(snapshotRect) ? snapshotRect : null) ??
    getElementRect(fallbackEl)
  );
}

function isElementVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return true;
  }
  const style = window.getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

function findVisibleCartTarget(): HTMLElement | null {
  if (typeof document === 'undefined') return null;

  const primary = Array.from(
    document.querySelectorAll<HTMLElement>('[data-cart-target="true"]'),
  );
  for (const el of primary) {
    if (isElementVisible(el)) return el;
  }

  const fallback = Array.from(
    document.querySelectorAll<HTMLElement>('[data-cart-target-fallback="true"]'),
  );
  for (const el of fallback) {
    if (isElementVisible(el)) return el;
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
  ring.setAttribute('data-fly-ripple', 'true');
  Object.assign(ring.style, {
    position: 'fixed',
    left: `${rect.left + rect.width / 2 - baseSize / 2}px`,
    top: `${rect.top + rect.height / 2 - baseSize / 2}px`,
    width: `${baseSize}px`,
    height: `${baseSize}px`,
    borderRadius: '9999px',
    border: `2px solid ${color}`,
    background: 'transparent',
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

    // 2. Efek pop pada angka badge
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

function computeBoxSize(baseSize: number, aspectRatio: number): { width: number; height: number } {
  const safeAspect = Math.min(Math.max(Number.isFinite(aspectRatio) ? aspectRatio : 1, 0.35), 2.8);
  if (safeAspect >= 1) {
    return {
      width: baseSize,
      height: Math.max(24, Math.round(baseSize / safeAspect)),
    };
  }
  return {
    width: Math.max(24, Math.round(baseSize * safeAspect)),
    height: baseSize,
  };
}

function applyImageStyle(img: HTMLImageElement, result: CutoutResult, accent: CartBumpDirection) {
  const isAdd = accent === 'add';
  Object.assign(img.style, {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    display: 'block',
    margin: '0',
    padding: '0',
    border: 'none',
    outline: 'none',
    background: 'transparent',
    boxShadow: 'none',
    borderRadius: result.isCutout ? '0' : '12px',
    filter: result.isCutout
      ? isAdd
        ? 'drop-shadow(0 14px 20px rgba(15, 23, 42, 0.30))'
        : 'drop-shadow(0 14px 20px rgba(245, 158, 11, 0.34))'
      : 'drop-shadow(0 12px 18px rgba(15, 23, 42, 0.24))',
    pointerEvents: 'none',
    userSelect: 'none',
  });
}

interface GhostInstance {
  el: HTMLDivElement;
  img: HTMLImageElement | null;
}

function createGhostElement(
  centerX: number,
  centerY: number,
  baseSize: number,
  imageSrc: string | null | undefined,
  accent: CartBumpDirection,
  initialScale: number,
  initialOpacity: number,
): GhostInstance {
  const ghost = document.createElement('div');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.setAttribute('data-fly-ghost', 'true');

  const trimmedSrc = imageSrc?.trim() || null;

  if (trimmedSrc) {
    const cached = getCachedCutout(trimmedSrc);
    const activeResult: CutoutResult = cached ?? {
      src: trimmedSrc,
      isCutout: false,
      aspectRatio: 1,
    };
    const { width, height } = computeBoxSize(baseSize, activeResult.aspectRatio);

    Object.assign(ghost.style, {
      position: 'fixed',
      left: `${centerX - width / 2}px`,
      top: `${centerY - height / 2}px`,
      width: `${width}px`,
      height: `${height}px`,
      margin: '0',
      padding: '0',
      border: 'none',
      outline: 'none',
      borderRadius: '0',
      background: 'transparent',
      boxShadow: 'none',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'visible',
      pointerEvents: 'none',
      zIndex: '9999',
      willChange: 'transform, opacity',
      transformOrigin: 'center center',
      transform: `translate3d(0, 0, 0) scale(${initialScale})`,
      opacity: `${initialOpacity}`,
    });

    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => {
      img.style.opacity = '0';
    };
    applyImageStyle(img, activeResult, accent);
    img.src = activeResult.src;
    ghost.appendChild(img);

    return { el: ghost, img };
  }

  const isAdd = accent === 'add';
  const fallbackBg = isAdd ? '#059669' : '#f59e0b';
  const iconSize = Math.min(Math.max(baseSize * 0.62, 44), 56);

  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${centerX - iconSize / 2}px`,
    top: `${centerY - iconSize / 2}px`,
    width: `${iconSize}px`,
    height: `${iconSize}px`,
    margin: '0',
    padding: '0',
    border: 'none',
    outline: 'none',
    borderRadius: '9999px',
    background: fallbackBg,
    boxShadow: isAdd
      ? '0 12px 28px rgba(5, 150, 105, 0.38)'
      : '0 12px 28px rgba(245, 158, 11, 0.42)',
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

  ghost.innerHTML =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>';

  return { el: ghost, img: null };
}

function attachCutoutUpgrade(
  ghost: GhostInstance,
  imageSrc: string | null | undefined,
  anchorX: number,
  anchorY: number,
  baseSize: number,
  accent: CartBumpDirection,
  isDone: () => boolean,
) {
  const trimmed = imageSrc?.trim();
  if (!trimmed || !ghost.img) return;
  if (getCachedCutout(trimmed)) return;

  void resolveProductCutout(trimmed).then((resolved) => {
    if (isDone() || !resolved || !ghost.el.isConnected || !ghost.img) return;
    if (!resolved.isCutout) return;

    const { width, height } = computeBoxSize(baseSize, resolved.aspectRatio);
    ghost.el.style.left = `${anchorX - width / 2}px`;
    ghost.el.style.top = `${anchorY - height / 2}px`;
    ghost.el.style.width = `${width}px`;
    ghost.el.style.height = `${height}px`;
    applyImageStyle(ghost.img, resolved, accent);
    ghost.img.src = resolved.src;
  });
}

/**
 * Animasi siluet produk terbang melengkung dari katalog -> ikon Keranjang di Navbar.
 */
export function flyToCart({
  sourceEl = null,
  sourceRect = null,
  imageSrc,
  fallbackEl = null,
  duration = 640,
}: FlyToCartOptions) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const target = findVisibleCartTarget();
  const from = resolveRect(sourceEl, sourceRect, fallbackEl);
  if (!target || !from) return;

  if (prefersReducedMotion()) {
    bumpCartTarget(target, 'add');
    return;
  }

  const to = target.getBoundingClientRect();
  if (to.width === 0 || to.height === 0) {
    bumpCartTarget(target, 'add');
    return;
  }

  const resolvedImageSrc =
    imageSrc?.trim() ||
    (sourceEl instanceof HTMLImageElement ? sourceEl.currentSrc || sourceEl.src : null) ||
    null;

  const startSize = Math.min(Math.max(Math.min(from.width, from.height) * 0.9, 58), 118);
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

  const ghost = createGhostElement(x0, y0, startSize, resolvedImageSrc, 'add', 1, 1);
  document.body.appendChild(ghost.el);

  let finished = false;
  let rafId = 0;

  const finish = () => {
    if (finished) return;
    finished = true;
    if (rafId) cancelAnimationFrame(rafId);
    window.clearTimeout(safetyTimer);
    ghost.el.remove();
    const latestTarget = findVisibleCartTarget() ?? target;
    bumpCartTarget(latestTarget, 'add');
  };

  attachCutoutUpgrade(ghost, resolvedImageSrc, x0, y0, startSize, 'add', () => finished);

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

    ghost.el.style.transform = `translate3d(${x - x0}px, ${y - y0}px, 0) scale(${scale}) rotate(${rotate}deg)`;
    ghost.el.style.opacity = `${opacity}`;

    if (raw < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      finish();
    }
  };

  rafId = requestAnimationFrame(step);
}

/**
 * Animasi siluet produk terbang balik melengkung dari ikon Keranjang di Navbar -> kartu produk di katalog.
 */
export function flyFromCart({
  destEl = null,
  destRect = null,
  pulseEl = null,
  imageSrc,
  fallbackEl = null,
  duration = 620,
}: FlyFromCartOptions) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const originCart = findVisibleCartTarget();
  const to = resolveRect(destEl, destRect, fallbackEl);
  const landingPulseTarget = pulseEl ?? destEl ?? fallbackEl;
  if (!originCart || !to) return;

  // Picu animasi pop-out pada ikon keranjang & badge tepat saat item keluar
  bumpCartTarget(originCart, 'remove');

  if (prefersReducedMotion()) {
    if (landingPulseTarget) pulseProductTarget(landingPulseTarget);
    return;
  }

  const from = originCart.getBoundingClientRect();
  if (from.width === 0 || from.height === 0) {
    if (landingPulseTarget) pulseProductTarget(landingPulseTarget);
    return;
  }

  const resolvedImageSrc =
    imageSrc?.trim() ||
    (destEl instanceof HTMLImageElement ? destEl.currentSrc || destEl.src : null) ||
    null;

  const endSize = Math.min(Math.max(Math.min(to.width, to.height) * 0.9, 58), 118);
  const x0 = from.left + from.width / 2;
  const y0 = from.top + from.height / 2;
  const x1 = to.left + to.width / 2;
  const y1 = to.top + to.height / 2;

  const dx = x1 - x0;
  const dy = y1 - y0;
  const bowX = Math.abs(dx) < 90 ? -64 : 0;
  const cx = dy >= 0 ? x0 + dx * 0.6 + bowX : x0 + dx * 0.5;
  const cy = dy >= 0 ? y0 + dy * 0.2 : Math.max(20, Math.min(y0, y1) - 48);

  const ghost = createGhostElement(x0, y0, endSize, resolvedImageSrc, 'remove', 0.24, 0.4);
  document.body.appendChild(ghost.el);

  let finished = false;
  let rafId = 0;

  const finish = () => {
    if (finished) return;
    finished = true;
    if (rafId) cancelAnimationFrame(rafId);
    window.clearTimeout(safetyTimer);
    ghost.el.remove();
    if (landingPulseTarget && landingPulseTarget.isConnected) {
      pulseProductTarget(landingPulseTarget);
    }
  };

  attachCutoutUpgrade(ghost, resolvedImageSrc, x0, y0, endSize, 'remove', () => finished);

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

    ghost.el.style.transform = `translate3d(${x - x0}px, ${y - y0}px, 0) scale(${scale}) rotate(${rotate}deg)`;
    ghost.el.style.opacity = `${opacity}`;

    if (raw < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      finish();
    }
  };

  rafId = requestAnimationFrame(step);
}