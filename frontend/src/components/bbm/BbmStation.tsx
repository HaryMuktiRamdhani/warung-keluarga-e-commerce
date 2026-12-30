'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarClock,
  Check,
  Clock,
  Gauge,
  Info,
  MessageCircle,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sun,
} from 'lucide-react';
import { Faq } from '@/components/ui/Faq';
import { useCart } from '@/components/providers/CartProvider';
import { flyToCart } from '@/lib/flyToCart';
import { formatRupiah } from '@/lib/format';
import { preloadProductCutout } from '@/lib/productCutout';
import { site, waLink } from '@/lib/site';
import bbm from '@/content/bbm.json';
import type { Product } from '@/lib/types';
import {
  AnimatedNumber,
  FuelPumpIcon,
  VehicleMiniIcon,
  VehicleSvg,
  resolveFuelPalette,
  type FuelVisualPalette,
  type VehicleId,
} from './FuelVisuals';

interface FuelItem {
  id: string;
  nama: string;
  harga: number;
  rawUnit: string;
  displayUnit: string;
  stokStatus: 'tersedia' | 'hampir-habis' | 'habis' | 'belum tersedia';
  stokAngka: number | null;
  ron: string;
  deskripsi: string;
  palette: FuelVisualPalette;
  product: Product | null;
}

interface VehicleProfile {
  id: VehicleId;
  label: string;
  shortLabel: string;
  kmPerLiter: number;
  isCar: boolean;
}

interface TrafficMode {
  id: 'macet' | 'normal' | 'lancar';
  label: string;
  hint: string;
  factor: number;
  avgSpeedKmh: number;
}

interface StarSpec {
  nx: number;
  ny: number;
  r: number;
  dur: string;
  begin: string;
  opacity: number;
  tint: string;
}

interface SparkleSpec {
  nx: number;
  ny: number;
  scale: number;
  dur: string;
  begin: string;
}

interface CloudSpec {
  y: number;
  scale: number;
  dur: string;
  begin: string;
  staticNx: number;
  opacity: number;
}

interface BirdSpec {
  x: number;
  y: number;
  scale: number;
  dur: string;
  begin: string;
}

interface DistantLightSpec {
  nx: number;
  y: number;
  r: number;
  opacity: number;
}

const VEHICLES: VehicleProfile[] = [
  { id: 'motor-matic', label: 'Motor Matic', shortLabel: 'Matic', kmPerLiter: 45, isCar: false },
  { id: 'motor-sport', label: 'Motor Sport 150cc+', shortLabel: 'Sport', kmPerLiter: 35, isCar: false },
  { id: 'mobil-lcgc', label: 'City Car / LCGC', shortLabel: 'LCGC', kmPerLiter: 18, isCar: true },
  { id: 'mobil-mpv', label: 'Mobil MPV', shortLabel: 'MPV', kmPerLiter: 13, isCar: true },
];

const TRAFFIC_MODES: TrafficMode[] = [
  { id: 'macet', label: 'Macet', hint: 'Dalam kota padat', factor: 0.8, avgSpeedKmh: 22 },
  { id: 'normal', label: 'Normal', hint: 'Campuran harian', factor: 1, avgSpeedKmh: 40 },
  { id: 'lancar', label: 'Lancar', hint: 'Luar kota stabil', factor: 1.15, avgSpeedKmh: 62 },
];

const LITER_PRESETS = [1, 2, 3, 5, 10];

const SAFETY_POINTS = [
  'Matikan mesin kendaraan sebelum pengisian berlangsung.',
  'Hindari merokok atau sumber api di sekitar area pengisian.',
  'Pengantaran dikemas dalam botol/jerigen takar tertutup rapat.',
  'Opsi Ambil di Toko atau Antar dipilih pada halaman Checkout.',
];

const STOCK_META: Record<FuelItem['stokStatus'], { label: string; dotColor: string }> = {
  tersedia: { label: 'Tersedia', dotColor: '#16A34A' },
  'hampir-habis': { label: 'Menipis', dotColor: '#F59E0B' },
  habis: { label: 'Habis', dotColor: '#EF4444' },
  'belum tersedia': { label: 'Belum Ada', dotColor: '#94A3B8' },
};

// Kurva jalan berkelok monoton maju (dx > 0) dengan kemiringan natural
const DESKTOP_ROAD = {
  vbW: 800,
  vbH: 240,
  d: 'M 56 174 C 138 174, 168 92, 246 92 C 324 92, 362 176, 446 176 C 528 176, 570 96, 650 96 C 696 96, 718 126, 748 126',
  vehicleScale: 1,
};

const MOBILE_ROAD = {
  vbW: 420,
  vbH: 240,
  d: 'M 38 178 C 94 178, 118 118, 176 118 C 234 118, 258 174, 314 174 C 344 174, 360 128, 382 128',
  vehicleScale: 0.92,
};

// Aset langit deterministik agar aman SSR & bebas hydration mismatch
const NIGHT_STARS: StarSpec[] = [
  { nx: 0.05, ny: 0.14, r: 1.4, dur: '3.2s', begin: '0s', opacity: 0.9, tint: '#FFFFFF' },
  { nx: 0.11, ny: 0.28, r: 1.0, dur: '4.1s', begin: '0.8s', opacity: 0.72, tint: '#DBEAFE' },
  { nx: 0.16, ny: 0.10, r: 1.6, dur: '2.9s', begin: '1.3s', opacity: 0.95, tint: '#FEF9C3' },
  { nx: 0.22, ny: 0.36, r: 0.9, dur: '3.8s', begin: '0.4s', opacity: 0.65, tint: '#FFFFFF' },
  { nx: 0.27, ny: 0.19, r: 1.3, dur: '3.5s', begin: '1.9s', opacity: 0.85, tint: '#E0F2FE' },
  { nx: 0.33, ny: 0.44, r: 1.0, dur: '4.4s', begin: '1.1s', opacity: 0.55, tint: '#FFFFFF' },
  { nx: 0.37, ny: 0.11, r: 1.5, dur: '3.0s', begin: '0.5s', opacity: 0.92, tint: '#FEF08A' },
  { nx: 0.43, ny: 0.29, r: 1.1, dur: '4.2s', begin: '1.7s', opacity: 0.74, tint: '#FFFFFF' },
  { nx: 0.48, ny: 0.08, r: 1.2, dur: '2.8s', begin: '0.6s', opacity: 0.82, tint: '#DBEAFE' },
  { nx: 0.53, ny: 0.39, r: 0.9, dur: '3.9s', begin: '2.2s', opacity: 0.6, tint: '#FFFFFF' },
  { nx: 0.58, ny: 0.16, r: 1.5, dur: '3.1s', begin: '1.0s', opacity: 0.9, tint: '#FFFFFF' },
  { nx: 0.63, ny: 0.26, r: 1.0, dur: '4.0s', begin: '0.2s', opacity: 0.75, tint: '#FEF9C3' },
  { nx: 0.69, ny: 0.12, r: 1.3, dur: '3.3s', begin: '1.5s', opacity: 0.85, tint: '#E0F2FE' },
  { nx: 0.74, ny: 0.34, r: 0.9, dur: '4.5s', begin: '0.9s', opacity: 0.58, tint: '#FFFFFF' },
  { nx: 0.78, ny: 0.19, r: 1.2, dur: '3.4s', begin: '2.0s', opacity: 0.82, tint: '#FFFFFF' },
  { nx: 0.82, ny: 0.09, r: 1.0, dur: '3.7s', begin: '0.3s', opacity: 0.68, tint: '#DBEAFE' },
  { nx: 0.08, ny: 0.45, r: 1.0, dur: '3.6s', begin: '1.8s', opacity: 0.52, tint: '#E0F2FE' },
  { nx: 0.19, ny: 0.49, r: 1.1, dur: '4.0s', begin: '0.7s', opacity: 0.46, tint: '#FFFFFF' },
  { nx: 0.40, ny: 0.48, r: 0.9, dur: '4.3s', begin: '2.1s', opacity: 0.5, tint: '#FEF9C3' },
  { nx: 0.60, ny: 0.47, r: 1.0, dur: '3.5s', begin: '1.2s', opacity: 0.48, tint: '#FFFFFF' },
  { nx: 0.96, ny: 0.35, r: 1.2, dur: '3.2s', begin: '1.0s', opacity: 0.78, tint: '#FFFFFF' },
  { nx: 0.86, ny: 0.38, r: 1.0, dur: '3.9s', begin: '2.3s', opacity: 0.65, tint: '#FEF9C3' },
];

const NIGHT_SPARKLES: SparkleSpec[] = [
  { nx: 0.14, ny: 0.22, scale: 0.95, dur: '3.6s', begin: '0.2s' },
  { nx: 0.46, ny: 0.17, scale: 0.8, dur: '4.1s', begin: '1.4s' },
  { nx: 0.66, ny: 0.22, scale: 0.9, dur: '3.4s', begin: '0.8s' },
  { nx: 0.81, ny: 0.31, scale: 0.7, dur: '4.3s', begin: '2.0s' },
];

const DISTANT_LIGHTS: DistantLightSpec[] = [
  { nx: 0.17, y: 170, r: 1.3, opacity: 0.55 },
  { nx: 0.21, y: 174, r: 1.1, opacity: 0.4 },
  { nx: 0.39, y: 186, r: 1.2, opacity: 0.48 },
  { nx: 0.58, y: 176, r: 1.3, opacity: 0.5 },
  { nx: 0.72, y: 174, r: 1.1, opacity: 0.42 },
  { nx: 0.84, y: 181, r: 1.2, opacity: 0.46 },
];

const DAY_CLOUDS: CloudSpec[] = [
  { y: 46, scale: 1.05, dur: '44s', begin: '-14s', staticNx: 0.22, opacity: 0.92 },
  { y: 74, scale: 0.78, dur: '58s', begin: '-32s', staticNx: 0.56, opacity: 0.78 },
  { y: 34, scale: 0.72, dur: '50s', begin: '-5s', staticNx: 0.76, opacity: 0.72 },
];

const DAY_BIRDS: BirdSpec[] = [
  { x: 0.27, y: 44, scale: 0.95, dur: '7.5s', begin: '0s' },
  { x: 0.31, y: 34, scale: 0.75, dur: '7.5s', begin: '0.4s' },
  { x: 0.35, y: 50, scale: 0.68, dur: '7.5s', begin: '0.8s' },
];

const SUN_RAY_ANGLES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

const CLOUD_PATH =
  'M -26 8 C -33 8 -36 3 -33 -3 C -31 -7 -26 -8 -22 -7 C -19 -15 -10 -19 -2 -15 C 3 -20 13 -19 17 -12 C 25 -12 31 -6 30 1 C 30 6 26 8 20 8 Z';

function getDisplayUnit(rawUnit: string | null | undefined): string {
  const clean = (rawUnit ?? '').trim();
  if (!clean || clean.toLowerCase() === 'pcs') return 'Liter';
  return clean;
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, minutes)} mnt`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} jam` : `${h} jam ${m} mnt`;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function formatRupiahStable(value: number): string {
  return formatRupiah(Math.round(value));
}

interface RoadGeometryPoint {
  x: number;
  y: number;
  angle: number;
}

interface FuelRouteCanvasProps {
  vehicle: VehicleProfile;
  traffic: TrafficMode;
  targetProgress: number;
  estimatedDistanceKm: number;
  maxVisualKm: number;
  accentHex: string;
  startLabel: string;
  replaySeed: number;
}

function FuelRouteCanvas({
  vehicle,
  traffic,
  targetProgress,
  estimatedDistanceKm,
  maxVisualKm,
  accentHex,
  startLabel,
  replaySeed,
}: FuelRouteCanvasProps) {
  const uid = useId().replace(/:/g, '');
  const roadPathRef = useRef<SVGPathElement>(null);
  const [isDesktop, setIsDesktop] = useState(true);
  const [prefersReduced, setPrefersReduced] = useState(false);
  const [totalLength, setTotalLength] = useState(0);
  const [animProgress, setAnimProgress] = useState(targetProgress);
  const [isMoving, setIsMoving] = useState(false);

  const currentProgressRef = useRef(targetProgress);
  const lastReplayRef = useRef(replaySeed);
  const mountedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 640px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReduced(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const road = isDesktop ? DESKTOP_ROAD : MOBILE_ROAD;
  const celestialX = isDesktop ? 740 : 368;
  const celestialY = 36;
  const celestialScale = isDesktop ? 1 : 0.82;

  const backHillPath = isDesktop
    ? 'M 0 162 Q 120 120 260 148 T 540 132 T 800 150 L 800 240 L 0 240 Z'
    : 'M 0 166 Q 90 132 190 152 T 420 144 L 420 240 L 0 240 Z';

  const frontHillPath = isDesktop
    ? 'M 0 186 Q 170 148 340 176 T 660 160 T 800 178 L 800 240 L 0 240 Z'
    : 'M 0 188 Q 110 156 230 180 T 420 166 L 420 240 L 0 240 Z';

  useEffect(() => {
    if (!roadPathRef.current) return;
    const len = roadPathRef.current.getTotalLength();
    if (Number.isFinite(len) && len > 0) {
      setTotalLength(len);
    }
  }, [road.d]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isReplay = lastReplayRef.current !== replaySeed;
    lastReplayRef.current = replaySeed;

    if (!mountedRef.current) {
      mountedRef.current = true;
      currentProgressRef.current = targetProgress;
      setAnimProgress(targetProgress);
      setIsMoving(false);
      return;
    }

    if (prefersReduced) {
      currentProgressRef.current = targetProgress;
      setAnimProgress(targetProgress);
      setIsMoving(false);
      return;
    }

    const startVal = isReplay ? 0 : currentProgressRef.current;
    const endVal = clamp(targetProgress, 0, 1);

    if (Math.abs(endVal - startVal) < 0.001) {
      currentProgressRef.current = endVal;
      setAnimProgress(endVal);
      setIsMoving(false);
      return;
    }

    const duration = isReplay ? 1350 : 620;
    const startTime = performance.now();
    let rafId = 0;

    setIsMoving(true);

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = clamp(elapsed / duration, 0, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVal = startVal + (endVal - startVal) * eased;
      currentProgressRef.current = nextVal;
      setAnimProgress(nextVal);

      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setIsMoving(false);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      setIsMoving(false);
    };
  }, [targetProgress, replaySeed, prefersReduced]);

  const samplePoint = useCallback(
    (progress: number): RoadGeometryPoint => {
      const path = roadPathRef.current;
      if (!path || totalLength <= 0) {
        return { x: isDesktop ? 56 : 38, y: isDesktop ? 174 : 178, angle: 0 };
      }
      const p = clamp(progress, 0, 1);
      const dist = p * totalLength;
      const pt = path.getPointAtLength(dist);
      const pPrev = path.getPointAtLength(Math.max(0, dist - 3));
      const pNext = path.getPointAtLength(Math.min(totalLength, dist + 3));
      const angle = (Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x) * 180) / Math.PI;
      return { x: pt.x, y: pt.y, angle };
    },
    [totalLength, isDesktop],
  );

  const startPt = samplePoint(0);
  const midPt = samplePoint(0.5);
  const endPt = samplePoint(1);
  const vehiclePt = samplePoint(animProgress);
  const currentKm = Math.round(animProgress * maxVisualKm);
  const displayKm = isMoving ? currentKm : estimatedDistanceKm;

  const halfPill = isDesktop ? 44 : 38;
  const clampedPillX = clamp(vehiclePt.x, halfPill + 8, road.vbW - halfPill - 8);
  const pillY = clamp(vehiclePt.y - (isDesktop ? 56 : 52), 20, road.vbH - 60);
  const strokeDashoffset = totalLength > 0 ? totalLength * (1 - clamp(animProgress, 0, 1)) : 0;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-sky-200/90 bg-gradient-to-b from-[#BCE2FF] via-[#E1F3FF] to-[#EAF8F0] text-[#141A21] dark:border-white/[0.08] dark:from-[#040712] dark:via-[#081020] dark:to-[#0C1422] dark:text-white">
      {/* Header bar HUD */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-sky-950/[0.08] bg-white/65 px-4 py-3 text-[11px] backdrop-blur-xs dark:border-white/[0.07] dark:bg-[#050912]/65 sm:px-5 sm:text-xs">
        <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#141A21] dark:text-white">
            <span className="size-2 rounded-full bg-[#F5C242] ring-1 ring-[#B8890D]/30 dark:ring-0" aria-hidden="true" />
            {startLabel}
          </span>
          <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">•</span>
          <span>
            Mode {traffic.label} ({Math.round(vehicle.kmPerLiter * traffic.factor * 10) / 10} km/L)
          </span>
        </div>

        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums text-[#9A7208] dark:text-[#F5C242]">
          <Sun className="block size-3.5 text-amber-500 dark:hidden" aria-hidden="true" />
          <Moon className="hidden size-3.5 text-[#F5C242] dark:block" aria-hidden="true" />
          Skala 0 – {maxVisualKm} km
        </span>
      </div>

      <svg
        viewBox={`0 0 ${road.vbW} ${road.vbH}`}
        className="block h-auto w-full select-none"
        role="img"
        aria-label={`Simulasi rute sejauh ${estimatedDistanceKm} kilometer menggunakan ${vehicle.label}`}
      >
        <defs>
          <linearGradient id={`road-active-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#D4A017" />
            <stop offset="72%" stopColor="#F5C242" />
            <stop offset="100%" stopColor={accentHex} />
          </linearGradient>
          <linearGradient id={`road-glow-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F5C242" stopOpacity="0.18" />
            <stop offset="100%" stopColor={accentHex} stopOpacity="0.35" />
          </linearGradient>

          {/* Gradien & Halo Siang (Light Mode) */}
          <radialGradient id={`sun-halo-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FDE047" stopOpacity="0.48" />
            <stop offset="52%" stopColor="#FDE68A" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`sun-disc-${uid}`} cx="38%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="55%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#F59E0B" />
          </radialGradient>
          <linearGradient id={`day-hill-back-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#B8E6D5" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#D8F3E5" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id={`day-hill-front-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#9EDCC2" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#D4F2E2" stopOpacity="0.95" />
          </linearGradient>

          {/* Gradien, Halo & Mask Malam (Dark Mode) */}
          <radialGradient id={`moon-halo-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.28" />
            <stop offset="48%" stopColor="#93C5FD" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#93C5FD" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`moon-disc-${uid}`} x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stopColor="#FEFCE8" />
            <stop offset="60%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
          <mask id={`moon-mask-${uid}`} maskUnits="userSpaceOnUse" x="-30" y="-30" width="60" height="60">
            <rect x="-30" y="-30" width="60" height="60" fill="white" />
            <circle cx="9" cy="-6" r="17" fill="black" />
          </mask>
          <linearGradient id={`shooting-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="68%" stopColor="#FEF9C3" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
          </linearGradient>
          <linearGradient id={`night-hill-back-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#17243A" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#0D1626" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id={`night-hill-front-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0F192B" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#080E18" stopOpacity="0.98" />
          </linearGradient>
        </defs>

        {/* === SCENE SIANG (LIGHT MODE) === */}
        <g className="block dark:hidden" aria-hidden="true">
          {/* Grid telemetri halus */}
          <g stroke="rgba(15,23,42,0.035)" strokeWidth="1">
            {Array.from({ length: isDesktop ? 7 : 3 }).map((_, idx) => {
              const x = isDesktop ? (idx + 1) * 100 : (idx + 1) * 105;
              return <line key={`dvx-${x}`} x1={x} y1={0} x2={x} y2={road.vbH} />;
            })}
            <line x1={0} y1={60} x2={road.vbW} y2={60} />
            <line x1={0} y1={120} x2={road.vbW} y2={120} />
            <line x1={0} y1={180} x2={road.vbW} y2={180} />
          </g>

          {/* Awan putih melintas */}
          {DAY_CLOUDS.map((cloud, idx) => (
            <g
              key={`day-cloud-${idx}`}
              transform={`translate(${cloud.staticNx * road.vbW}, ${cloud.y})`}
              opacity={cloud.opacity}
            >
              {!prefersReduced && (
                <animateTransform
                  attributeName="transform"
                  type="translate"
                  from={`-60 ${cloud.y}`}
                  to={`${road.vbW + 60} ${cloud.y}`}
                  dur={cloud.dur}
                  begin={cloud.begin}
                  repeatCount="indefinite"
                />
              )}
              <g transform={`scale(${cloud.scale * (isDesktop ? 1 : 0.78)})`}>
                <path d={CLOUD_PATH} fill="#FFFFFF" />
              </g>
            </g>
          ))}

          {/* Burung kecil melayang */}
          {DAY_BIRDS.map((bird, idx) => (
            <g
              key={`day-bird-${idx}`}
              transform={`translate(${bird.x * road.vbW}, ${bird.y}) scale(${bird.scale})`}
              fill="none"
              stroke="#475569"
              strokeWidth="1.7"
              strokeLinecap="round"
              opacity="0.38"
            >
              {!prefersReduced && (
                <animateTransform
                  attributeName="transform"
                  type="translate"
                  values={`${bird.x * road.vbW} ${bird.y}; ${bird.x * road.vbW + 18} ${bird.y - 6}; ${bird.x * road.vbW} ${bird.y}`}
                  dur={bird.dur}
                  begin={bird.begin}
                  repeatCount="indefinite"
                />
              )}
              <path
                transform={`scale(${bird.scale})`}
                d="M -7 2 Q -3.5 -3.5 0 1.5 Q 3.5 -3.5 7 2"
              />
            </g>
          ))}

          {/* Matahari + sinar berputar */}
          <g transform={`translate(${celestialX}, ${celestialY}) scale(${celestialScale})`}>
            <circle cx={0} cy={0} r={68} fill={`url(#sun-halo-${uid})`} />
            <circle cx={0} cy={0} r={24} fill="#FDE68A" opacity="0.35">
              {!prefersReduced && (
                <animate
                  attributeName="r"
                  values="22;27;22"
                  dur="4s"
                  repeatCount="indefinite"
                />
              )}
            </circle>
            <g stroke="#F59E0B" strokeWidth="2.4" strokeLinecap="round" opacity="0.62">
              {!prefersReduced && (
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  from="0"
                  to="360"
                  dur="36s"
                  repeatCount="indefinite"
                />
              )}
              {SUN_RAY_ANGLES.map((angle, idx) => (
                <line
                  key={`ray-${angle}`}
                  x1={0}
                  y1={-21}
                  x2={0}
                  y2={idx % 2 === 0 ? -27 : -25}
                  transform={`rotate(${angle})`}
                />
              ))}
            </g>
            <circle cx={0} cy={0} r={16.5} fill={`url(#sun-disc-${uid})`} />
          </g>

          {/* Perbukitan hijau lembut */}
          <path d={backHillPath} fill={`url(#day-hill-back-${uid})`} />
          <path d={frontHillPath} fill={`url(#day-hill-front-${uid})`} />
        </g>

        {/* === SCENE MALAM (DARK MODE) === */}
        <g className="hidden dark:block" aria-hidden="true">
          {/* Grid telemetri halus */}
          <g stroke="rgba(255,255,255,0.035)" strokeWidth="1">
            {Array.from({ length: isDesktop ? 7 : 3 }).map((_, idx) => {
              const x = isDesktop ? (idx + 1) * 100 : (idx + 1) * 105;
              return <line key={`nvx-${x}`} x1={x} y1={0} x2={x} y2={road.vbH} />;
            })}
            <line x1={0} y1={60} x2={road.vbW} y2={60} />
            <line x1={0} y1={120} x2={road.vbW} y2={120} />
            <line x1={0} y1={180} x2={road.vbW} y2={180} />
          </g>

          {/* Hamparan bintang berkelip */}
          {NIGHT_STARS.map((star, idx) => (
            <circle
              key={`star-${idx}`}
              cx={star.nx * road.vbW}
              cy={star.ny * road.vbH}
              r={star.r}
              fill={star.tint}
              opacity={star.opacity}
            >
              {!prefersReduced && (
                <animate
                  attributeName="opacity"
                  values={`${Math.max(0.18, star.opacity * 0.35)};${star.opacity};${Math.max(0.18, star.opacity * 0.35)}`}
                  dur={star.dur}
                  begin={star.begin}
                  repeatCount="indefinite"
                />
              )}
            </circle>
          ))}

          {/* Bintang kilau 4-sisi */}
          {NIGHT_SPARKLES.map((spark, idx) => (
            <g
              key={`spark-${idx}`}
              transform={`translate(${spark.nx * road.vbW}, ${spark.ny * road.vbH})`}
            >
              <path
                d="M 0 -6 L 1.4 -1.4 L 6 0 L 1.4 1.4 L 0 6 L -1.4 1.4 L -6 0 L -1.4 -1.4 Z"
                fill="#FEF9C3"
                transform={`scale(${spark.scale * (isDesktop ? 1 : 0.8)})`}
                opacity="0.85"
              >
                {!prefersReduced && (
                  <animate
                    attributeName="opacity"
                    values="0.25;1;0.25"
                    dur={spark.dur}
                    begin={spark.begin}
                    repeatCount="indefinite"
                  />
                )}
              </path>
            </g>
          ))}

          {/* Bintang jatuh tipis */}
          {!prefersReduced && (
            <g transform={`translate(${isDesktop ? 150 : 48}, 18)`}>
              <g>
                <animateTransform
                  attributeName="transform"
                  type="translate"
                  values={isDesktop ? '0 0; 220 72; 220 72' : '0 0; 130 48; 130 48'}
                  keyTimes="0; 0.13; 1"
                  dur="9.5s"
                  begin="1.6s"
                  repeatCount="indefinite"
                />
                <line
                  x1={0}
                  y1={0}
                  x2={isDesktop ? 56 : 38}
                  y2={isDesktop ? 18 : 13}
                  stroke={`url(#shooting-grad-${uid})`}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  opacity="0"
                >
                  <animate
                    attributeName="opacity"
                    values="0; 0.9; 0; 0"
                    keyTimes="0; 0.04; 0.13; 1"
                    dur="9.5s"
                    begin="1.6s"
                    repeatCount="indefinite"
                  />
                </line>
                <circle
                  cx={isDesktop ? 56 : 38}
                  cy={isDesktop ? 18 : 13}
                  r="1.5"
                  fill="#FEFCE8"
                  opacity="0"
                >
                  <animate
                    attributeName="opacity"
                    values="0; 1; 0; 0"
                    keyTimes="0; 0.04; 0.13; 1"
                    dur="9.5s"
                    begin="1.6s"
                    repeatCount="indefinite"
                  />
                </circle>
              </g>
            </g>
          )}

          {/* Awan malam tipis */}
          <g transform={`translate(${0.28 * road.vbW}, 68)`} opacity="0.11">
            {!prefersReduced && (
              <animateTransform
                attributeName="transform"
                type="translate"
                from="-70 68"
                to={`${road.vbW + 70} 68`}
                dur="62s"
                begin="-22s"
                repeatCount="indefinite"
              />
            )}
            <g transform={`scale(${isDesktop ? 1.15 : 0.85})`}>
              <path d={CLOUD_PATH} fill="#CBD5E1" />
            </g>
          </g>

          {/* Bulan sabit + halo */}
          <g transform={`translate(${celestialX}, ${celestialY}) scale(${celestialScale})`}>
            <circle cx={0} cy={0} r={66} fill={`url(#moon-halo-${uid})`} />
            <g transform="rotate(-18)">
              <circle
                cx={0}
                cy={0}
                r={19}
                fill={`url(#moon-disc-${uid})`}
                mask={`url(#moon-mask-${uid})`}
              />
            </g>
          </g>

          {/* Siluet perbukitan malam + cahaya jauh */}
          <path d={backHillPath} fill={`url(#night-hill-back-${uid})`} />
          <path d={frontHillPath} fill={`url(#night-hill-front-${uid})`} />
          {DISTANT_LIGHTS.map((light, idx) => (
            <circle
              key={`dlight-${idx}`}
              cx={light.nx * road.vbW}
              cy={light.y}
              r={light.r}
              fill="#FDE68A"
              opacity={light.opacity}
            />
          ))}
        </g>

        {/* === JALAN UTAMA (Adaptif Light & Dark Mode) === */}
        <path
          d={road.d}
          fill="none"
          strokeWidth={isDesktop ? 36 : 31}
          strokeLinecap="round"
          className="stroke-slate-900/18 dark:stroke-black/50"
        />

        <path
          d={road.d}
          fill="none"
          strokeWidth={isDesktop ? 30 : 25}
          strokeLinecap="round"
          className="stroke-white/90 dark:stroke-[#2A3546]"
        />

        <path
          ref={roadPathRef}
          d={road.d}
          fill="none"
          strokeWidth={isDesktop ? 24 : 20}
          strokeLinecap="round"
          className="stroke-[#334155] dark:stroke-[#1B2430]"
        />

        <path
          d={road.d}
          fill="none"
          strokeWidth={isDesktop ? 24 : 20}
          strokeLinecap="round"
          className="stroke-slate-200/10 dark:stroke-slate-400/15"
        />

        <path
          d={road.d}
          fill="none"
          strokeWidth="1.8"
          strokeDasharray="7 8"
          strokeLinecap="round"
          className="stroke-white/65 dark:stroke-white/25"
        />

        {totalLength > 0 && (
          <path
            d={road.d}
            fill="none"
            stroke={`url(#road-glow-${uid})`}
            strokeWidth={isDesktop ? 16 : 14}
            strokeLinecap="round"
            strokeDasharray={totalLength}
            strokeDashoffset={strokeDashoffset}
          />
        )}

        {totalLength > 0 && (
          <path
            d={road.d}
            fill="none"
            stroke={`url(#road-active-${uid})`}
            strokeWidth={isDesktop ? 5 : 4.5}
            strokeLinecap="round"
            strokeDasharray={totalLength}
            strokeDashoffset={strokeDashoffset}
          />
        )}

        {/* Titik Awal 0 km */}
        <g transform={`translate(${startPt.x}, ${startPt.y})`}>
          <circle
            r="7"
            strokeWidth="2.5"
            className="fill-[#F5C242] stroke-white dark:stroke-[#070B14]"
          />
          <text
            y="28"
            textAnchor="middle"
            fontSize={isDesktop ? 10 : 9.5}
            fontFamily="monospace"
            fontWeight="700"
            className="fill-[#141A21] dark:fill-slate-200"
          >
            0 km
          </text>
        </g>

        {/* Titik Tengah */}
        {totalLength > 0 && (
          <g transform={`translate(${midPt.x}, ${midPt.y})`}>
            <circle
              r="4.5"
              strokeWidth="2"
              className={
                animProgress >= 0.5
                  ? 'fill-[#F5C242] stroke-white dark:stroke-[#070B14]'
                  : 'fill-slate-300 stroke-white dark:fill-[#334155] dark:stroke-[#070B14]'
              }
            />
            <text
              y={isDesktop ? 30 : 28}
              textAnchor="middle"
              fontSize={isDesktop ? 10 : 9.5}
              fontFamily="monospace"
              fontWeight="600"
              className="fill-slate-700 dark:fill-slate-400"
            >
              {Math.round(maxVisualKm / 2)} km
            </text>
          </g>
        )}

        {/* Titik Akhir */}
        {totalLength > 0 && (
          <g transform={`translate(${endPt.x}, ${endPt.y})`}>
            <circle
              r="7"
              strokeWidth="2.5"
              style={
                animProgress >= 0.99
                  ? { fill: accentHex, stroke: '#F5C242' }
                  : undefined
              }
              className={
                animProgress >= 0.99
                  ? undefined
                  : 'fill-white stroke-slate-500 dark:fill-[#1E293B] dark:stroke-[#64748B]'
              }
            />
            <text
              y="28"
              textAnchor="middle"
              fontSize={isDesktop ? 10 : 9.5}
              fontFamily="monospace"
              fontWeight="700"
              className="fill-[#141A21] dark:fill-slate-200"
            >
              {maxVisualKm} km
            </text>
          </g>
        )}

        {/* Pulse marker kendaraan */}
        {totalLength > 0 && (
          <g transform={`translate(${vehiclePt.x}, ${vehiclePt.y})`}>
            <circle r="10" fill="#F5C242" opacity="0.24">
              {!prefersReduced && (
                <>
                  <animate attributeName="r" values="8;20;8" dur="2.2s" repeatCount="indefinite" />
                  <animate
                    attributeName="opacity"
                    values="0.34;0.05;0.34"
                    dur="2.2s"
                    repeatCount="indefinite"
                  />
                </>
              )}
            </circle>
          </g>
        )}

        {/* Kendaraan (bayangan kontak roda & sorot lampu malam sudah di dalam VehicleSvg) */}
        {totalLength > 0 && (
          <g
            transform={`translate(${vehiclePt.x}, ${vehiclePt.y}) rotate(${vehiclePt.angle}) scale(${road.vehicleScale})`}
          >
            <VehicleSvg id={vehicle.id} accentHex={accentHex} isMoving={isMoving} />
          </g>
        )}

        {/* Badge Floating ± km */}
        {totalLength > 0 && (
          <g>
            <line
              x1={vehiclePt.x}
              y1={vehiclePt.y - 32}
              x2={clampedPillX}
              y2={pillY + 12}
              strokeWidth="1"
              strokeDasharray="2 2"
              className="stroke-[#B8890D]/50 dark:stroke-[#F5C242]/35"
            />
            <rect
              x={clampedPillX - halfPill}
              y={pillY - 12}
              width={halfPill * 2}
              height="24"
              rx="12"
              strokeWidth="1.25"
              className="fill-white/95 stroke-[#E5AC1F] dark:fill-[#141A21]/95 dark:stroke-[#F5C242]"
            />
            <text
              x={clampedPillX}
              y={pillY + 4}
              textAnchor="middle"
              fontSize={isDesktop ? 11 : 10}
              fontFamily="monospace"
              fontWeight="700"
              className="fill-[#141A21] dark:fill-[#F5C242]"
            >
              ± {displayKm} km
            </text>
          </g>
        )}
      </svg>

      {/* Footer note */}
      <div className="relative z-10 border-t border-emerald-950/[0.08] bg-white/70 px-4 py-2.5 text-center text-[11px] text-slate-600 backdrop-blur-xs dark:border-white/[0.07] dark:bg-[#050912]/65 dark:text-slate-400">
        Estimasi dihitung pada kondisi jalan {traffic.hint.toLowerCase()} dan bisa berbeda tergantung gaya berkendara.
      </div>
    </div>
  );
}

export function BbmStation({ products }: { products: Product[] }) {
  const { items, addItem } = useCart();
  const router = useRouter();

  const fuels: FuelItem[] = useMemo(() => {
    const dbBbm = products.filter((p) => {
      const cat = (p.category ?? '').toLowerCase();
      const name = (p.name ?? '').toLowerCase();
      return (
        cat.includes('bbm') ||
        name.includes('pertalite') ||
        name.includes('pertamax') ||
        name.includes('solar') ||
        name.includes('dex')
      );
    });

    if (dbBbm.length > 0) {
      return dbBbm.map((p) => {
        const palette = resolveFuelPalette(p.name);
        const status: FuelItem['stokStatus'] =
          p.stock <= 0 ? 'habis' : p.stock <= 5 ? 'hampir-habis' : 'tersedia';
        const rawUnit = (p.unit ?? '').trim() || 'Liter';

        return {
          id: p.id,
          nama: p.name,
          harga: p.price,
          rawUnit,
          displayUnit: getDisplayUnit(rawUnit),
          stokStatus: status,
          stokAngka: p.stock,
          ron: palette.ronDefault,
          deskripsi:
            p.description?.trim() ||
            (palette.variant === 'pertamax'
              ? 'Pembakaran lebih bersih dan responsif untuk mesin modern.'
              : palette.variant === 'turbo'
                ? 'Oktan tinggi untuk tarikan maksimal dan mesin bertekanan tinggi.'
                : palette.variant === 'diesel'
                  ? 'Bahan bakar mesin diesel dengan cetane seimbang.'
                  : 'Bahan bakar harian ekonomis untuk mobilitas rutin.'),
          palette,
          product: p,
        };
      });
    }

    return bbm.jenis.map((item) => {
      const palette = resolveFuelPalette(item.nama);
      const rawUnit = (item.satuan ?? '').trim() || 'Liter';
      return {
        id: item.id,
        nama: item.nama,
        harga: item.harga,
        rawUnit,
        displayUnit: getDisplayUnit(rawUnit),
        stokStatus: (item.stok as FuelItem['stokStatus']) || 'tersedia',
        stokAngka: null,
        ron: palette.ronDefault,
        deskripsi:
          palette.variant === 'pertamax'
            ? 'Pembakaran lebih bersih dan responsif untuk mesin modern.'
            : 'Bahan bakar harian ekonomis untuk mobilitas rutin.',
        palette,
        product: null,
      };
    });
  }, [products]);

  const [selectedId, setSelectedId] = useState<string>(fuels[0]?.id ?? '');
  const [liter, setLiter] = useState<number>(2);
  const [literInput, setLiterInput] = useState<string>('2');
  const [vehicleId, setVehicleId] = useState<VehicleId>('motor-matic');
  const [trafficId, setTrafficId] = useState<TrafficMode['id']>('normal');
  const [adding, setAdding] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [replaySeed, setReplaySeed] = useState(0);

  const selectedFuel = fuels.find((f) => f.id === selectedId) ?? fuels[0];
  const selectedVehicle = VEHICLES.find((v) => v.id === vehicleId) ?? VEHICLES[0];
  const selectedTraffic = TRAFFIC_MODES.find((t) => t.id === trafficId) ?? TRAFFIC_MODES[1];

  const isOutOfStock =
    !selectedFuel ||
    selectedFuel.stokStatus === 'habis' ||
    selectedFuel.stokStatus === 'belum tersedia';

  const maxOrderLiter = useMemo(() => {
    if (!selectedFuel) return 1;
    if (selectedFuel.stokAngka !== null && selectedFuel.stokAngka > 0) {
      return Math.min(50, Math.floor(selectedFuel.stokAngka));
    }
    if (selectedFuel.stokAngka === 0) return 1;
    return 50;
  }, [selectedFuel]);

  useEffect(() => {
    if (liter > maxOrderLiter) {
      setLiter(maxOrderLiter);
      setLiterInput(String(maxOrderLiter));
    }
  }, [liter, maxOrderLiter]);

  const safeLiter = clamp(Math.floor(Number.isFinite(liter) ? liter : 1), 1, maxOrderLiter);

  const applyLiter = useCallback(
    (nextVal: number) => {
      const clamped = clamp(Math.floor(Number.isFinite(nextVal) ? nextVal : 1), 1, maxOrderLiter);
      setLiter(clamped);
      setLiterInput(String(clamped));
    },
    [maxOrderLiter],
  );

  const handleSelectFuel = (fuel: FuelItem) => {
    setSelectedId(fuel.id);
    const nextMax =
      fuel.stokAngka !== null && fuel.stokAngka > 0
        ? Math.min(50, Math.floor(fuel.stokAngka))
        : 50;
    const clamped = clamp(liter, 1, Math.max(1, nextMax));
    setLiter(clamped);
    setLiterInput(String(clamped));
  };

  useEffect(() => {
    if (selectedFuel?.product?.image_url) {
      preloadProductCutout(selectedFuel.product.image_url);
    }
  }, [selectedFuel?.product?.image_url]);

  const totalBayar = selectedFuel ? selectedFuel.harga * safeLiter : 0;

  const effectiveKmPerLiter =
    Math.round(selectedVehicle.kmPerLiter * selectedTraffic.factor * 10) / 10;
  const estimatedDistanceKm = Math.round(safeLiter * effectiveKmPerLiter);
  const costPerKm = estimatedDistanceKm > 0 ? Math.round(totalBayar / estimatedDistanceKm) : 0;
  const estimatedMinutes = Math.round((estimatedDistanceKm / selectedTraffic.avgSpeedKmh) * 60);
  const roundTripRadiusKm = Math.max(1, Math.round(estimatedDistanceKm / 2));
  const dailyUsageDays = Math.max(1, Math.round((estimatedDistanceKm / 20) * 10) / 10);

  const scaleStep = selectedVehicle.isCar ? 20 : 50;
  const baseScaleKm =
    Math.ceil((selectedVehicle.kmPerLiter * 10 * 1.15) / scaleStep) * scaleStep;
  const maxVisualKm = Math.max(
    baseScaleKm,
    Math.ceil(estimatedDistanceKm / scaleStep) * scaleStep,
  );
  const routeProgress = clamp(estimatedDistanceKm / maxVisualKm, 0, 1);

  const melebihiStok =
    selectedFuel?.stokAngka !== null &&
    selectedFuel?.stokAngka !== undefined &&
    selectedFuel.stokAngka > 0 &&
    safeLiter > selectedFuel.stokAngka;

  const isDieselOnBike = selectedFuel?.palette.variant === 'diesel' && !selectedVehicle.isCar;

  const cartItemCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items],
  );

  async function handleAddToCart(e: React.MouseEvent<HTMLButtonElement>) {
    if (!selectedFuel?.product || isOutOfStock || melebihiStok) return;
    const triggerBtn = e.currentTarget;
    if (selectedFuel.product.image_url) {
      preloadProductCutout(selectedFuel.product.image_url);
    }
    setAdding(true);
    try {
      const ok = await addItem(selectedFuel.product, safeLiter);
      if (ok) {
        flyToCart({
          sourceEl: triggerBtn,
          imageSrc: selectedFuel.product.image_url ?? null,
          duration: 640,
        });
        setJustAdded(true);
        window.setTimeout(() => setJustAdded(false), 1800);
      }
    } finally {
      setAdding(false);
    }
  }

  async function handleDirectCheckout() {
    if (!selectedFuel?.product || isOutOfStock || melebihiStok) return;
    setAdding(true);
    try {
      const ok = await addItem(selectedFuel.product, safeLiter);
      if (!ok) return;
      router.push('/cart');
    } finally {
      setAdding(false);
    }
  }

  const whatsappText = selectedFuel
    ? `Halo ${site.namaWarung}, saya ingin tanya/pesan *${selectedFuel.nama}* sebanyak *${safeLiter} ${selectedFuel.displayUnit}* (${formatRupiah(totalBayar)}).`
    : `Halo ${site.namaWarung}, saya ingin tanya ketersediaan BBM eceran.`;

  const sliderPercent = maxOrderLiter > 1 ? ((safeLiter - 1) / (maxOrderLiter - 1)) * 100 : 100;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen pb-28 lg:pb-20">
        {/* Hero clean Reefite */}
        <section className="relative overflow-hidden border-b border-black/[0.06] bg-[#F7F8FA] pb-10 pt-24 dark:border-white/[0.08] dark:bg-[#0F1419] sm:pb-12 sm:pt-28 lg:pt-32">
          <div className="container-page relative">
            <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="max-w-xl"
              >
                <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                  <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
                  LAYANAN BBM ECERAN
                </p>
                <h1 className="mt-2.5 font-display text-3xl font-bold tracking-tight text-[#141A21] dark:text-white sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
                  BBM Eceran Siap Pesan
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-[15px]">
                  Cek harga dan sisa stok terbaru, atur takaran liter, lalu hitung estimasi jarak tempuh kendaraan sebelum checkout.
                </p>
              </motion.div>

              {fuels.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-wrap gap-2.5 lg:justify-end"
                >
                  {fuels.map((fuel) => {
                    const active = selectedFuel?.id === fuel.id;
                    const stock = STOCK_META[fuel.stokStatus] ?? STOCK_META.tersedia;
                    return (
                      <button
                        key={`quick-${fuel.id}`}
                        type="button"
                        onClick={() => handleSelectFuel(fuel)}
                        aria-pressed={active}
                        className={`group relative flex cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-all duration-200 ${
                          active
                            ? 'border-[#F5C242] bg-white shadow-[0_10px_28px_-14px_rgba(245,194,66,0.55)] dark:bg-[#141B22]'
                            : 'border-black/[0.06] bg-white/75 hover:border-black/15 hover:bg-white dark:border-white/[0.08] dark:bg-[#141B22]/70 dark:hover:border-white/20 dark:hover:bg-[#141B22]'
                        }`}
                      >
                        <div className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#F7F8FA] dark:bg-[#0F1419]">
                          <FuelPumpIcon
                            variant={fuel.palette.variant}
                            className="size-8 transition-transform duration-200 group-hover:scale-105"
                          />
                        </div>
                        <div className="min-w-0 pr-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-display text-xs font-bold text-[#141A21] dark:text-white">
                              {fuel.nama}
                            </span>
                            <span
                              className="size-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: stock.dotColor }}
                              title={stock.label}
                            />
                          </div>
                          <p className="font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                            {formatRupiah(fuel.harga)}
                            <span className="font-sans text-[11px] font-normal text-slate-400">
                              /{fuel.displayUnit === 'Liter' ? 'L' : fuel.displayUnit}
                            </span>
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </div>
          </div>
        </section>

        {/* Panel Pemesanan Utama */}
        <section className="container-page pt-8 sm:pt-10">
          <div className="overflow-hidden rounded-3xl border border-black/[0.07] bg-white shadow-[0_14px_44px_-28px_rgba(15,23,42,0.2)] dark:border-white/[0.08] dark:bg-[#141B22]">
            <div className="grid lg:grid-cols-12">
              <div className="space-y-8 p-5 sm:p-8 lg:col-span-7">
                {/* 01. Pilih Bahan Bakar */}
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-bold text-[#B8890D] dark:text-[#F5C242]">
                        01
                      </span>
                      <h2 className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white">
                        Pilih Bahan Bakar
                      </h2>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {fuels.length} jenis aktif
                    </span>
                  </div>

                  <div
                    className={`mt-4 grid gap-3.5 ${
                      fuels.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                    }`}
                  >
                    {fuels.map((item) => {
                      const active = selectedFuel?.id === item.id;
                      const stock = STOCK_META[item.stokStatus] ?? STOCK_META.tersedia;

                      return (
                        <motion.button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectFuel(item)}
                          whileTap={{ scale: 0.99 }}
                          className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border p-5 text-left transition-all duration-200 ${
                            active
                              ? 'border-[#F5C242] bg-[#F5C242]/[0.06] ring-1 ring-[#F5C242]/50 dark:bg-[#F5C242]/[0.06]'
                              : 'border-black/[0.07] bg-[#F7F8FA] hover:border-black/15 dark:border-white/[0.08] dark:bg-[#0F1419] dark:hover:border-white/20'
                          }`}
                        >
                          <span
                            className="absolute inset-x-0 top-0 h-[2.5px] transition-opacity duration-200"
                            style={{
                              backgroundColor: item.palette.accentHex,
                              opacity: active ? 1 : 0.45,
                            }}
                            aria-hidden="true"
                          />

                          <div
                            className={`flex gap-4 ${
                              fuels.length === 1
                                ? 'flex-col sm:flex-row sm:items-center'
                                : 'flex-col'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="relative flex size-16 shrink-0 items-center justify-center rounded-2xl border border-black/[0.06] bg-white shadow-xs dark:border-white/[0.08] dark:bg-[#171F28]">
                                <FuelPumpIcon
                                  variant={item.palette.variant}
                                  active={active}
                                  className="size-13 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-105"
                                />
                              </div>

                              {fuels.length > 1 && (
                                <div className="flex flex-col items-end gap-1.5">
                                  <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.06] bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-200">
                                    <span
                                      className="size-1.5 rounded-full"
                                      style={{ backgroundColor: stock.dotColor }}
                                    />
                                    {stock.label}
                                  </span>
                                  <span
                                    className="rounded-md px-2 py-0.5 font-mono text-[10px] font-bold text-white"
                                    style={{ backgroundColor: item.palette.accentHex }}
                                  >
                                    {item.ron}
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className="text-[10px] font-bold uppercase tracking-[0.14em]"
                                  style={{ color: item.palette.accentHex }}
                                >
                                  {item.palette.seriesLabel}
                                </span>
                                {fuels.length === 1 && (
                                  <>
                                    <span
                                      className="rounded-md px-2 py-0.5 font-mono text-[10px] font-bold text-white"
                                      style={{ backgroundColor: item.palette.accentHex }}
                                    >
                                      {item.ron}
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.06] bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-200">
                                      <span
                                        className="size-1.5 rounded-full"
                                        style={{ backgroundColor: stock.dotColor }}
                                      />
                                      {stock.label}
                                    </span>
                                  </>
                                )}
                              </div>

                              <h3 className="mt-1 font-display text-lg font-bold text-[#141A21] dark:text-white">
                                {item.nama}
                              </h3>
                              <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                                {item.deskripsi}
                              </p>

                              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
                                <div>
                                  <span className="font-mono text-xl font-bold tabular-nums text-[#141A21] dark:text-white">
                                    {formatRupiah(item.harga)}
                                  </span>
                                  <span className="ml-1 text-xs text-slate-500 dark:text-slate-400">
                                    /{item.displayUnit}
                                  </span>
                                </div>
                                {item.stokAngka !== null && item.stokAngka > 0 && (
                                  <span className="font-mono text-xs font-medium tabular-nums text-slate-600 dark:text-slate-400">
                                    Sisa {item.stokAngka}{' '}
                                    {item.displayUnit === 'Liter' ? 'L' : item.displayUnit}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>

                {/* 02. Atur Takaran Liter */}
                <div className="border-t border-black/[0.06] pt-7 dark:border-white/[0.08]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-bold text-[#B8890D] dark:text-[#F5C242]">
                        02
                      </span>
                      <h2 className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white">
                        Atur Takaran
                      </h2>
                    </div>
                    <span className="font-mono text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                      Maks {maxOrderLiter} {selectedFuel?.displayUnit ?? 'Liter'}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {LITER_PRESETS.map((val) => {
                      const disabledPreset =
                        isOutOfStock ||
                        (selectedFuel?.stokAngka !== null &&
                          selectedFuel?.stokAngka !== undefined &&
                          val > selectedFuel.stokAngka);
                      const activePreset = safeLiter === val && !disabledPreset;

                      return (
                        <button
                          key={val}
                          type="button"
                          disabled={disabledPreset}
                          onClick={() => applyLiter(val)}
                          className={`relative cursor-pointer rounded-full px-4 py-2 font-mono text-xs font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                            activePreset
                              ? 'text-[#141A21]'
                              : 'border border-black/[0.07] bg-[#F7F8FA] text-slate-700 hover:border-black/20 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#0F1419] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white'
                          }`}
                        >
                          {activePreset && (
                            <motion.span
                              layoutId="liter-preset-pill"
                              transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                              className="absolute inset-0 rounded-full bg-[#F5C242]"
                            />
                          )}
                          <span className="relative z-10">{val} L</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-5 space-y-2">
                    <div className="relative flex h-6 items-center">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.1]">
                        <div
                          className="h-full rounded-full bg-[#F5C242] transition-[width] duration-150"
                          style={{ width: `${sliderPercent}%` }}
                        />
                      </div>
                      <div
                        className="pointer-events-none absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#141A21] bg-[#F5C242] shadow-md transition-[left] duration-150 dark:border-white"
                        style={{ left: `${sliderPercent}%` }}
                      />
                      <input
                        type="range"
                        aria-label="Geser jumlah liter"
                        min={1}
                        max={maxOrderLiter}
                        step={1}
                        disabled={isOutOfStock || maxOrderLiter <= 1}
                        value={safeLiter}
                        onChange={(e) => applyLiter(Number(e.target.value))}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="inline-flex items-center rounded-2xl border border-black/[0.08] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#0F1419]">
                      <button
                        type="button"
                        disabled={isOutOfStock || safeLiter <= 1}
                        onClick={() => applyLiter(safeLiter - 1)}
                        aria-label="Kurangi 1 liter"
                        className="flex size-10 cursor-pointer items-center justify-center rounded-xl bg-white text-[#141A21] shadow-2xs transition hover:bg-[#F5C242] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[#171F28] dark:text-white dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
                      >
                        <Minus className="size-4" />
                      </button>

                      <input
                        id="jumlah-liter"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={maxOrderLiter}
                        step={1}
                        disabled={isOutOfStock}
                        value={literInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setLiterInput(raw);
                          const parsed = parseInt(raw, 10);
                          if (Number.isFinite(parsed) && parsed >= 1) {
                            setLiter(clamp(parsed, 1, maxOrderLiter));
                          }
                        }}
                        onBlur={() => applyLiter(parseInt(literInput, 10) || 1)}
                        className="w-16 bg-transparent text-center font-mono text-lg font-bold tabular-nums text-[#141A21] outline-none disabled:opacity-40 dark:text-white"
                      />

                      <button
                        type="button"
                        disabled={isOutOfStock || safeLiter >= maxOrderLiter}
                        onClick={() => applyLiter(safeLiter + 1)}
                        aria-label="Tambah 1 liter"
                        className="flex size-10 cursor-pointer items-center justify-center rounded-xl bg-white text-[#141A21] shadow-2xs transition hover:bg-[#F5C242] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[#171F28] dark:text-white dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
                      >
                        <Plus className="size-4" />
                      </button>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Estimasi tempuh ({selectedVehicle.shortLabel})
                      </p>
                      <p className="font-mono text-sm font-bold tabular-nums text-[#141A21] dark:text-white">
                        ± {estimatedDistanceKm.toLocaleString('id-ID')} km
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Kolom Kanan: Ringkasan Pesanan & Checkout */}
              <div className="flex flex-col justify-between border-t border-black/[0.06] bg-[#F7F8FA] p-5 dark:border-white/[0.08] dark:bg-[#0F1419] sm:p-8 lg:col-span-5 lg:border-l lg:border-t-0">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#B8890D] dark:text-[#F5C242]">
                      03
                    </span>
                    <h2 className="font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white">
                      Ringkasan Pesanan
                    </h2>
                  </div>

                  <div className="mt-5 overflow-hidden rounded-2xl border border-black/[0.07] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
                    <div
                      className="h-[3px] w-full transition-colors duration-300"
                      style={{ backgroundColor: selectedFuel?.palette.accentHex ?? '#F5C242' }}
                    />

                    <div className="flex items-center gap-3.5 border-b border-dashed border-black/[0.09] p-4 dark:border-white/[0.1] sm:p-5">
                      <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#F7F8FA] dark:bg-[#0F1419]">
                        <FuelPumpIcon
                          variant={selectedFuel?.palette.variant ?? 'pertalite'}
                          active
                          className="size-10"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-sm font-bold text-[#141A21] dark:text-white">
                          {selectedFuel?.nama ?? '-'}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {selectedFuel?.ron} · {selectedFuel ? formatRupiah(selectedFuel.harga) : '-'}/
                          {selectedFuel?.displayUnit ?? 'Liter'}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 p-4 text-xs sm:p-5 sm:text-[13px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">Takaran</span>
                        <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                          {safeLiter} {selectedFuel?.displayUnit ?? 'Liter'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">
                          Est. jarak ({selectedVehicle.shortLabel})
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                          ± {estimatedDistanceKm.toLocaleString('id-ID')} km
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">Biaya per km</span>
                        <span className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-300">
                          ± {formatRupiah(costPerKm)}/km
                        </span>
                      </div>

                      {selectedFuel &&
                        selectedFuel.rawUnit.toLowerCase() !==
                          selectedFuel.displayUnit.toLowerCase() && (
                          <p className="rounded-lg bg-[#F7F8FA] px-3 py-2 text-[11px] text-slate-500 dark:bg-[#0F1419] dark:text-slate-400">
                            Tercatat sebagai {safeLiter} {selectedFuel.rawUnit} di keranjang belanja.
                          </p>
                        )}

                      <div className="flex items-baseline justify-between gap-2 border-t border-dashed border-black/[0.09] pt-4 dark:border-white/[0.1]">
                        <span className="text-sm font-bold text-[#141A21] dark:text-white">
                          Total Bayar
                        </span>
                        <AnimatedNumber
                          value={totalBayar}
                          format={formatRupiahStable}
                          className="font-mono text-2xl font-bold tabular-nums text-[#141A21] dark:text-white sm:text-[26px]"
                        />
                      </div>
                    </div>
                  </div>

                  <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    <Info className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                      Bisa digabung dengan belanja sembako. Opsi Ambil di Toko atau Antar dipilih saat Checkout.
                    </span>
                  </p>
                </div>

                <div className="mt-6 space-y-2.5">
                  {selectedFuel?.product ? (
                    <>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.985 }}
                        disabled={isOutOfStock || melebihiStok || adding}
                        onClick={handleAddToCart}
                        className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#F5C242] px-6 py-3.5 text-sm font-bold text-[#141A21] shadow-[0_10px_24px_-12px_rgba(245,194,66,0.7)] transition-colors hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <AnimatePresence mode="wait" initial={false}>
                          {justAdded ? (
                            <motion.span
                              key="added"
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -4 }}
                              className="inline-flex items-center gap-2"
                            >
                              <Check className="size-4" /> Ditambahkan ke Keranjang
                            </motion.span>
                          ) : (
                            <motion.span
                              key="idle"
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -4 }}
                              className="inline-flex items-center gap-2"
                            >
                              <ShoppingBag className="size-4" />
                              {isOutOfStock
                                ? 'Stok Habis'
                                : adding
                                  ? 'Menambahkan...'
                                  : `Tambah ke Keranjang · ${safeLiter} ${selectedFuel.displayUnit === 'Liter' ? 'L' : selectedFuel.displayUnit}`}
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </motion.button>

                      {cartItemCount > 0 ? (
                        <Link
                          href="/cart"
                          className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-black/[0.12] bg-white px-6 py-3 text-sm font-semibold text-[#141A21] transition-colors hover:border-black/25 dark:border-white/[0.14] dark:bg-[#141B22] dark:text-white dark:hover:border-white/30"
                        >
                          Lihat Keranjang ({cartItemCount}) <ArrowRight className="size-4" />
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled={isOutOfStock || melebihiStok || adding}
                          onClick={handleDirectCheckout}
                          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-black/[0.12] bg-white px-6 py-3 text-sm font-semibold text-[#141A21] transition-colors hover:border-black/25 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.14] dark:bg-[#141B22] dark:text-white dark:hover:border-white/30"
                        >
                          Pesan & Checkout <ArrowRight className="size-4" />
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="rounded-xl border border-[#F5C242]/40 bg-[#F5C242]/10 p-3 text-center text-xs text-[#141A21] dark:text-[#F5C242]">
                      Produk BBM belum aktif di katalog. Pesan sementara lewat WhatsApp.
                    </div>
                  )}

                  <a
                    href={waLink(whatsappText)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 pt-2 text-xs font-medium text-slate-500 transition-colors hover:text-[#141A21] dark:text-slate-400 dark:hover:text-[#F5C242]"
                  >
                    <MessageCircle className="size-3.5" /> Tanya stok via WhatsApp
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Simulator Jarak Tempuh Interaktif */}
        <section className="container-page pt-12 sm:pt-16">
          <div className="overflow-hidden rounded-3xl border border-black/[0.07] bg-white p-5 shadow-[0_14px_44px_-28px_rgba(15,23,42,0.2)] dark:border-white/[0.08] dark:bg-[#141B22] sm:p-8">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-xl">
                <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                  <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
                  SIMULATOR JARAK
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white sm:text-3xl">
                  Estimasi perjalanan {safeLiter} {selectedFuel?.displayUnit ?? 'Liter'}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Pilih jenis kendaraan dan kondisi jalan untuk melihat posisi perjalanan di rute simulasi.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setReplaySeed((n) => n + 1)}
                className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-full border border-black/[0.1] bg-[#F7F8FA] px-4 py-2 text-xs font-semibold text-[#141A21] transition-colors hover:border-[#F5C242] hover:bg-[#F5C242] dark:border-white/[0.1] dark:bg-[#0F1419] dark:text-white dark:hover:border-[#F5C242] dark:hover:bg-[#F5C242] dark:hover:text-[#141A21]"
              >
                <RotateCcw className="size-3.5" /> Putar Ulang Rute
              </button>
            </div>

            <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex lg:flex-wrap">
                {VEHICLES.map((v) => {
                  const active = v.id === selectedVehicle.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVehicleId(v.id)}
                      className={`relative flex cursor-pointer items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                        active
                          ? 'border-[#F5C242] text-[#141A21]'
                          : 'border-black/[0.07] bg-[#F7F8FA] text-slate-700 hover:border-black/20 dark:border-white/[0.08] dark:bg-[#0F1419] dark:text-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="vehicle-selector-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-2xl bg-[#F5C242]"
                        />
                      )}
                      <VehicleMiniIcon id={v.id} className="relative z-10 h-4.5 w-8 shrink-0" />
                      <div className="relative z-10 min-w-0">
                        <p className="truncate font-display text-xs font-bold leading-tight">
                          {v.shortLabel}
                        </p>
                        <p
                          className={`font-mono text-[10px] tabular-nums ${
                            active ? 'text-[#141A21]/75' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {v.kmPerLiter} km/L
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="inline-flex w-full rounded-2xl border border-black/[0.07] bg-[#F7F8FA] p-1 dark:border-white/[0.08] dark:bg-[#0F1419] sm:w-fit">
                {TRAFFIC_MODES.map((mode) => {
                  const active = mode.id === selectedTraffic.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setTrafficId(mode.id)}
                      className={`relative flex-1 cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors sm:flex-initial ${
                        active
                          ? 'text-[#141A21] dark:text-white'
                          : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="traffic-selector-pill"
                          transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                          className="absolute inset-0 rounded-xl bg-white shadow-xs dark:bg-[#1E2732]"
                        />
                      )}
                      <span className="relative z-10">{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {isDieselOnBike && selectedFuel && (
              <p className="mt-4 flex items-center gap-2 rounded-xl border border-[#F5C242]/30 bg-[#F5C242]/10 px-3.5 py-2 text-xs text-[#141A21] dark:text-[#F5C242]">
                <Info className="size-3.5 shrink-0" />
                <span>
                  Catatan: {selectedFuel.nama} ditujukan untuk mesin diesel; simulasi motor hanya ilustrasi jarak.
                </span>
              </p>
            )}

            <div className="mt-5">
              <FuelRouteCanvas
                vehicle={selectedVehicle}
                traffic={selectedTraffic}
                targetProgress={routeProgress}
                estimatedDistanceKm={estimatedDistanceKm}
                maxVisualKm={maxVisualKm}
                accentHex={selectedFuel?.palette.accentHex ?? '#F5C242'}
                startLabel={site.namaWarung}
                replaySeed={replaySeed}
              />
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-4 dark:border-white/[0.08] dark:bg-[#0F1419]">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <Gauge className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" /> Jarak Sekali Jalan
                </div>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#141A21] dark:text-white">
                  ± <AnimatedNumber value={estimatedDistanceKm} /> km
                </p>
              </div>

              <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-4 dark:border-white/[0.08] dark:bg-[#0F1419]">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <RotateCcw className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" /> Radius PP
                </div>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#141A21] dark:text-white">
                  ± <AnimatedNumber value={roundTripRadiusKm} /> km
                </p>
              </div>

              <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-4 dark:border-white/[0.08] dark:bg-[#0F1419]">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <Clock className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" /> Waktu Berkendara
                </div>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#141A21] dark:text-white">
                  ± {formatDuration(estimatedMinutes)}
                </p>
              </div>

              <div className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-4 dark:border-white/[0.08] dark:bg-[#0F1419]">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <CalendarClock className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" /> Pakai Harian (20 km)
                </div>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#141A21] dark:text-white">
                  ± {dailyUsageDays.toLocaleString('id-ID')} hari
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Jam Pelayanan & Standar Keamanan */}
        <section className="mt-14 border-y border-black/[0.06] bg-[#F7F8FA] py-14 dark:border-white/[0.08] dark:bg-[#0F1419]">
          <div className="container-page grid gap-5 lg:grid-cols-2">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-3xl border border-black/[0.07] bg-white p-6 dark:border-white/[0.08] dark:bg-[#141B22] sm:p-7"
            >
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-[#F5C242]/15 text-[#B8890D] dark:text-[#F5C242]">
                  <Clock className="size-5" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    Jadwal Layanan
                  </p>
                  <h2 className="font-display text-lg font-bold text-[#141A21] dark:text-white">
                    Jam Pelayanan BBM
                  </h2>
                </div>
              </div>
              <ul className="mt-5 divide-y divide-black/[0.06] text-sm dark:divide-white/[0.08]">
                {bbm.jamPelayanan.map((j) => (
                  <li key={j.hari} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                    <span className="text-slate-600 dark:text-slate-400">{j.hari}</span>
                    <span className="font-mono font-semibold tabular-nums text-[#141A21] dark:text-white">
                      {j.jam}
                    </span>
                  </li>
                ))}
              </ul>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.4, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-3xl border border-black/[0.07] bg-white p-6 dark:border-white/[0.08] dark:bg-[#141B22] sm:p-7"
            >
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-[#F5C242]/15 text-[#B8890D] dark:text-[#F5C242]">
                  <ShieldCheck className="size-5" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    Keamanan
                  </p>
                  <h2 className="font-display text-lg font-bold text-[#141A21] dark:text-white">
                    Standar Pengisian
                  </h2>
                </div>
              </div>
              <ul className="mt-5 space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {SAFETY_POINTS.map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#B8890D] dark:text-[#F5C242]" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-4xl px-4 pt-14 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
              <span className="size-1.5 rounded-full bg-[#F5C242]" aria-hidden="true" />
              PERTANYAAN UMUM
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#141A21] dark:text-white sm:text-3xl">
              FAQ BBM Eceran
            </h2>
          </div>
          <div className="mt-8">
            <Faq items={bbm.faq} />
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}