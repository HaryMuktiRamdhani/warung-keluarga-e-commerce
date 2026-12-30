'use client';

import { useEffect, useId, useRef } from 'react';
import { animate, useMotionValue } from 'framer-motion';

export type FuelVariant = 'pertalite' | 'pertamax' | 'turbo' | 'diesel';
export type VehicleId = 'motor-matic' | 'motor-sport' | 'mobil-lcgc' | 'mobil-mpv';

export interface FuelVisualPalette {
  variant: FuelVariant;
  accentHex: string;
  bodyTop: string;
  bodyBottom: string;
  seriesLabel: string;
  ronDefault: string;
}

export const FUEL_PALETTES: Record<FuelVariant, FuelVisualPalette> = {
  pertalite: {
    variant: 'pertalite',
    accentHex: '#16A34A',
    bodyTop: '#22C55E',
    bodyBottom: '#15803D',
    seriesLabel: 'Hemat Harian',
    ronDefault: 'RON 90',
  },
  pertamax: {
    variant: 'pertamax',
    accentHex: '#2563EB',
    bodyTop: '#3B82F6',
    bodyBottom: '#1D4ED8',
    seriesLabel: 'Oktan Tinggi',
    ronDefault: 'RON 92',
  },
  turbo: {
    variant: 'turbo',
    accentHex: '#DC2626',
    bodyTop: '#EF4444',
    bodyBottom: '#B91C1C',
    seriesLabel: 'Performa Tinggi',
    ronDefault: 'RON 98',
  },
  diesel: {
    variant: 'diesel',
    accentHex: '#D97706',
    bodyTop: '#F59E0B',
    bodyBottom: '#B45309',
    seriesLabel: 'Diesel Series',
    ronDefault: 'CN 51',
  },
};

export function resolveFuelPalette(name: string): FuelVisualPalette {
  const lower = (name ?? '').toLowerCase();
  if (lower.includes('turbo') || lower.includes('merah')) {
    return FUEL_PALETTES.turbo;
  }
  if (lower.includes('pertamax')) {
    return FUEL_PALETTES.pertamax;
  }
  if (lower.includes('dex') || lower.includes('solar') || lower.includes('diesel')) {
    return FUEL_PALETTES.diesel;
  }
  return FUEL_PALETTES.pertalite;
}

/**
 * Ikon pompa & nozzle BBM kustom dengan shading metalik realistis.
 * Warna asli jenis BBM terkunci di dalam ikon agar tema halaman tetap bersih.
 */
export function FuelPumpIcon({
  variant,
  className = 'size-12',
  active = false,
}: {
  variant: FuelVariant;
  className?: string;
  active?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const palette = FUEL_PALETTES[variant];

  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient
          id={`body-${uid}`}
          x1="12"
          y1="8"
          x2="40"
          y2="54"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={palette.bodyTop} />
          <stop offset="100%" stopColor={palette.bodyBottom} />
        </linearGradient>
        <linearGradient
          id={`gloss-${uid}`}
          x1="12"
          y1="8"
          x2="36"
          y2="28"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`metal-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="50%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient
          id={`base-${uid}`}
          x1="8"
          y1="53"
          x2="44"
          y2="58"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#334155" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>

      {/* Bayangan dasar */}
      <ellipse cx="30" cy="57.5" rx="20" ry="2.8" fill="#000000" opacity="0.24" />

      {/* Selang karet melengkung */}
      <path
        d="M 40 24 C 46 24, 46 39, 44 45 C 42.6 49, 49.5 50.5, 51.5 45 C 53 40.5, 53 33, 52.5 26"
        stroke="#1E293B"
        strokeWidth="3.6"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M 40 24 C 46 24, 46 39, 44 45 C 42.6 49, 49.5 50.5, 51.5 45 C 53 40.5, 53 33, 52.5 26"
        stroke="#475569"
        strokeWidth="1"
        strokeLinecap="round"
        strokeDasharray="1.5 2.5"
        opacity="0.7"
        fill="none"
      />

      {/* Pegangan & pipa nozzle */}
      <g>
        <rect
          x="49.5"
          y="19"
          width="6"
          height="10"
          rx="2"
          fill={palette.bodyBottom}
          stroke="#0F172A"
          strokeWidth="1"
        />
        <rect x="51" y="21" width="3" height="6" rx="1" fill={palette.bodyTop} opacity="0.85" />
        <path
          d="M 52.5 19 L 48.2 12.2"
          stroke={`url(#metal-${uid})`}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle cx="47.8" cy="11.6" r="1.4" fill="#CBD5E1" />
        {active && (
          <circle cx="47.8" cy="13.5" r="1.7" fill={palette.bodyTop}>
            <animate attributeName="cy" values="13.5;21;21" dur="1.8s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0;1;0" dur="1.8s" repeatCount="indefinite" />
          </circle>
        )}
      </g>

      {/* Dudukan bawah pompa */}
      <rect x="8.5" y="52.5" width="35" height="5" rx="2" fill={`url(#base-${uid})`} />

      {/* Bodi utama dispenser */}
      <rect
        x="11.5"
        y="7.5"
        width="29"
        height="46"
        rx="5"
        fill={`url(#body-${uid})`}
        stroke="#0F172A"
        strokeWidth="1.2"
      />

      {/* Refleksi kaca */}
      <path
        d="M 12.5 12.5 A 4 4 0 0 1 16.5 8.5 H 35.5 A 4 4 0 0 1 39.5 12.5 V 27 C 31 24, 21 29, 12.5 23 Z"
        fill={`url(#gloss-${uid})`}
      />

      {/* Canopy strip atas */}
      <rect x="10.5" y="7" width="31" height="5.5" rx="2.5" fill="#0F172A" />
      <rect x="14" y="8.8" width="24" height="2" rx="1" fill="#F5C242" />

      {/* Layar indikator mini */}
      <rect
        x="15.5"
        y="15.5"
        width="21"
        height="12.5"
        rx="2.5"
        fill="#0B1117"
        stroke="#334155"
        strokeWidth="1"
      />
      <rect x="18" y="18.2" width="10" height="2.4" rx="1" fill="#F5C242" />
      <rect x="29.5" y="18.2" width="4.5" height="2.4" rx="1" fill={palette.bodyTop} />
      <rect x="18" y="22.4" width="16" height="2.8" rx="1" fill="#E2E8F0" opacity="0.85" />

      {/* Emblem tetes BBM */}
      <path
        d="M 26 32.5 C 26 32.5, 20.5 38.6, 20.5 42.2 A 5.5 5.5 0 0 0 31.5 42.2 C 31.5 38.6, 26 32.5, 26 32.5 Z"
        fill="#FFFFFF"
        fillOpacity="0.92"
      />
      <path
        d="M 24.3 41.2 C 24.3 39.8, 25.4 37.9, 25.9 37.1"
        stroke={palette.bodyBottom}
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.6"
      />

      <rect x="15.5" y="49.2" width="21" height="1.8" rx="0.9" fill="#FFFFFF" opacity="0.35" />

      {active && (
        <rect x="15.5" y="15.5" width="21" height="12.5" rx="2.5" fill="#FFFFFF" opacity="0.14">
          <animate
            attributeName="opacity"
            values="0.06;0.24;0.06"
            dur="2.2s"
            repeatCount="indefinite"
          />
        </rect>
      )}
    </svg>
  );
}

/**
 * Siluet mini untuk tab pemilihan kendaraan agar konsisten dengan aset kendaraan di peta.
 */
export function VehicleMiniIcon({
  id,
  className = 'size-5',
}: {
  id: VehicleId;
  className?: string;
}) {
  if (id === 'motor-matic') {
    return (
      <svg viewBox="0 0 36 22" fill="none" aria-hidden="true" className={className}>
        <circle cx="8" cy="16" r="3.6" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="28" cy="16" r="3.6" stroke="currentColor" strokeWidth="1.8" />
        <path
          d="M6 12 H17 L21 15 H26 L23.5 6 H20 M10 12 L12.5 9.5 H18.5"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (id === 'motor-sport') {
    return (
      <svg viewBox="0 0 36 22" fill="none" aria-hidden="true" className={className}>
        <circle cx="8" cy="16" r="3.8" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="28" cy="16" r="3.8" stroke="currentColor" strokeWidth="1.8" />
        <path
          d="M5 10.5 L12.5 11.5 L17 7.5 H23 L29 12 M13 15.5 H21 L24.5 9"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (id === 'mobil-lcgc') {
    return (
      <svg viewBox="0 0 40 22" fill="none" aria-hidden="true" className={className}>
        <path
          d="M4 15 H36 V11.5 L30.5 10 L25.5 5.5 H12.5 L6.5 10.5 L4 11.5 Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="11.5" cy="16" r="3" fill="currentColor" />
        <circle cx="28.5" cy="16" r="3" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 42 22" fill="none" aria-hidden="true" className={className}>
      <path
        d="M3 15.5 H39 V10.5 L33.5 9.5 L29.5 5 H7 L4 10 Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M15 5 V10 M24 5 V10" stroke="currentColor" strokeWidth="1.3" opacity="0.6" />
      <circle cx="11" cy="16.2" r="3" fill="currentColor" />
      <circle cx="31" cy="16.2" r="3" fill="currentColor" />
    </svg>
  );
}

function WheelSpokes({
  cx,
  cy,
  r,
  spinning,
}: {
  cx: number;
  cy: number;
  r: number;
  spinning: boolean;
}) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#0F172A" stroke="#334155" strokeWidth="1.2" />
      <circle cx={cx} cy={cy} r={r * 0.56} fill="#94A3B8" />
      <g>
        {spinning && (
          <animateTransform
            attributeName="transform"
            type="rotate"
            from={`0 ${cx} ${cy}`}
            to={`360 ${cx} ${cy}`}
            dur="0.42s"
            repeatCount="indefinite"
          />
        )}
        <line
          x1={cx - r * 0.52}
          y1={cy}
          x2={cx + r * 0.52}
          y2={cy}
          stroke="#0F172A"
          strokeWidth="1.1"
        />
        <line
          x1={cx}
          y1={cy - r * 0.52}
          x2={cx}
          y2={cy + r * 0.52}
          stroke="#0F172A"
          strokeWidth="1.1"
        />
      </g>
      <circle cx={cx} cy={cy} r={r * 0.22} fill="#1E293B" />
    </g>
  );
}

/**
 * Aset kendaraan inline SVG untuk peta jalur berkelok.
 * Titik asal (0, 0) berada tepat di garis kontak roda bawah agar menempel presisi di aspal.
 * Sorot lampu depan otomatis mati saat siang (light mode) dan menyala saat malam (dark mode).
 */
export function VehicleSvg({
  id,
  accentHex,
  isMoving,
}: {
  id: VehicleId;
  accentHex: string;
  isMoving: boolean;
}) {
  const uid = useId().replace(/:/g, '');

  return (
    <g>
      <defs>
        <linearGradient id={`beam-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Partikel angin / knalpot saat bergerak */}
      {isMoving && (
        <g>
          <circle cx="-26" cy="-6" r="2.2" fill="#E2E8F0" opacity="0.45">
            <animate attributeName="cx" values="-22;-42" dur="0.5s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.5;0" dur="0.5s" repeatCount="indefinite" />
            <animate attributeName="r" values="1.6;4.2" dur="0.5s" repeatCount="indefinite" />
          </circle>
          <line
            x1="-26"
            y1="-15"
            x2="-42"
            y2="-15"
            stroke="#F5C242"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.5"
          >
            <animate attributeName="x1" values="-22;-34" dur="0.38s" repeatCount="indefinite" />
            <animate attributeName="x2" values="-36;-52" dur="0.38s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.65;0" dur="0.38s" repeatCount="indefinite" />
          </line>
        </g>
      )}

      {/* Bayangan kontak di aspal (adaptif siang/malam) */}
      <ellipse
        cx="0"
        cy="1"
        rx={id === 'mobil-mpv' ? 28 : id === 'mobil-lcgc' ? 24 : 18}
        ry="3"
        className="fill-slate-950/25 dark:fill-black/55"
      />

      {id === 'motor-matic' && (
        <g transform="translate(0, -1)">
          {/* Sorot lampu hanya menyala saat malam (dark mode) */}
          <polygon
            points="15,-17 44,-23 44,-8"
            fill={`url(#beam-${uid})`}
            className="hidden dark:block"
          />
          <g>
            {isMoving && (
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 0;0 -1.2;0 0"
                dur="0.28s"
                repeatCount="indefinite"
              />
            )}
            <rect x="-18" y="-8.5" width="9" height="3" rx="1.4" fill="#64748B" />
            <path
              d="M -18 -13 C -15 -18, -7 -18, -2 -16 L 1 -10 H 10 L 11 -22 C 11 -24, 15 -23.5, 16 -18 L 15 -9 H -16 Z"
              fill="#F5C242"
              stroke="#0F172A"
              strokeWidth="1"
            />
            <path d="M -15 -16.8 C -10 -19, -3 -19, 1 -16.5 L 0 -14 H -14 Z" fill="#1E293B" />
            <line
              x1="11.5"
              y1="-23"
              x2="8.5"
              y2="-28"
              stroke="#E2E8F0"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <circle cx="8" cy="-28.8" r="1.4" fill="#CBD5E1" />
            <path
              d="M -7 -17 C -5 -26, 2 -27.5, 5 -25 L 10 -21"
              stroke="#334155"
              strokeWidth="4.2"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M -4 -18 L 3 -18 L 6 -10"
              stroke="#1E293B"
              strokeWidth="3.5"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="0" cy="-30.5" r="4.6" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1" />
            <path d="M 1.2 -31.8 H 4.5 A 3 3 0 0 1 4.2 -29 H 1.2 Z" fill={accentHex} />
            {/* Mika lampu depan: putih bening saat siang, kuning menyala saat malam */}
            <circle
              cx="15.2"
              cy="-17"
              r="2"
              className="fill-[#E2E8F0] dark:fill-[#FEF08A]"
            />
            <rect x="-18.8" y="-14.2" width="2.2" height="3.2" rx="1" fill="#EF4444" />
          </g>
          <WheelSpokes cx={-12} cy={-5.5} r={5.8} spinning={isMoving} />
          <WheelSpokes cx={12.5} cy={-5.5} r={5.8} spinning={isMoving} />
        </g>
      )}

      {id === 'motor-sport' && (
        <g transform="translate(0, -1)">
          {/* Sorot lampu hanya menyala saat malam (dark mode) */}
          <polygon
            points="18,-15 48,-22 48,-7"
            fill={`url(#beam-${uid})`}
            className="hidden dark:block"
          />
          <g>
            {isMoving && (
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 0;0 -1.3;0 0"
                dur="0.22s"
                repeatCount="indefinite"
              />
            )}
            <path d="M -18 -11.5 L -6 -7.5" stroke="#94A3B8" strokeWidth="3.2" strokeLinecap="round" />
            <path
              d="M -19 -17 L -10 -15 L -2 -18 L 7 -19 L 17 -16 L 19 -12 L 11 -9 H -5 L -10 -13 Z"
              fill={accentHex}
              stroke="#0F172A"
              strokeWidth="1"
            />
            <path d="M -10 -14.5 L 14 -14" stroke="#F5C242" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M 10 -19 L 14 -24 L 16 -17 Z" fill="#E2E8F0" opacity="0.7" />
            <path
              d="M -6 -17 C -1 -25, 6 -24.5, 11.5 -20"
              stroke="#1E293B"
              strokeWidth="4.4"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="5.2" cy="-27" r="4.5" fill="#0F172A" stroke="#F5C242" strokeWidth="1" />
            <path d="M 6.5 -28.2 H 9.5 A 2.5 2.5 0 0 1 9.2 -25.6 H 6.5 Z" fill="#38BDF8" />
            {/* Mika lampu depan: putih bening saat siang, kuning menyala saat malam */}
            <circle
              cx="18.2"
              cy="-14.5"
              r="1.9"
              className="fill-[#E2E8F0] dark:fill-[#FEF08A]"
            />
            <rect x="-19.5" y="-17.5" width="2.5" height="2.4" rx="0.8" fill="#EF4444" />
          </g>
          <WheelSpokes cx={-13.5} cy={-6} r={6.3} spinning={isMoving} />
          <WheelSpokes cx={14} cy={-6} r={6.3} spinning={isMoving} />
        </g>
      )}

      {id === 'mobil-lcgc' && (
        <g transform="translate(0, -1)">
          {/* Sorot lampu hanya menyala saat malam (dark mode) */}
          <polygon
            points="24,-10 56,-18 56,-1"
            fill={`url(#beam-${uid})`}
            className="hidden dark:block"
          />
          <g>
            {isMoving && (
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 0;0 -0.9;0 0"
                dur="0.28s"
                repeatCount="indefinite"
              />
            )}
            <path
              d="M -23 -6 V -13.5 L -18 -15.5 L -11.5 -24.5 H 7.5 L 15 -15.5 L 22.5 -14 Q 24.5 -13.5 24.5 -10.5 V -6 Z"
              fill="#F8FAFC"
              stroke="#0F172A"
              strokeWidth="1.1"
            />
            <rect x="-22.5" y="-9.8" width="46.5" height="2" rx="1" fill="#F5C242" />
            <path
              d="M -15 -15.8 L -10 -22.2 H -2.2 V -15.8 Z M 0 -22.2 H 6.6 L 12.2 -15.8 H 0 Z"
              fill="#1E293B"
            />
            <path d="M 1.5 -21.2 L 5.8 -21.2 L 8.5 -16.8 H 4 Z" fill="#FFFFFF" opacity="0.22" />
            {/* Mika lampu depan: putih bening saat siang, kuning menyala saat malam */}
            <rect
              x="21.5"
              y="-12.5"
              width="3.2"
              height="2.8"
              rx="1"
              className="fill-[#E2E8F0] dark:fill-[#FEF08A]"
            />
            <rect x="-23.5" y="-13" width="2.6" height="3.8" rx="0.8" fill="#EF4444" />
          </g>
          <WheelSpokes cx={-13.5} cy={-5.8} r={6} spinning={isMoving} />
          <WheelSpokes cx={14} cy={-5.8} r={6} spinning={isMoving} />
        </g>
      )}

      {id === 'mobil-mpv' && (
        <g transform="translate(0, -1)">
          {/* Sorot lampu hanya menyala saat malam (dark mode) */}
          <polygon
            points="29,-11 62,-19 62,-1"
            fill={`url(#beam-${uid})`}
            className="hidden dark:block"
          />
          <g>
            {isMoving && (
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 0;0 -0.9;0 0"
                dur="0.3s"
                repeatCount="indefinite"
              />
            )}
            <line
              x1="-22"
              y1="-27.2"
              x2="10"
              y2="-27.2"
              stroke="#94A3B8"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              d="M -28 -6 V -23.5 Q -28 -25.8 -25 -25.8 H 10.5 L 18 -16.2 L 26.8 -14.8 Q 29 -14.2 29 -11.5 V -6 Z"
              fill="#E2E8F0"
              stroke="#0F172A"
              strokeWidth="1.1"
            />
            <path d="M -27.5 -9.5 H 28.5 V -7.2 H -27.5 Z" fill={accentHex} opacity="0.85" />
            <path
              d="M -24.5 -16.5 V -23.2 H -13.5 V -16.5 Z M -11.2 -23.2 H 0.2 V -16.5 H -11.2 Z M 2.5 -23.2 H 9.5 L 15.2 -16.5 H 2.5 Z"
              fill="#0F172A"
            />
            <path d="M 4 -22.2 H 8.5 L 11.2 -17.5 H 6.5 Z" fill="#FFFFFF" opacity="0.22" />
            <rect x="-8" y="-13.6" width="3.2" height="1" rx="0.5" fill="#475569" />
            <rect x="3" y="-13.6" width="3.2" height="1" rx="0.5" fill="#475569" />
            {/* Mika lampu depan: putih bening saat siang, kuning menyala saat malam */}
            <rect
              x="25.5"
              y="-13.2"
              width="3.8"
              height="3.2"
              rx="1"
              className="fill-[#E2E8F0] dark:fill-[#FEF08A]"
            />
            <rect x="-28.5" y="-15.5" width="2.6" height="5" rx="0.8" fill="#EF4444" />
          </g>
          <WheelSpokes cx={-16.5} cy={-6} r={6.3} spinning={isMoving} />
          <WheelSpokes cx={17.5} cy={-6} r={6.3} spinning={isMoving} />
        </g>
      )}
    </g>
  );
}

/**
 * Angka rolling halus tanpa layout shift.
 */
export function AnimatedNumber({
  value,
  format,
  className,
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const motionVal = useMotionValue(value);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const formatter = format ?? ((n: number) => Math.round(n).toLocaleString('id-ID'));

    if (prefersReduced) {
      motionVal.jump(value);
      if (ref.current) ref.current.textContent = formatter(value);
      return;
    }

    const controls = animate(motionVal, value, {
      duration: 0.45,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        if (ref.current) {
          ref.current.textContent = formatter(latest);
        }
      },
    });

    return () => controls.stop();
  }, [value, format, motionVal]);

  const initialText = (format ?? ((n: number) => Math.round(n).toLocaleString('id-ID')))(value);

  return (
    <span ref={ref} className={className}>
      {initialText}
    </span>
  );
}