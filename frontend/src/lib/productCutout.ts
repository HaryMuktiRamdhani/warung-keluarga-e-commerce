export interface CutoutResult {
  src: string;
  isCutout: boolean;
  aspectRatio: number;
}

const MAX_DIMENSION = 240;
const MAX_CACHE_ENTRIES = 150;
const FETCH_TIMEOUT_MS = 5000;
const FAIL_RETRY_MS = 60_000;
const REVOKE_DELAY_MS = 2500;

const cutoutCache = new Map<string, CutoutResult>();
const objectUrlRegistry = new Set<string>();
const failedCache = new Map<string, number>();
const inFlight = new Map<string, Promise<CutoutResult | null>>();

function clampByte(value: number): number {
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return Math.round(value);
}

function colorDistSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr + dg * dg + db * db;
}

function getLuma(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function getChroma(r: number, g: number, b: number): number {
  return Math.max(r, g, b) - Math.min(r, g, b);
}

function storeInCache(key: string, result: CutoutResult): void {
  if (cutoutCache.has(key)) {
    cutoutCache.delete(key);
  }
  cutoutCache.set(key, result);

  while (cutoutCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cutoutCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldestVal = cutoutCache.get(oldestKey);
    cutoutCache.delete(oldestKey);
    if (oldestVal && objectUrlRegistry.has(oldestVal.src)) {
      const urlToRevoke = oldestVal.src;
      objectUrlRegistry.delete(urlToRevoke);
      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          URL.revokeObjectURL(urlToRevoke);
        }, REVOKE_DELAY_MS);
      }
    }
  }
}

function buildCorsFetchUrl(rawUrl: string): string {
  if (typeof window === 'undefined') return rawUrl;
  const trimmed = rawUrl.trim();
  if (!trimmed) return trimmed;
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed, window.location.href);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return trimmed;
    }

    const isSameOrigin = parsed.origin === window.location.origin;
    const isSigned =
      parsed.searchParams.has('token') ||
      parsed.searchParams.has('signature') ||
      parsed.searchParams.has('X-Amz-Signature') ||
      parsed.searchParams.has('GoogleAccessId');

    if (!isSameOrigin && !isSigned && !parsed.searchParams.has('_cutout')) {
      parsed.searchParams.set('_cutout', '1');
    }
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function fetchAndDecodeImage(url: string): Promise<DecodedImage | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const fetchUrl = buildCorsFetchUrl(url);
    const res = await fetch(fetchUrl, {
      mode: fetchUrl.startsWith('data:') || fetchUrl.startsWith('blob:') ? 'same-origin' : 'cors',
      credentials: 'omit',
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return null;

    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(blob);
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => {
            try {
              bitmap.close();
            } catch {
              // Abaikan jika bitmap sudah ditutup
            }
          },
        };
      } catch {
        // Lanjut ke fallback HTMLImageElement
      }
    }

    const tempObjectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.decoding = 'async';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = tempObjectUrl;
      });
      return {
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        cleanup: () => {
          URL.revokeObjectURL(tempObjectUrl);
        },
      };
    } catch {
      URL.revokeObjectURL(tempObjectUrl);
      return null;
    }
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function canvasToResultUrl(canvas: HTMLCanvasElement): Promise<string> {
  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png'),
    );
    if (blob) {
      const objectUrl = URL.createObjectURL(blob);
      objectUrlRegistry.add(objectUrl);
      return objectUrl;
    }
  }
  return canvas.toDataURL('image/png');
}

async function cropCanvasToBounds(
  sourceCanvas: HTMLCanvasElement,
  data: Uint8ClampedArray,
  w: number,
  h: number,
): Promise<CutoutResult | null> {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    const rowOffset = y * w;
    for (let x = 0; x < w; x++) {
      if (data[(rowOffset + x) * 4 + 3] > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const pad = 4;
  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const outW = cropW + pad * 2;
  const outH = cropH + pad * 2;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return null;

  outCtx.drawImage(sourceCanvas, minX, minY, cropW, cropH, pad, pad, cropW, cropH);
  const src = await canvasToResultUrl(outCanvas);
  return {
    src,
    isCutout: true,
    aspectRatio: outW / outH,
  };
}

async function processImageToCutout(originalUrl: string): Promise<CutoutResult> {
  const fallback: CutoutResult = {
    src: originalUrl,
    isCutout: false,
    aspectRatio: 1,
  };

  const decoded = await fetchAndDecodeImage(originalUrl);
  if (!decoded || decoded.width <= 0 || decoded.height <= 0) {
    failedCache.set(originalUrl, Date.now());
    return fallback;
  }

  try {
    const scale = Math.min(1, MAX_DIMENSION / Math.max(decoded.width, decoded.height));
    const w = Math.max(1, Math.round(decoded.width * scale));
    const h = Math.max(1, Math.round(decoded.height * scale));
    const rawAspect = decoded.width / decoded.height;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { src: originalUrl, isCutout: false, aspectRatio: rawAspect };

    ctx.drawImage(decoded.source, 0, 0, w, h);

    let imageData: ImageData;
    try {
      imageData = ctx.getImageData(0, 0, w, h);
    } catch {
      failedCache.set(originalUrl, Date.now());
      return { src: originalUrl, isCutout: false, aspectRatio: rawAspect };
    }

    const data = imageData.data;
    const total = w * h;

    // 1. Kumpulkan piksel tepi (perimeter) untuk mendeteksi transparansi atau warna latar dominan
    const borderIndices: number[] = [];
    for (let x = 0; x < w; x++) borderIndices.push(x);
    if (h > 1) {
      const bottomStart = (h - 1) * w;
      for (let x = 0; x < w; x++) borderIndices.push(bottomStart + x);
    }
    for (let y = 1; y < h - 1; y++) {
      borderIndices.push(y * w);
      if (w > 1) borderIndices.push(y * w + (w - 1));
    }

    let transparentBorderCount = 0;
    const buckets = new Map<number, { count: number; sumR: number; sumG: number; sumB: number }>();

    for (let i = 0; i < borderIndices.length; i++) {
      const p = borderIndices[i] * 4;
      const a = data[p + 3];
      if (a < 32) {
        transparentBorderCount++;
        continue;
      }
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const bucket = buckets.get(key);
      if (bucket) {
        bucket.count++;
        bucket.sumR += r;
        bucket.sumG += g;
        bucket.sumB += b;
      } else {
        buckets.set(key, { count: 1, sumR: r, sumG: g, sumB: b });
      }
    }

    // Jika gambar sudah PNG/WebP transparan, cukup crop rapat agar bayangan & proporsi presisi
    if (borderIndices.length > 0 && transparentBorderCount / borderIndices.length >= 0.25) {
      const cropped = await cropCanvasToBounds(canvas, data, w, h);
      return cropped ?? { src: originalUrl, isCutout: true, aspectRatio: rawAspect };
    }

    let dominant: { count: number; sumR: number; sumG: number; sumB: number } | null = null;
    buckets.forEach((b) => {
      if (!dominant || b.count > dominant.count) dominant = b;
    });

    if (!dominant) {
      return { src: originalUrl, isCutout: false, aspectRatio: rawAspect };
    }

    const dom = dominant as { count: number; sumR: number; sumG: number; sumB: number };
    const bgR = dom.sumR / dom.count;
    const bgG = dom.sumG / dom.count;
    const bgB = dom.sumB / dom.count;
    const bgLuma = getLuma(bgR, bgG, bgB);
    const bgChroma = getChroma(bgR, bgG, bgB);
    const isLightNeutralBg = bgLuma >= 205 && bgChroma <= 34;

    const matchDistSq = 32 * 32;
    let borderMatched = 0;
    const opaqueBorderCount = borderIndices.length - transparentBorderCount;

    for (let i = 0; i < borderIndices.length; i++) {
      const p = borderIndices[i] * 4;
      if (data[p + 3] < 32) continue;
      if (colorDistSq(data[p], data[p + 1], data[p + 2], bgR, bgG, bgB) <= matchDistSq) {
        borderMatched++;
      }
    }

    const borderMatchRatio = opaqueBorderCount > 0 ? borderMatched / opaqueBorderCount : 0;

    // Tolak foto lifestyle / pemandangan ramai agar tidak merusak objek produk
    if (isLightNeutralBg && borderMatchRatio < 0.62) {
      return { src: originalUrl, isCutout: false, aspectRatio: rawAspect };
    }
    if (!isLightNeutralBg && borderMatchRatio < 0.78) {
      return { src: originalUrl, isCutout: false, aspectRatio: rawAspect };
    }

    // 2. Flood-fill BFS 4-arah dari tepi (aman untuk kemasan susu/beras/tisu berwarna putih di tengah)
    const state = new Uint8Array(total); // 0: belum, 1: background terhapus, 2: batas tepi objek
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const coreDistSq = isLightNeutralBg ? 20 * 20 : 22 * 22;
    const shadowDistSq = 46 * 46;
    const shadowStepSq = 14 * 14;
    const solidEdgeDistSq = 34 * 34;
    const solidStepSq = 12 * 12;

    const isCoreSeed = (r: number, g: number, b: number): boolean => {
      const distSq = colorDistSq(r, g, b, bgR, bgG, bgB);
      if (isLightNeutralBg) {
        return distSq <= coreDistSq && Math.abs(getChroma(r, g, b) - bgChroma) <= 14;
      }
      return distSq <= coreDistSq;
    };

    const canFloodTo = (
      nr: number,
      ng: number,
      nb: number,
      pr: number,
      pg: number,
      pb: number,
    ): boolean => {
      const distBgSq = colorDistSq(nr, ng, nb, bgR, bgG, bgB);
      const stepSq = colorDistSq(nr, ng, nb, pr, pg, pb);
      const nChroma = getChroma(nr, ng, nb);

      if (isLightNeutralBg) {
        if (distBgSq <= coreDistSq && Math.abs(nChroma - bgChroma) <= 14) {
          return true;
        }
        const nLuma = getLuma(nr, ng, nb);
        return nLuma >= 224 && nChroma <= 10 && distBgSq <= shadowDistSq && stepSq <= shadowStepSq;
      }

      if (distBgSq <= coreDistSq) return true;
      return distBgSq <= solidEdgeDistSq && stepSq <= solidStepSq;
    };

    for (let i = 0; i < borderIndices.length; i++) {
      const idx = borderIndices[i];
      if (state[idx] !== 0) continue;
      const p = idx * 4;
      if (data[p + 3] < 32 || isCoreSeed(data[p], data[p + 1], data[p + 2])) {
        state[idx] = 1;
        queue[tail++] = idx;
      }
    }

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % w;
      const y = (idx - x) / w;
      const pp = idx * 4;
      const pa = data[pp + 3];
      const pr = pa < 32 ? bgR : data[pp];
      const pg = pa < 32 ? bgG : data[pp + 1];
      const pb = pa < 32 ? bgB : data[pp + 2];

      // Kiri
      if (x > 0) {
        const nIdx = idx - 1;
        if (state[nIdx] === 0) {
          const np = nIdx * 4;
          if (data[np + 3] < 32 || canFloodTo(data[np], data[np + 1], data[np + 2], pr, pg, pb)) {
            state[nIdx] = 1;
            queue[tail++] = nIdx;
          } else {
            state[nIdx] = 2;
          }
        }
      }
      // Kanan
      if (x < w - 1) {
        const nIdx = idx + 1;
        if (state[nIdx] === 0) {
          const np = nIdx * 4;
          if (data[np + 3] < 32 || canFloodTo(data[np], data[np + 1], data[np + 2], pr, pg, pb)) {
            state[nIdx] = 1;
            queue[tail++] = nIdx;
          } else {
            state[nIdx] = 2;
          }
        }
      }
      // Atas
      if (y > 0) {
        const nIdx = idx - w;
        if (state[nIdx] === 0) {
          const np = nIdx * 4;
          if (data[np + 3] < 32 || canFloodTo(data[np], data[np + 1], data[np + 2], pr, pg, pb)) {
            state[nIdx] = 1;
            queue[tail++] = nIdx;
          } else {
            state[nIdx] = 2;
          }
        }
      }
      // Bawah
      if (y < h - 1) {
        const nIdx = idx + w;
        if (state[nIdx] === 0) {
          const np = nIdx * 4;
          if (data[np + 3] < 32 || canFloodTo(data[np], data[np + 1], data[np + 2], pr, pg, pb)) {
            state[nIdx] = 1;
            queue[tail++] = nIdx;
          } else {
            state[nIdx] = 2;
          }
        }
      }
    }

    // 3. Terapkan alpha=0 pada background + dekontaminasi warna/feathering 1px tepi objek (hapus halo putih di dark mode)
    const featherMin = isLightNeutralBg ? 20 : 22;
    const featherMax = isLightNeutralBg ? 74 : 56;
    let opaqueCount = 0;

    for (let i = 0; i < total; i++) {
      const p = i * 4;
      const s = state[i];

      if (s === 1) {
        data[p + 3] = 0;
        continue;
      }

      if (s === 2 && data[p + 3] > 0) {
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const a = data[p + 3];
        const dist = Math.sqrt(colorDistSq(r, g, b, bgR, bgG, bgB));
        const chroma = getChroma(r, g, b);

        if (dist <= featherMin + 4 && (!isLightNeutralBg || Math.abs(chroma - bgChroma) <= 18)) {
          data[p + 3] = 0;
          continue;
        }

        if (dist < featherMax) {
          const t = Math.max(0.08, Math.min(1, (dist - featherMin) / (featherMax - featherMin)));
          const denom = Math.max(t, 0.2);
          data[p] = clampByte((r - (1 - t) * bgR) / denom);
          data[p + 1] = clampByte((g - (1 - t) * bgG) / denom);
          data[p + 2] = clampByte((b - (1 - t) * bgB) / denom);
          data[p + 3] = clampByte(a * t);
        }
      }

      if (data[p + 3] > 20) {
        opaqueCount++;
      }
    }

    const opaqueRatio = opaqueCount / total;
    if (opaqueRatio < 0.06 || opaqueRatio > 0.985) {
      return { src: originalUrl, isCutout: false, aspectRatio: rawAspect };
    }

    ctx.putImageData(imageData, 0, 0);
    const cropped = await cropCanvasToBounds(canvas, data, w, h);
    if (!cropped) {
      return { src: originalUrl, isCutout: false, aspectRatio: rawAspect };
    }

    return cropped;
  } finally {
    decoded.cleanup();
  }
}

export function getCachedCutout(imageUrl: string | null | undefined): CutoutResult | null {
  const key = imageUrl?.trim();
  if (!key) return null;
  return cutoutCache.get(key) ?? null;
}

export function resolveProductCutout(
  imageUrl: string | null | undefined,
): Promise<CutoutResult | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }

  const key = imageUrl?.trim();
  if (!key) return Promise.resolve(null);

  const cached = cutoutCache.get(key);
  if (cached) return Promise.resolve(cached);

  const lastFail = failedCache.get(key);
  if (lastFail && Date.now() - lastFail < FAIL_RETRY_MS) {
    return Promise.resolve({ src: key, isCutout: false, aspectRatio: 1 });
  }

  const existingPromise = inFlight.get(key);
  if (existingPromise) return existingPromise;

  const task = processImageToCutout(key)
    .then((result) => {
      if (result.isCutout) {
        failedCache.delete(key);
        storeInCache(key, result);
      } else if (!failedCache.has(key)) {
        // Cache hasil foto lifestyle (bukan error jaringan) supaya tidak diproses ulang
        storeInCache(key, result);
      }
      return result;
    })
    .catch(() => {
      failedCache.set(key, Date.now());
      return { src: key, isCutout: false, aspectRatio: 1 };
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, task);
  return task;
}

export function preloadProductCutout(imageUrl: string | null | undefined): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const key = imageUrl?.trim();
  if (!key) return;
  if (cutoutCache.has(key) || inFlight.has(key)) return;
  const lastFail = failedCache.get(key);
  if (lastFail && Date.now() - lastFail < FAIL_RETRY_MS) return;
  void resolveProductCutout(key);
}