'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import Link from 'next/link';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowUpRight,
  Banknote,
  Check,
  ChevronDown,
  Clock,
  Compass,
  Copy,
  Crosshair,
  ExternalLink,
  Fuel,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Maximize2,
  MessageCircle,
  Minimize2,
  Navigation,
  ParkingCircle,
  Phone,
  ShoppingBag,
  Store,
  Truck,
} from 'lucide-react';
import { MapSection } from '@/components/ui/MapSection';
import { apiFetch } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import { site, waLink } from '@/lib/site';

type MapViewportMode = 'map' | 'radar';
type CoordSource = 'gps' | 'manual';
type CopyTarget = 'address' | 'coords' | null;

interface RawStoreSettings {
  store_lat?: number | string | null;
  store_lng?: number | string | null;
  max_delivery_km?: number | string | null;
  base_shipping_fee?: number | string | null;
  fee_per_km?: number | string | null;
  free_shipping_min_subtotal?: number | string | null;
  cod_max_km?: number | string | null;
  cod_max_amount?: number | string | null;
}

interface NormalizedStoreSettings {
  storeLat: number | null;
  storeLng: number | null;
  maxDeliveryKm: number | null;
  baseShippingFee: number | null;
  feePerKm: number | null;
  freeShippingMinSubtotal: number | null;
  codMaxKm: number | null;
  codMaxAmount: number | null;
}

interface RawShippingEstimateResponse {
  distance_km?: number | string | null;
  shipping_fee?: number | string | null;
  allowed?: boolean | number | string | null;
  reason?: string | null;
  cod_allowed?: boolean | number | string | null;
  cod_max_km?: number | string | null;
  cod_max_amount?: number | string | null;
}

interface NormalizedEstimate {
  distanceKm: number;
  shippingFee: number;
  allowed: boolean;
  reason: string | null;
  codAllowed: boolean;
  codMaxKm: number | null;
  codMaxAmount: number | null;
}

interface CheckedCoords {
  lat: number;
  lng: number;
  accuracyM: number | null;
  source: CoordSource;
  checkedAtMs: number;
}

interface StoreOpenStatus {
  todayIndex: number;
  isOpen: boolean;
  label: string;
  detail: string;
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const DAY_NAME_TO_INDEX: Record<string, number> = {
  minggu: 0,
  ahad: 0,
  senin: 1,
  selasa: 2,
  rabu: 3,
  kamis: 4,
  jumat: 5,
  sabtu: 6,
};

const EN_WEEKDAY_TO_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const CARDINAL_LABELS = [
  'Utara',
  'Timur Laut',
  'Timur',
  'Tenggara',
  'Selatan',
  'Barat Daya',
  'Barat',
  'Barat Laut',
] as const;

const BASE_SUBTOTAL_PRESETS = [25_000, 50_000, 100_000] as const;
const FALLBACK_MAX_DELIVERY_KM = 5;
const FALLBACK_COD_MAX_KM = 3;
const FALLBACK_COD_MAX_AMOUNT = 150_000;

function toFiniteNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function toBoolean(value: boolean | number | string | null | undefined): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1' || normalized === 'yes';
  }
  return false;
}

function normalizeSettings(raw: RawStoreSettings | null | undefined): NormalizedStoreSettings | null {
  if (!raw || typeof raw !== 'object') return null;
  const storeLat = toFiniteNumber(raw.store_lat);
  const storeLng = toFiniteNumber(raw.store_lng);
  const validCoords =
    storeLat !== null &&
    storeLng !== null &&
    storeLat >= -90 &&
    storeLat <= 90 &&
    storeLng >= -180 &&
    storeLng <= 180;

  return {
    storeLat: validCoords ? storeLat : null,
    storeLng: validCoords ? storeLng : null,
    maxDeliveryKm: toFiniteNumber(raw.max_delivery_km),
    baseShippingFee: toFiniteNumber(raw.base_shipping_fee),
    feePerKm: toFiniteNumber(raw.fee_per_km),
    freeShippingMinSubtotal: toFiniteNumber(raw.free_shipping_min_subtotal),
    codMaxKm: toFiniteNumber(raw.cod_max_km),
    codMaxAmount: toFiniteNumber(raw.cod_max_amount),
  };
}

function normalizeEstimate(raw: RawShippingEstimateResponse | null | undefined): NormalizedEstimate | null {
  if (!raw || typeof raw !== 'object') return null;
  const distanceKm = toFiniteNumber(raw.distance_km);
  const shippingFee = toFiniteNumber(raw.shipping_fee);
  if (distanceKm === null || shippingFee === null) return null;

  return {
    distanceKm: Math.max(0, distanceKm),
    shippingFee: Math.max(0, shippingFee),
    allowed: toBoolean(raw.allowed),
    reason: typeof raw.reason === 'string' && raw.reason.trim() ? raw.reason.trim() : null,
    codAllowed: toBoolean(raw.cod_allowed),
    codMaxKm: toFiniteNumber(raw.cod_max_km),
    codMaxAmount: toFiniteNumber(raw.cod_max_amount),
  };
}

function formatCompactRupiah(amount: number): string {
  if (amount >= 1_000_000) {
    const juta = amount / 1_000_000;
    const text = Number.isInteger(juta) ? String(juta) : juta.toFixed(1).replace('.', ',');
    return `Rp${text}jt`;
  }
  if (amount >= 1_000 && amount % 1_000 === 0) {
    return `Rp${amount / 1_000}rb`;
  }
  return formatRupiah(amount);
}

function formatDistanceId(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(2).replace('.', ',')} km`;
}

function getWibParts(date: Date): { dayIndex: number; minutes: number; clockText: string } {
  try {
    const weekdayText = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta',
      weekday: 'short',
    }).format(date);
    const timeParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);

    const hour = Number(timeParts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
    const minute = Number(timeParts.find((p) => p.type === 'minute')?.value ?? '0');
    const second = Number(timeParts.find((p) => p.type === 'second')?.value ?? '0');
    const pad = (n: number) => String(n).padStart(2, '0');

    return {
      dayIndex: EN_WEEKDAY_TO_INDEX[weekdayText] ?? date.getDay(),
      minutes: hour * 60 + minute,
      clockText: `${pad(hour)}:${pad(minute)}:${pad(second)} WIB`,
    };
  } catch {
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      dayIndex: date.getDay(),
      minutes: date.getHours() * 60 + date.getMinutes(),
      clockText: `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`,
    };
  }
}

function formatShortTimeWib(ms: number): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(ms));
    const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
    const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
    return `${hour}:${minute} WIB`;
  } catch {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

function matchesScheduleDay(hariLabel: string, dayIndex: number): boolean {
  const clean = hariLabel
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[–—−]/g, '-')
    .trim();

  if (clean.includes('setiap hari') || clean.includes('tiap hari')) return true;

  const rangeMatch =
    /\b(minggu|ahad|senin|selasa|rabu|kamis|jumat|sabtu)\s*(?:-|s\/d|sd|sampai|hingga)\s*(minggu|ahad|senin|selasa|rabu|kamis|jumat|sabtu)\b/.exec(
      clean,
    );

  if (rangeMatch) {
    const start = DAY_NAME_TO_INDEX[rangeMatch[1]];
    const end = DAY_NAME_TO_INDEX[rangeMatch[2]];
    if (start !== undefined && end !== undefined) {
      if (start <= end) return dayIndex >= start && dayIndex <= end;
      return dayIndex >= start || dayIndex <= end;
    }
  }

  const tokens = clean.split(/[^a-z]+/);
  return tokens.some((tok) => DAY_NAME_TO_INDEX[tok] === dayIndex);
}

function evaluateStoreStatus(date: Date): StoreOpenStatus {
  const { dayIndex, minutes } = getWibParts(date);
  const todayEntry = site.jamOperasional.find((item) => matchesScheduleDay(item.hari, dayIndex));

  if (!todayEntry) {
    return { todayIndex: dayIndex, isOpen: false, label: 'Tutup', detail: 'Di luar jadwal' };
  }

  const jamClean = todayEntry.jam.toLowerCase().trim();
  if (jamClean.includes('tutup') || jamClean.includes('libur')) {
    return { todayIndex: dayIndex, isOpen: false, label: 'Tutup', detail: 'Hari ini libur' };
  }
  if (jamClean.includes('24 jam')) {
    return { todayIndex: dayIndex, isOpen: true, label: 'Buka 24 jam', detail: 'Layanan penuh' };
  }

  const times = Array.from(jamClean.matchAll(/(\d{1,2})[.:](\d{2})/g));
  if (times.length >= 2) {
    const openH = Number(times[0][1]);
    const openM = Number(times[0][2]);
    const closeH = Number(times[1][1]);
    const closeM = Number(times[1][2]);

    const openValid = (openH >= 0 && openH < 24 && openM >= 0 && openM < 60) || (openH === 24 && openM === 0);
    const closeValid =
      (closeH >= 0 && closeH < 24 && closeM >= 0 && closeM < 60) || (closeH === 24 && closeM === 0);

    if (openValid && closeValid) {
      const openMinutes = openH * 60 + openM;
      const closeMinutes = closeH * 60 + closeM;
      const openLabel = `${String(openH).padStart(2, '0')}.${String(openM).padStart(2, '0')}`;
      const closeLabel = `${String(closeH).padStart(2, '0')}.${String(closeM).padStart(2, '0')}`;

      const isOpen =
        closeMinutes >= openMinutes
          ? minutes >= openMinutes && minutes < closeMinutes
          : minutes >= openMinutes || minutes < closeMinutes;

      return {
        todayIndex: dayIndex,
        isOpen,
        label: isOpen ? 'Buka' : 'Tutup',
        detail: isOpen ? `s/d ${closeLabel}` : `Buka ${openLabel}`,
      };
    }
  }

  return {
    todayIndex: dayIndex,
    isOpen: false,
    label: 'Jadwal',
    detail: todayEntry.jam,
  };
}

function parseCoordinateInput(raw: string): { lat: number; lng: number } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Mendukung URL Google Maps (@lat,lng atau q=lat,lng atau ll=lat,lng) serta input "lat, lng"
  const urlMatch = /(?:@|[?&](?:q|ll|query|destination)=)(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/.exec(
    trimmed,
  );
  const directMatch = /^(-?\d{1,3}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(trimmed);
  const match = urlMatch ?? directMatch;
  if (!match) return null;

  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const radiusKm = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return radiusKm * c;
}

function initialBearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lng2 - lng1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function bearingToCardinal(deg: number): string {
  return CARDINAL_LABELS[Math.round(deg / 45) % 8];
}

function fallbackCopyText(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}

interface CoverageRadarProps {
  storeLat: number | null;
  storeLng: number | null;
  maxDeliveryKm: number;
  codMaxKm: number;
  userCoords: CheckedCoords | null;
  estimate: NormalizedEstimate | null;
}

function CoverageRadar({
  storeLat,
  storeLng,
  maxDeliveryKm,
  codMaxKm,
  userCoords,
  estimate,
}: CoverageRadarProps) {
  const gridPatternId = useId();
  const cx = 200;
  const cy = 200;
  const maxPlotRadius = 152;

  const hasVector =
    storeLat !== null && storeLng !== null && userCoords !== null;

  const vector = useMemo(() => {
    if (!hasVector) return null;
    const straightKm = haversineKm(storeLat, storeLng, userCoords.lat, userCoords.lng);
    const bearingDeg = initialBearingDeg(storeLat, storeLng, userCoords.lat, userCoords.lng);
    return { straightKm, bearingDeg };
  }, [hasVector, storeLat, storeLng, userCoords]);

  const effectiveMaxKm = Math.max(maxDeliveryKm, 0.5);
  const safeCodKm = Math.min(Math.max(codMaxKm, 0), effectiveMaxKm);

  // Skala menyesuaikan otomatis bila posisi pelanggan di luar radius antar
  const plotDistanceRef = vector ? vector.straightKm : 0;
  const radarScaleKm = Math.max(effectiveMaxKm * 1.15, plotDistanceRef * 1.18);

  const kmToRadius = (km: number) => (km / radarScaleKm) * maxPlotRadius;
  const deliveryRadiusPx = kmToRadius(effectiveMaxKm);
  const codRadiusPx = safeCodKm > 0 ? kmToRadius(safeCodKm) : 0;
  const midRefKm = effectiveMaxKm / 2;
  const showMidRing = Math.abs(kmToRadius(midRefKm) - codRadiusPx) > 20 && kmToRadius(midRefKm) > 26;
  const showCodLabel = codRadiusPx >= 30 && Math.abs(deliveryRadiusPx - codRadiusPx) >= 24;

  const userPoint = useMemo(() => {
    if (!vector) return null;
    if (vector.straightKm < 0.01) return { x: cx, y: cy };
    const r = Math.min(kmToRadius(vector.straightKm), maxPlotRadius);
    const rad = (vector.bearingDeg * Math.PI) / 180;
    return {
      x: cx + r * Math.sin(rad),
      y: cy - r * Math.cos(rad),
    };
  }, [vector, radarScaleKm]);

  const isOutOfRange = estimate !== null && !estimate.allowed;

  return (
    <div className="relative flex h-full min-h-[360px] w-full flex-col items-center justify-center overflow-hidden bg-[#F4F6F9] px-4 py-6 dark:bg-[#0C1116] lg:min-h-[430px]">
      <svg
        viewBox="0 0 400 400"
        className="w-full max-w-[390px] select-none"
        role="img"
        aria-label={`Radar jangkauan pengantaran ${site.namaWarung} radius ${effectiveMaxKm} kilometer`}
      >
        <defs>
          <pattern
            id={gridPatternId}
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              className="stroke-black/[0.04] dark:stroke-white/[0.04]"
              strokeWidth="1"
            />
          </pattern>
        </defs>

        {/* Grid koordinat halus */}
        <circle
          cx={cx}
          cy={cy}
          r={maxPlotRadius + 14}
          fill={`url(#${gridPatternId})`}
          className="stroke-black/[0.06] dark:stroke-white/[0.07]"
          strokeWidth="1"
        />

        {/* Sumbu Utara-Selatan & Barat-Timur */}
        <line
          x1={cx}
          y1={cy - maxPlotRadius - 14}
          x2={cx}
          y2={cy + maxPlotRadius + 14}
          className="stroke-black/[0.08] dark:stroke-white/[0.08]"
          strokeWidth="1"
        />
        <line
          x1={cx - maxPlotRadius - 14}
          y1={cy}
          x2={cx + maxPlotRadius + 14}
          y2={cy}
          className="stroke-black/[0.08] dark:stroke-white/[0.08]"
          strokeWidth="1"
        />

        {/* Label arah mata angin */}
        <text
          x={cx}
          y={cy - maxPlotRadius - 21}
          textAnchor="middle"
          className="fill-slate-500 font-mono text-[10px] font-semibold tracking-widest dark:fill-slate-400"
        >
          U
        </text>
        <text
          x={cx}
          y={cy + maxPlotRadius + 30}
          textAnchor="middle"
          className="fill-slate-400 font-mono text-[10px] font-medium dark:fill-slate-500"
        >
          S
        </text>
        <text
          x={cx + maxPlotRadius + 24}
          y={cy + 3.5}
          textAnchor="middle"
          className="fill-slate-400 font-mono text-[10px] font-medium dark:fill-slate-500"
        >
          T
        </text>
        <text
          x={cx - maxPlotRadius - 24}
          y={cy + 3.5}
          textAnchor="middle"
          className="fill-slate-400 font-mono text-[10px] font-medium dark:fill-slate-500"
        >
          B
        </text>

        {/* Zona Antar Maksimal */}
        <circle
          cx={cx}
          cy={cy}
          r={deliveryRadiusPx}
          className="fill-[#141A21]/[0.025] stroke-[#141A21]/30 dark:fill-white/[0.03] dark:stroke-white/25"
          strokeWidth="1.25"
        />

        {/* Ring referensi setengah jarak */}
        {showMidRing && (
          <circle
            cx={cx}
            cy={cy}
            r={kmToRadius(midRefKm)}
            fill="none"
            className="stroke-black/[0.07] dark:stroke-white/[0.07]"
            strokeWidth="1"
          />
        )}

        {/* Zona COD */}
        {codRadiusPx > 0 && (
          <circle
            cx={cx}
            cy={cy}
            r={codRadiusPx}
            className="fill-[#F5C242]/[0.09] stroke-[#B8890D]/65 dark:fill-[#F5C242]/[0.08] dark:stroke-[#F5C242]/60"
            strokeWidth="1.25"
            strokeDasharray="4 4"
          />
        )}

        {/* Label Ring Jarak */}
        <text
          x={cx + 6}
          y={cy - deliveryRadiusPx + 13}
          className="fill-slate-600 font-mono text-[9.5px] font-semibold dark:fill-slate-300"
        >
          Antar {effectiveMaxKm} km
        </text>
        {showCodLabel && (
          <text
            x={cx + 6}
            y={cy - codRadiusPx + 13}
            className="fill-[#8E6A0A] font-mono text-[9.5px] font-semibold dark:fill-[#F5C242]"
          >
            COD {safeCodKm} km
          </text>
        )}

        {/* Garis Vektor ke Posisi Pelanggan */}
        {userPoint && vector && vector.straightKm >= 0.01 && (
          <line
            x1={cx}
            y1={cy}
            x2={userPoint.x}
            y2={userPoint.y}
            className={
              isOutOfRange
                ? 'stroke-rose-600/75 dark:stroke-rose-400/75'
                : 'stroke-[#8E6A0A] dark:stroke-[#F5C242]'
            }
            strokeWidth="1.75"
            strokeDasharray="5 3"
          />
        )}

        {/* Titik Warung (Pusat) */}
        <circle
          cx={cx}
          cy={cy}
          r={11}
          className="fill-[#141A21]/10 dark:fill-white/10"
        />
        <circle
          cx={cx}
          cy={cy}
          r={5.5}
          className="fill-[#141A21] stroke-white dark:fill-white dark:stroke-[#0C1116]"
          strokeWidth="2"
        />

        {/* Titik Posisi Pelanggan */}
        {userPoint && (
          <g>
            <circle
              cx={userPoint.x}
              cy={userPoint.y}
              r={10}
              className={
                isOutOfRange
                  ? 'fill-rose-500/20 dark:fill-rose-400/20'
                  : 'fill-[#F5C242]/30'
              }
            />
            <circle
              cx={userPoint.x}
              cy={userPoint.y}
              r={4.5}
              className={
                isOutOfRange
                  ? 'fill-rose-600 stroke-white dark:fill-rose-400 dark:stroke-[#0C1116]'
                  : 'fill-[#B8890D] stroke-white dark:fill-[#F5C242] dark:stroke-[#0C1116]'
              }
              strokeWidth="1.75"
            />
          </g>
        )}
      </svg>

      {/* Legenda & Readout Singkat Bawah Radar */}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-[#141A21] dark:bg-white" />
          Titik warung
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full border border-dashed border-[#8E6A0A] bg-[#F5C242]/35 dark:border-[#F5C242]" />
          Zona COD
        </span>
        {userCoords && (
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
            <span
              className={`size-2 rounded-full ${
                isOutOfRange
                  ? 'bg-rose-600 dark:bg-rose-400'
                  : 'bg-[#B8890D] dark:bg-[#F5C242]'
              }`}
            />
            {vector ? (
              vector.straightKm < 0.01 ? (
                'Posisi di sekitar warung'
              ) : (
                <>
                  Lurus {formatDistanceId(vector.straightKm)} ·{' '}
                  {bearingToCardinal(vector.bearingDeg)} {Math.round(vector.bearingDeg)}°
                </>
              )
            ) : (
              'Posisi Anda terdeteksi'
            )}
          </span>
        )}
      </div>

      {!userCoords && (
        <p className="mt-1.5 text-center text-[11px] text-slate-500 dark:text-slate-400">
          Tekan <span className="font-medium text-[#141A21] dark:text-slate-200">Cek Lokasi GPS</span> atau masukkan koordinat untuk memplot posisi Anda.
        </p>
      )}
    </div>
  );
}

export function LocationView() {
  const [settings, setSettings] = useState<NormalizedStoreSettings | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  const [viewportMode, setViewportMode] = useState<MapViewportMode>('map');
  const [isMapExpanded, setIsMapExpanded] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState<CopyTarget>(null);

  // State Cek Jangkauan & Ongkir
  const [subtotal, setSubtotal] = useState<number>(50_000);
  const [showManualInput, setShowManualInput] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [checkingLocation, setCheckingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [userCoords, setUserCoords] = useState<CheckedCoords | null>(null);
  const [estimate, setEstimate] = useState<NormalizedEstimate | null>(null);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const estimateReqIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Jam WIB & status buka/tutup (khusus client agar bebas hydration mismatch)
  useEffect(() => {
    setNow(new Date());
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  // Ambil pengaturan lokasi & ongkir toko
  useEffect(() => {
    let cancelled = false;
    apiFetch<RawStoreSettings>('/api/store-settings')
      .then((data) => {
        if (!cancelled) setSettings(normalizeSettings(data));
      })
      .catch(() => {
        if (!cancelled) setSettings(null);
      })
      .finally(() => {
        if (!cancelled) setSettingsLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Kunci scroll & Escape saat peta diperluas
  useEffect(() => {
    if (!isMapExpanded) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMapExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isMapExpanded]);

  const wibClock = useMemo(() => (now ? getWibParts(now).clockText : null), [now]);
  const storeStatus = useMemo(() => (now ? evaluateStoreStatus(now) : null), [now]);

  const maxDeliveryKm = settings?.maxDeliveryKm ?? FALLBACK_MAX_DELIVERY_KM;
  const codMaxKm = settings?.codMaxKm ?? FALLBACK_COD_MAX_KM;
  const codMaxAmount = settings?.codMaxAmount ?? FALLBACK_COD_MAX_AMOUNT;

  const subtotalPresets = useMemo(() => {
    const list = new Set<number>(BASE_SUBTOTAL_PRESETS);
    if (settings?.freeShippingMinSubtotal && settings.freeShippingMinSubtotal > 0) {
      list.add(settings.freeShippingMinSubtotal);
    }
    return Array.from(list)
      .sort((a, b) => a - b)
      .slice(0, 4);
  }, [settings?.freeShippingMinSubtotal]);

  const storeCoordsLabel = useMemo(() => {
    if (settings?.storeLat === null || settings?.storeLng === null || !settings) {
      return null;
    }
    return `${settings.storeLat.toFixed(5)}, ${settings.storeLng.toFixed(5)}`;
  }, [settings]);

  const googleMapsDirectionsUrl = useMemo(() => {
    const dest =
      settings?.storeLat !== null && settings?.storeLng !== null && settings
        ? `${settings.storeLat},${settings.storeLng}`
        : encodeURIComponent(`${site.namaWarung} ${site.alamat}`);

    if (userCoords) {
      const origin = `${userCoords.lat},${userCoords.lng}`;
      return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}&travelmode=driving`;
    }

    if (settings?.storeLat !== null && settings?.storeLng !== null && settings) {
      return `https://www.google.com/maps/dir/?api=1&destination=${dest}`;
    }

    return `https://www.google.com/maps/search/?api=1&query=${dest}`;
  }, [settings, userCoords]);

  const copyTextWithFeedback = useCallback((text: string, target: Exclude<CopyTarget, null>) => {
    const markCopied = () => {
      if (!mountedRef.current) return;
      setCopiedTarget(target);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setCopiedTarget(null);
      }, 2200);
    };

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(markCopied)
        .catch(() => {
          if (fallbackCopyText(text)) markCopied();
        });
      return;
    }

    if (fallbackCopyText(text)) markCopied();
  }, []);

  const handleCopyAddress = useCallback(() => {
    const patokanText = site.patokan ? ` (Patokan: ${site.patokan})` : '';
    copyTextWithFeedback(`${site.namaWarung} - ${site.alamat}${patokanText}`, 'address');
  }, [copyTextWithFeedback]);

  const handleCopyCoords = useCallback(() => {
    if (!settings || settings.storeLat === null || settings.storeLng === null) return;
    copyTextWithFeedback(`${settings.storeLat}, ${settings.storeLng}`, 'coords');
  }, [copyTextWithFeedback, settings]);

  const runShippingEstimate = useCallback(
    async (coords: CheckedCoords, targetSubtotal: number) => {
      const requestId = estimateReqIdRef.current + 1;
      estimateReqIdRef.current = requestId;
      setCheckingLocation(true);
      setLocationError(null);

      try {
        const raw = await apiFetch<RawShippingEstimateResponse>('/api/shipping/estimate', {
          method: 'POST',
          body: JSON.stringify({
            delivery_method: 'delivery',
            customer_lat: coords.lat,
            customer_lng: coords.lng,
            subtotal: targetSubtotal,
          }),
        });

        if (!mountedRef.current || estimateReqIdRef.current !== requestId) return;

        const normalized = normalizeEstimate(raw);
        if (!normalized) {
          setLocationError('Data estimasi dari server tidak lengkap. Coba ulangi beberapa saat lagi.');
          return;
        }

        setUserCoords(coords);
        setEstimate(normalized);
      } catch (err) {
        if (!mountedRef.current || estimateReqIdRef.current !== requestId) return;
        setLocationError(
          err instanceof Error ? err.message : 'Gagal menghitung jarak dan ongkos kirim.',
        );
      } finally {
        if (mountedRef.current && estimateReqIdRef.current === requestId) {
          setCheckingLocation(false);
        }
      }
    },
    [],
  );

  const handleCheckGps = useCallback(() => {
    setLocationError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Browser Anda tidak mendukung deteksi lokasi GPS. Gunakan input koordinat manual.');
      setShowManualInput(true);
      return;
    }

    const requestId = estimateReqIdRef.current + 1;
    estimateReqIdRef.current = requestId;
    setCheckingLocation(true);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!mountedRef.current || estimateReqIdRef.current !== requestId) return;
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          setCheckingLocation(false);
          setLocationError('Koordinat GPS tidak valid. Coba ulangi atau masukkan manual.');
          return;
        }

        const accuracyM = Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : null;

        void runShippingEstimate(
          {
            lat,
            lng,
            accuracyM,
            source: 'gps',
            checkedAtMs: Date.now(),
          },
          subtotal,
        );
      },
      (err) => {
        if (!mountedRef.current || estimateReqIdRef.current !== requestId) return;
        setCheckingLocation(false);

        if (err.code === err.PERMISSION_DENIED) {
          setLocationError('Izin lokasi ditolak. Aktifkan izin GPS browser atau gunakan input koordinat manual.');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setLocationError('Sinyal lokasi belum tersedia di perangkat ini. Coba lagi atau masukkan koordinat manual.');
        } else if (err.code === err.TIMEOUT) {
          setLocationError('Deteksi lokasi melewati batas waktu. Pastikan GPS aktif lalu coba lagi.');
        } else {
          setLocationError('Tidak dapat membaca lokasi saat ini.');
        }
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  }, [runShippingEstimate, subtotal]);

  const handleManualSubmit = useCallback(
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const parsed = parseCoordinateInput(manualInput);
      if (!parsed) {
        setLocationError('Format tidak dikenali. Contoh: -6.8123, 107.5542 atau tempel tautan Google Maps.');
        return;
      }

      void runShippingEstimate(
        {
          lat: parsed.lat,
          lng: parsed.lng,
          accuracyM: null,
          source: 'manual',
          checkedAtMs: Date.now(),
        },
        subtotal,
      );
    },
    [manualInput, runShippingEstimate, subtotal],
  );

  const handleSelectSubtotal = useCallback(
    (nextSubtotal: number) => {
      setSubtotal(nextSubtotal);
      if (userCoords) {
        void runShippingEstimate(userCoords, nextSubtotal);
      }
    },
    [runShippingEstimate, userCoords],
  );

  const vectorBearing = useMemo(() => {
    if (
      !userCoords ||
      !settings ||
      settings.storeLat === null ||
      settings.storeLng === null
    ) {
      return null;
    }
    const straightKm = haversineKm(
      settings.storeLat,
      settings.storeLng,
      userCoords.lat,
      userCoords.lng,
    );
    if (straightKm < 0.01) return 'Di sekitar warung';
    const deg = initialBearingDeg(
      settings.storeLat,
      settings.storeLng,
      userCoords.lat,
      userCoords.lng,
    );
    return `${bearingToCardinal(deg)} ${Math.round(deg)}°`;
  }, [settings, userCoords]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F8FA] pb-28 text-[#141A21] dark:bg-[#0F1419] dark:text-white lg:pb-20">
        {/* Header Ringkas Monitoring Lokasi */}
        <section className="border-b border-black/[0.06] bg-[#F7F8FA] pb-5 pt-24 dark:border-white/[0.08] dark:bg-[#0F1419] lg:pt-28">
          <div className="container-page">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white sm:text-3xl">
                    Lokasi &amp; Jangkauan
                  </h1>
                  {storeStatus && (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        storeStatus.isOpen
                          ? 'bg-[#F5C242]/20 text-[#8E6A0A] dark:bg-[#F5C242]/15 dark:text-[#F5C242]'
                          : 'bg-black/[0.06] text-slate-600 dark:bg-white/[0.08] dark:text-slate-300'
                      }`}
                    >
                      <span
                        className={`size-1.5 rounded-full ${
                          storeStatus.isOpen
                            ? 'bg-[#B8890D] dark:bg-[#F5C242]'
                            : 'bg-slate-400 dark:bg-slate-500'
                        }`}
                      />
                      {storeStatus.label}
                      <span className="font-mono font-normal tabular-nums opacity-85">
                        · {storeStatus.detail}
                      </span>
                    </span>
                  )}
                </div>

                <p className="max-w-2xl text-sm text-slate-500 dark:text-slate-400">
                  {site.namaWarung} — {site.alamat}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.09] bg-white px-4 py-2 text-xs font-semibold text-[#141A21] transition hover:border-black/[0.18] dark:border-white/[0.1] dark:bg-[#141B22] dark:text-white dark:hover:border-white/[0.2]"
                >
                  {copiedTarget === 'address' ? (
                    <>
                      <Check className="size-3.5 text-[#8E6A0A] dark:text-[#F5C242]" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5 text-slate-400 dark:text-slate-500" />
                      Salin Alamat
                    </>
                  )}
                </button>
                <a
                  href={googleMapsDirectionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#F5C242] px-4 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E]"
                >
                  <Navigation className="size-3.5" />
                  Petunjuk Arah
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Workspace Monitoring Utama */}
        <div className="container-page space-y-5 pt-6 sm:pt-7">
          <div className="grid gap-4 lg:grid-cols-12 lg:items-start">
            {/* Kolom Kiri: Frame Viewport Peta & Radar */}
            <div className="space-y-4 lg:col-span-8">
              <AnimatePresence>
                {isMapExpanded && (
                  <motion.div
                    key="map-expand-backdrop"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    onClick={() => setIsMapExpanded(false)}
                    className="fixed inset-0 z-[55] bg-black/70 backdrop-blur-[2px]"
                  />
                )}
              </AnimatePresence>

              <div
                className={`flex flex-col overflow-hidden rounded-3xl border border-black/[0.08] bg-white dark:border-white/[0.09] dark:bg-[#141B22] ${
                  isMapExpanded
                    ? 'fixed inset-3 z-[60] shadow-2xl sm:inset-6'
                    : 'relative'
                }`}
              >
                {/* Toolbar Peta */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-black/[0.06] bg-white px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#141B22]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#F7F8FA] text-[#141A21] dark:bg-[#171F28] dark:text-slate-200">
                      <MapPin className="size-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-display text-xs font-bold text-[#141A21] dark:text-white sm:text-[13px]">
                        {site.namaWarung}
                      </p>
                      {storeCoordsLabel ? (
                        <button
                          type="button"
                          onClick={handleCopyCoords}
                          aria-label="Salin koordinat toko"
                          className="inline-flex cursor-pointer items-center gap-1 font-mono text-[10.5px] tabular-nums text-slate-500 transition hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white"
                        >
                          <span>{storeCoordsLabel}</span>
                          {copiedTarget === 'coords' ? (
                            <Check className="size-3 text-[#8E6A0A] dark:text-[#F5C242]" />
                          ) : (
                            <Copy className="size-2.5 opacity-75" />
                          )}
                        </button>
                      ) : (
                        <p className="font-mono text-[10.5px] text-slate-400 dark:text-slate-500">
                          {settingsLoaded ? 'Pin peta aktif' : 'Memuat koordinat…'}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Kontrol Mode & Layar Penuh */}
                  <div className="flex items-center gap-1.5">
                    <div
                      role="tablist"
                      aria-label="Mode tampilan peta"
                      className="inline-flex rounded-full border border-black/[0.07] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#0F1419]"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={viewportMode === 'map'}
                        onClick={() => setViewportMode('map')}
                        className={`relative inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                          viewportMode === 'map'
                            ? 'text-[#141A21] dark:text-white'
                            : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        {viewportMode === 'map' && (
                          <motion.span
                            layoutId="location-map-view-tab"
                            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                            className="absolute inset-0 rounded-full border border-black/[0.06] bg-white dark:border-white/[0.1] dark:bg-[#1E2732]"
                          />
                        )}
                        <MapIcon className="relative z-10 size-3" />
                        <span className="relative z-10">Peta</span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={viewportMode === 'radar'}
                        onClick={() => setViewportMode('radar')}
                        className={`relative inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                          viewportMode === 'radar'
                            ? 'text-[#141A21] dark:text-white'
                            : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        {viewportMode === 'radar' && (
                          <motion.span
                            layoutId="location-map-view-tab"
                            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                            className="absolute inset-0 rounded-full border border-black/[0.06] bg-white dark:border-white/[0.1] dark:bg-[#1E2732]"
                          />
                        )}
                        <Crosshair className="relative z-10 size-3" />
                        <span className="relative z-10">Radar</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsMapExpanded((prev) => !prev)}
                      aria-label={isMapExpanded ? 'Kecilkan tampilan peta' : 'Perluas tampilan peta'}
                      className="flex size-7 cursor-pointer items-center justify-center rounded-full border border-black/[0.07] bg-[#F7F8FA] text-slate-600 transition hover:border-black/[0.16] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#0F1419] dark:text-slate-300 dark:hover:border-white/[0.18] dark:hover:text-white"
                    >
                      {isMapExpanded ? (
                        <Minimize2 className="size-3.5" />
                      ) : (
                        <Maximize2 className="size-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Area Viewport */}
                <div
                  className={
                    isMapExpanded
                      ? 'min-h-0 flex-1 overflow-y-auto bg-[#F4F6F9] dark:bg-[#0C1116]'
                      : 'relative bg-[#F4F6F9] dark:bg-[#0C1116]'
                  }
                >
                  {viewportMode === 'map' ? (
                    <div
                      className={
                        isMapExpanded
                          ? 'h-full w-full [&_iframe]:min-h-[calc(100vh-12rem)] [&_iframe]:w-full'
                          : 'w-full'
                      }
                    >
                      <MapSection />
                    </div>
                  ) : (
                    <CoverageRadar
                      storeLat={settings?.storeLat ?? null}
                      storeLng={settings?.storeLng ?? null}
                      maxDeliveryKm={maxDeliveryKm}
                      codMaxKm={codMaxKm}
                      userCoords={userCoords}
                      estimate={estimate}
                    />
                  )}
                </div>

                {/* Bar Telemetri Bawah Peta */}
                <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-black/[0.06] bg-[#F7F8FA] px-4 py-2.5 text-[11px] dark:border-white/[0.08] dark:bg-[#11171D]">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-slate-600 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Truck className="size-3.5 text-slate-400 dark:text-slate-500" />
                      Radius{' '}
                      <strong className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
                        {settingsLoaded ? `${maxDeliveryKm} km` : '—'}
                      </strong>
                    </span>

                    <span className="inline-flex items-center gap-1.5">
                      <Banknote className="size-3.5 text-slate-400 dark:text-slate-500" />
                      COD{' '}
                      <strong className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
                        {settingsLoaded ? `≤ ${codMaxKm} km` : '—'}
                      </strong>
                      {settingsLoaded && (
                        <span className="hidden font-mono tabular-nums text-slate-500 dark:text-slate-400 sm:inline">
                          (maks. {formatCompactRupiah(codMaxAmount)})
                        </span>
                      )}
                    </span>

                    {settings?.baseShippingFee !== null &&
                      settings?.baseShippingFee !== undefined && (
                        <span className="inline-flex items-center gap-1.5">
                          Tarif dasar{' '}
                          <strong className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-slate-200">
                            {formatRupiah(settings.baseShippingFee)}
                          </strong>
                          {settings.feePerKm !== null && settings.feePerKm > 0 && (
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              + {formatCompactRupiah(settings.feePerKm)}/km
                            </span>
                          )}
                        </span>
                      )}

                    {settings?.freeShippingMinSubtotal !== null &&
                      settings?.freeShippingMinSubtotal !== undefined &&
                      settings.freeShippingMinSubtotal > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                          Gratis ongkir ≥{' '}
                          <strong className="font-mono font-semibold tabular-nums text-[#8E6A0A] dark:text-[#F5C242]">
                            {formatCompactRupiah(settings.freeShippingMinSubtotal)}
                          </strong>
                        </span>
                      )}
                  </div>

                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {wibClock ?? '--:--:-- WIB'}
                  </span>
                </div>
              </div>

              {/* Strip Layanan di Lokasi (Ramping & Tanpa Kotak Ikon Warna-Warni) */}
              <div className="grid divide-y divide-black/[0.06] overflow-hidden rounded-2xl border border-black/[0.07] bg-white dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#141B22] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="flex items-start gap-3 p-4">
                  <ParkingCircle className="mt-0.5 size-4 shrink-0 text-slate-400 dark:text-slate-500" />
                  <div>
                    <h2 className="font-display text-xs font-bold text-[#141A21] dark:text-white sm:text-[13px]">
                      Parkir &amp; Akses
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      Area berhenti motor dan mobil di depan warung untuk ambil pesanan.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-4">
                  <Fuel className="mt-0.5 size-4 shrink-0 text-slate-400 dark:text-slate-500" />
                  <div>
                    <h2 className="font-display text-xs font-bold text-[#141A21] dark:text-white sm:text-[13px]">
                      BBM Eceran
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      Pertalite dan Pertamax siap isi langsung di lokasi.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-4">
                  <Store className="mt-0.5 size-4 shrink-0 text-slate-400 dark:text-slate-500" />
                  <div>
                    <h2 className="font-display text-xs font-bold text-[#141A21] dark:text-white sm:text-[13px]">
                      Ambil di Tempat
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      Pesan lewat web, ambil tanpa antre dengan ongkir Rp0.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Kolom Kanan: Control Dock Monitoring */}
            <aside className="space-y-4 lg:col-span-4">
              {/* Panel 1: Cek Jangkauan & Estimasi Ongkir */}
              <div className="rounded-3xl border border-black/[0.08] bg-white p-5 dark:border-white/[0.09] dark:bg-[#141B22]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-[15px] font-bold tracking-tight text-[#141A21] dark:text-white">
                      Cek Jarak &amp; Ongkir
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Deteksi posisi untuk cek area antar kurir.
                    </p>
                  </div>
                  <Compass className="size-4 shrink-0 text-slate-400 dark:text-slate-500" />
                </div>

                {/* Preset Simulasi Nilai Belanja */}
                <div className="mt-4">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Simulasi belanja
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {subtotalPresets.map((amount) => {
                      const active = subtotal === amount;
                      return (
                        <button
                          key={amount}
                          type="button"
                          onClick={() => handleSelectSubtotal(amount)}
                          disabled={checkingLocation}
                          className={`cursor-pointer rounded-full px-3 py-1 font-mono text-[11px] font-semibold tabular-nums transition disabled:opacity-60 ${
                            active
                              ? 'bg-[#141A21] text-white dark:bg-white dark:text-[#141A21]'
                              : 'border border-black/[0.08] bg-[#F7F8FA] text-slate-600 hover:border-black/[0.16] hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400 dark:hover:border-white/[0.18] dark:hover:text-white'
                          }`}
                        >
                          {formatCompactRupiah(amount)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Tombol GPS Utama */}
                <button
                  type="button"
                  onClick={handleCheckGps}
                  disabled={checkingLocation}
                  className="mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#F5C242] px-4 py-2.5 text-xs font-semibold text-[#141A21] transition hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-70 sm:text-[13px]"
                >
                  {checkingLocation ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Menghitung jarak…
                    </>
                  ) : (
                    <>
                      <LocateFixed className="size-4" />
                      {userCoords?.source === 'gps' ? 'Perbarui Lokasi GPS' : 'Cek Lokasi GPS Saya'}
                    </>
                  )}
                </button>

                {/* Toggle Input Koordinat Manual */}
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={() => setShowManualInput((prev) => !prev)}
                    aria-expanded={showManualInput}
                    className="flex w-full cursor-pointer items-center justify-center gap-1 py-1 text-[11px] font-medium text-slate-500 transition hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white"
                  >
                    <span>Atau masukkan koordinat manual</span>
                    <ChevronDown
                      className={`size-3.5 transition-transform duration-200 ${
                        showManualInput ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {showManualInput && (
                      <motion.form
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: EASE_OUT }}
                        onSubmit={handleManualSubmit}
                        className="overflow-hidden"
                      >
                        <div className="flex gap-1.5 pt-2">
                          <input
                            type="text"
                            value={manualInput}
                            onChange={(e) => setManualInput(e.target.value)}
                            placeholder="-6.8123, 107.5542"
                            aria-label="Koordinat atau tautan Google Maps"
                            className="min-w-0 flex-1 rounded-xl border border-black/[0.09] bg-[#F7F8FA] px-3 py-2 font-mono text-xs text-[#141A21] outline-none placeholder:text-slate-400 focus:border-[#8E6A0A]/50 dark:border-white/[0.1] dark:bg-[#0F1419] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#F5C242]/60"
                          />
                          <button
                            type="submit"
                            disabled={checkingLocation || !manualInput.trim()}
                            className="shrink-0 cursor-pointer rounded-xl border border-black/[0.1] bg-white px-3.5 py-2 text-xs font-semibold text-[#141A21] transition hover:bg-[#F7F8FA] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.1] dark:bg-[#1E2732] dark:text-white dark:hover:bg-[#25303E]"
                          >
                            Hitung
                          </button>
                        </div>
                        <p className="mt-1.5 text-[10.5px] text-slate-400 dark:text-slate-500">
                          Mendukung pasangan lat, lng atau tempel URL Google Maps.
                        </p>
                      </motion.form>
                    )}
                  </AnimatePresence>
                </div>

                {/* Pesan Error */}
                <div aria-live="polite">
                  {locationError && (
                    <div className="mt-3 flex items-start gap-2 rounded-2xl border border-rose-500/25 bg-rose-500/10 px-3 py-2.5 text-xs leading-relaxed text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/10 dark:text-rose-300">
                      <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                      <span>{locationError}</span>
                    </div>
                  )}

                  {/* Hasil Monitoring Jarak */}
                  {estimate && userCoords && (
                    <div className="mt-4 space-y-3 rounded-2xl border border-black/[0.07] bg-[#F7F8FA] p-4 dark:border-white/[0.08] dark:bg-[#171F28]">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            estimate.allowed
                              ? 'bg-[#F5C242]/20 text-[#8E6A0A] dark:bg-[#F5C242]/15 dark:text-[#F5C242]'
                              : 'bg-rose-500/12 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                          }`}
                        >
                          <span
                            className={`size-1.5 rounded-full ${
                              estimate.allowed
                                ? 'bg-[#B8890D] dark:bg-[#F5C242]'
                                : 'bg-rose-600 dark:bg-rose-400'
                            }`}
                          />
                          {estimate.allowed ? 'Dalam jangkauan' : 'Di luar jangkauan'}
                        </span>
                        <span className="font-mono text-[10.5px] tabular-nums text-slate-500 dark:text-slate-400">
                          {formatShortTimeWib(userCoords.checkedAtMs)}
                        </span>
                      </div>

                      <dl className="space-y-2 border-t border-black/[0.06] pt-3 text-xs dark:border-white/[0.08]">
                        <div className="flex items-center justify-between gap-3">
                          <dt className="text-slate-500 dark:text-slate-400">Jarak tempuh</dt>
                          <dd className="font-mono font-bold tabular-nums text-[#141A21] dark:text-white">
                            {formatDistanceId(estimate.distanceKm)}
                          </dd>
                        </div>

                        {vectorBearing && (
                          <div className="flex items-center justify-between gap-3">
                            <dt className="text-slate-500 dark:text-slate-400">Arah dari warung</dt>
                            <dd className="font-mono font-medium tabular-nums text-[#141A21] dark:text-slate-200">
                              {vectorBearing}
                            </dd>
                          </div>
                        )}

                        {estimate.allowed && (
                          <>
                            <div className="flex items-center justify-between gap-3">
                              <dt className="text-slate-500 dark:text-slate-400">
                                Ongkir ({formatCompactRupiah(subtotal)})
                              </dt>
                              <dd
                                className={`font-mono font-bold tabular-nums ${
                                  estimate.shippingFee === 0
                                    ? 'text-[#8E6A0A] dark:text-[#F5C242]'
                                    : 'text-[#141A21] dark:text-white'
                                }`}
                              >
                                {estimate.shippingFee === 0
                                  ? 'GRATIS'
                                  : formatRupiah(estimate.shippingFee)}
                              </dd>
                            </div>

                            <div className="flex items-center justify-between gap-3">
                              <dt className="text-slate-500 dark:text-slate-400">COD</dt>
                              <dd className="font-medium text-[#141A21] dark:text-slate-200">
                                {estimate.codAllowed ? 'Tersedia' : 'Transfer / QRIS'}
                              </dd>
                            </div>
                          </>
                        )}

                        {userCoords.accuracyM !== null && (
                          <div className="flex items-center justify-between gap-3">
                            <dt className="text-slate-500 dark:text-slate-400">Akurasi GPS</dt>
                            <dd className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              ±{userCoords.accuracyM} m
                            </dd>
                          </div>
                        )}
                      </dl>

                      {!estimate.allowed && (
                        <p className="border-t border-black/[0.06] pt-2.5 text-[11px] leading-relaxed text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                          {estimate.reason ??
                            'Anda tetap dapat memesan dan memilih metode Ambil di Tempat (ongkir Rp0).'}
                        </p>
                      )}

                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => setViewportMode('radar')}
                          className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-full border border-black/[0.09] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#141A21] transition hover:border-black/[0.18] dark:border-white/[0.1] dark:bg-[#141B22] dark:text-white dark:hover:border-white/[0.2]"
                        >
                          <Crosshair className="size-3" />
                          Plot Radar
                        </button>
                        <Link
                          href="/produk"
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#141A21] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#232D38] dark:bg-white dark:text-[#141A21] dark:hover:bg-slate-200"
                        >
                          <ShoppingBag className="size-3" />
                          Belanja
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Panel 2: Alamat, Kontak & Jadwal Operasional */}
              <div className="divide-y divide-black/[0.06] rounded-3xl border border-black/[0.08] bg-white dark:divide-white/[0.08] dark:border-white/[0.09] dark:bg-[#141B22]">
                {/* Alamat & Kontak */}
                <div className="space-y-3 p-5">
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                      Alamat &amp; Patokan
                    </p>
                    <p className="text-sm font-medium leading-relaxed text-[#141A21] dark:text-white">
                      {site.alamat}
                    </p>
                    {site.patokan && (
                      <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        Patokan: <span className="text-[#141A21] dark:text-slate-200">{site.patokan}</span>
                      </p>
                    )}
                  </div>

                  {site.whatsapp && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F7F8FA] px-3 py-2 text-xs dark:bg-[#171F28]">
                      <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                        <Phone className="size-3.5" />
                        WhatsApp
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                        {site.whatsapp}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={googleMapsDirectionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 rounded-full border border-black/[0.09] bg-white px-3 py-2 text-xs font-semibold text-[#141A21] transition hover:border-black/[0.18] dark:border-white/[0.1] dark:bg-[#171F28] dark:text-white dark:hover:border-white/[0.2]"
                    >
                      <ExternalLink className="size-3.5" />
                      Buka Maps
                    </a>
                    <a
                      href={waLink()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#141A21] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#232D38] dark:bg-white dark:text-[#141A21] dark:hover:bg-slate-200"
                    >
                      <MessageCircle className="size-3.5" />
                      Tanya Rute
                    </a>
                  </div>
                </div>

                {/* Jam Operasional */}
                <div className="space-y-3 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="size-4 text-slate-400 dark:text-slate-500" />
                      <h2 className="font-display text-sm font-bold text-[#141A21] dark:text-white">
                        Jam Operasional
                      </h2>
                    </div>
                    {storeStatus && (
                      <span
                        className={`text-[11px] font-semibold ${
                          storeStatus.isOpen
                            ? 'text-[#8E6A0A] dark:text-[#F5C242]'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {storeStatus.label}
                      </span>
                    )}
                  </div>

                  <ul className="space-y-1 text-xs">
                    {site.jamOperasional.map((item) => {
                      const isToday =
                        storeStatus !== null &&
                        matchesScheduleDay(item.hari, storeStatus.todayIndex);

                      return (
                        <li
                          key={item.hari}
                          className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 ${
                            isToday
                              ? 'bg-[#F5C242]/[0.14] font-semibold text-[#141A21] dark:bg-[#F5C242]/[0.12] dark:text-white'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <span>{item.hari}</span>
                            {isToday && (
                              <span className="text-[10px] font-semibold text-[#8E6A0A] dark:text-[#F5C242]">
                                Hari ini
                              </span>
                            )}
                          </span>
                          <span className="font-mono tabular-nums text-[#141A21] dark:text-slate-200">
                            {item.jam}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Akses Cepat Katalog */}
                <div className="px-5 py-3.5">
                  <Link
                    href="/produk"
                    className="inline-flex w-full items-center justify-between text-xs font-semibold text-[#141A21] transition hover:text-[#8E6A0A] dark:text-slate-200 dark:hover:text-[#F5C242]"
                  >
                    <span>Lihat produk yang tersedia di warung</span>
                    <ArrowUpRight className="size-4" />
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}