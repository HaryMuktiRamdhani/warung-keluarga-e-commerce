'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { BRAND_LOGO, BRAND_NAME, site } from '@/lib/site';

interface SparkSpec {
  id: string;
  wheel: 'rear' | 'front';
  length: number;
  thickness: number;
  dxMid: number;
  dxEnd: number;
  dyPeak: number;
  dyEnd: number;
  rotStart: number;
  rotMid: number;
  rotEnd: number;
  duration: number;
  delay: number;
}

interface EmberSpec {
  id: string;
  wheel: 'rear' | 'front';
  size: number;
  dx: number;
  dyPeak: number;
  dyEnd: number;
  duration: number;
  delay: number;
}

interface WindStreakSpec {
  id: string;
  top: string;
  right: string;
  width: number;
  height: number;
  travel: number;
  duration: number;
  delay: number;
}

/**
 * Geometri tepat dari /reefite-icon.png (512x512 transparan):
 * - Saat diputar +10.12 deg searah jarum jam, kedua roda sejajar di y = 88.48%
 * - Geser turun 11.52% agar tapak kedua roda tepat menempel di garis lintasan (bottom: 0)
 */
const LEVEL_ROTATION_DEG = 10.12;
const WHEEL_BASELINE_SHIFT_PCT = 11.52;
const REAR_WHEEL_X = '38.95%';
const FRONT_WHEEL_X = '71.31%';

const DASH_DURATION_SEC = 1.65;
const SPLASH_DURATION_MS = 1720;

const SPARKS: readonly SparkSpec[] = [
  // Roda belakang (semburan utama lebih panjang & padat)
  { id: 'r1', wheel: 'rear', length: 22, thickness: 2.5, dxMid: -28, dxEnd: -58, dyPeak: -15, dyEnd: -4, rotStart: 28, rotMid: 14, rotEnd: -10, duration: 0.38, delay: 0.0 },
  { id: 'r2', wheel: 'rear', length: 16, thickness: 2, dxMid: -20, dxEnd: -44, dyPeak: -24, dyEnd: -11, rotStart: 40, rotMid: 22, rotEnd: -4, duration: 0.34, delay: 0.07 },
  { id: 'r3', wheel: 'rear', length: 26, thickness: 2.5, dxMid: -34, dxEnd: -72, dyPeak: -9, dyEnd: 1, rotStart: 16, rotMid: 6, rotEnd: -8, duration: 0.42, delay: 0.13 },
  { id: 'r4', wheel: 'rear', length: 14, thickness: 1.8, dxMid: -18, dxEnd: -38, dyPeak: -30, dyEnd: -14, rotStart: 48, rotMid: 26, rotEnd: 2, duration: 0.36, delay: 0.19 },
  { id: 'r5', wheel: 'rear', length: 20, thickness: 2.2, dxMid: -26, dxEnd: -54, dyPeak: -19, dyEnd: -6, rotStart: 32, rotMid: 16, rotEnd: -6, duration: 0.33, delay: 0.24 },
  { id: 'r6', wheel: 'rear', length: 18, thickness: 2, dxMid: -24, dxEnd: -50, dyPeak: -12, dyEnd: 0, rotStart: 20, rotMid: 8, rotEnd: -12, duration: 0.31, delay: 0.3 },
  { id: 'r7', wheel: 'rear', length: 12, thickness: 1.6, dxMid: -16, dxEnd: -34, dyPeak: -22, dyEnd: -8, rotStart: 36, rotMid: 18, rotEnd: -5, duration: 0.29, delay: 0.04 },
  { id: 'r8', wheel: 'rear', length: 24, thickness: 2.2, dxMid: -32, dxEnd: -66, dyPeak: -13, dyEnd: -2, rotStart: 22, rotMid: 9, rotEnd: -9, duration: 0.4, delay: 0.16 },
  { id: 'r9', wheel: 'rear', length: 15, thickness: 1.8, dxMid: -22, dxEnd: -46, dyPeak: -27, dyEnd: -10, rotStart: 44, rotMid: 20, rotEnd: -6, duration: 0.35, delay: 0.28 },
  { id: 'r10', wheel: 'rear', length: 19, thickness: 2, dxMid: -25, dxEnd: -52, dyPeak: -7, dyEnd: 2, rotStart: 12, rotMid: 3, rotEnd: -8, duration: 0.28, delay: 0.11 },
  { id: 'r11', wheel: 'rear', length: 14, thickness: 1.6, dxMid: -19, dxEnd: -42, dyPeak: -18, dyEnd: -5, rotStart: 34, rotMid: 14, rotEnd: -10, duration: 0.32, delay: 0.22 },
  { id: 'r12', wheel: 'rear', length: 21, thickness: 2.2, dxMid: -30, dxEnd: -60, dyPeak: -21, dyEnd: -9, rotStart: 30, rotMid: 12, rotEnd: -7, duration: 0.37, delay: 0.33 },

  // Roda depan (percikan sekunder rapat & cepat)
  { id: 'f1', wheel: 'front', length: 18, thickness: 2.2, dxMid: -22, dxEnd: -46, dyPeak: -12, dyEnd: -3, rotStart: 26, rotMid: 12, rotEnd: -8, duration: 0.34, delay: 0.02 },
  { id: 'f2', wheel: 'front', length: 13, thickness: 1.8, dxMid: -16, dxEnd: -34, dyPeak: -21, dyEnd: -9, rotStart: 40, rotMid: 20, rotEnd: -4, duration: 0.31, delay: 0.09 },
  { id: 'f3', wheel: 'front', length: 21, thickness: 2, dxMid: -28, dxEnd: -56, dyPeak: -8, dyEnd: 1, rotStart: 15, rotMid: 6, rotEnd: -7, duration: 0.36, delay: 0.15 },
  { id: 'f4', wheel: 'front', length: 14, thickness: 1.6, dxMid: -18, dxEnd: -38, dyPeak: -17, dyEnd: -6, rotStart: 32, rotMid: 15, rotEnd: -6, duration: 0.3, delay: 0.21 },
  { id: 'f5', wheel: 'front', length: 16, thickness: 2, dxMid: -20, dxEnd: -42, dyPeak: -10, dyEnd: 0, rotStart: 20, rotMid: 9, rotEnd: -10, duration: 0.29, delay: 0.26 },
  { id: 'f6', wheel: 'front', length: 12, thickness: 1.6, dxMid: -15, dxEnd: -32, dyPeak: -24, dyEnd: -12, rotStart: 44, rotMid: 24, rotEnd: 0, duration: 0.33, delay: 0.31 },
  { id: 'f7', wheel: 'front', length: 19, thickness: 2, dxMid: -25, dxEnd: -50, dyPeak: -15, dyEnd: -4, rotStart: 28, rotMid: 13, rotEnd: -8, duration: 0.35, delay: 0.18 },
];

const EMBERS: readonly EmberSpec[] = [
  { id: 'e1', wheel: 'rear', size: 4, dx: -36, dyPeak: -26, dyEnd: -6, duration: 0.44, delay: 0.05 },
  { id: 'e2', wheel: 'rear', size: 3, dx: -52, dyPeak: -18, dyEnd: -2, duration: 0.48, delay: 0.16 },
  { id: 'e3', wheel: 'rear', size: 3.5, dx: -28, dyPeak: -32, dyEnd: -10, duration: 0.41, delay: 0.24 },
  { id: 'e4', wheel: 'front', size: 3.5, dx: -30, dyPeak: -22, dyEnd: -4, duration: 0.42, delay: 0.1 },
  { id: 'e5', wheel: 'front', size: 3, dx: -40, dyPeak: -14, dyEnd: -1, duration: 0.38, delay: 0.22 },
];

// Garis angin menyambung tepat di ujung 4 bilah belakang logo Reefite
const WIND_STREAKS: readonly WindStreakSpec[] = [
  { id: 'w1', top: '34.7%', right: '92.2%', width: 30, height: 2.5, travel: 26, duration: 0.34, delay: 0.0 },
  { id: 'w2', top: '51.9%', right: '85%', width: 40, height: 2.5, travel: 34, duration: 0.3, delay: 0.09 },
  { id: 'w3', top: '67.6%', right: '98.6%', width: 48, height: 3, travel: 38, duration: 0.28, delay: 0.04 },
  { id: 'w4', top: '83.2%', right: '79.9%', width: 26, height: 2, travel: 22, duration: 0.32, delay: 0.14 },
];

const ROAD_DASHES = [0, 1, 2, 3, 4, 5, 6, 7];

/** Splash screen Reefite: logo keranjang melaju cepat kiri -> kanan dengan percikan api roda. */
export function LoadingScreen() {
  const [show, setShow] = useState(true);
  const prefersReducedMotion = useReducedMotion();
  const reduced = Boolean(prefersReducedMotion);

  useEffect(() => {
    const durationMs = reduced ? 700 : SPLASH_DURATION_MS;
    const timer = window.setTimeout(() => setShow(false), durationMs);
    return () => window.clearTimeout(timer);
  }, [reduced]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          role="status"
          aria-live="polite"
          aria-label={`Memuat ${BRAND_NAME}`}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-white px-6 dark:bg-[#0F1419]"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0.15 : 0.32, ease: 'easeOut' }}
        >
          {/* Pendaran ambient amber halus */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 size-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F5C242]/12 blur-3xl dark:bg-[#F5C242]/16 sm:size-80"
          />

          <div className="relative z-10 flex w-full max-w-md flex-col items-center text-center">
            {/* Panggung lintasan balap keranjang */}
            <div className="relative h-28 w-72 overflow-visible sm:h-32 sm:w-96">
              {reduced ? (
                /* Fallback statis ramah prefers-reduced-motion */
                <div className="absolute inset-x-0 bottom-5 flex flex-col items-center">
                  <div className="relative size-20 sm:size-24">
                    <div
                      className="size-full"
                      style={{ transform: `translateY(${WHEEL_BASELINE_SHIFT_PCT}%)` }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={BRAND_LOGO}
                        alt={`Logo ${BRAND_NAME}`}
                        loading="eager"
                        decoding="async"
                        draggable={false}
                        className="size-full select-none object-contain drop-shadow-[0_6px_14px_rgba(217,119,6,0.22)] dark:drop-shadow-[0_6px_18px_rgba(245,194,66,0.28)]"
                        style={{ transform: `rotate(${LEVEL_ROTATION_DEG}deg)` }}
                      />
                    </div>
                  </div>
                  <div className="h-[3px] w-full rounded-full bg-[#F5C242]" />
                </div>
              ) : (
                <>
                  {/* Area lintasan & jejak api yang terkunci presisi di belakang keranjang */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-5">
                    <div className="relative h-[3px] w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-white/10">
                      <motion.div
                        className="absolute inset-0"
                        initial={{ x: '-14%' }}
                        animate={{ x: ['-14%', '30%', '62%', '116%'] }}
                        transition={{
                          duration: DASH_DURATION_SEC,
                          times: [0, 0.28, 0.72, 1],
                          ease: ['easeOut', 'linear', 'easeIn'],
                        }}
                      >
                        <div className="absolute inset-y-0 -left-[130%] w-[130%] rounded-full bg-linear-to-r from-[#EA580C]/20 via-[#F59E0B] to-[#FFF7AE] shadow-[0_0_12px_rgba(245,158,11,0.8)]" />
                      </motion.div>
                    </div>

                    {/* Marka jalan bergerak cepat ke kiri (menambah sensasi ngebut) */}
                    <div className="relative mt-2 h-[2px] w-full overflow-hidden">
                      <motion.div
                        className="flex w-[200%] items-center gap-6 sm:gap-8"
                        animate={{ x: ['0%', '-50%'] }}
                        transition={{ repeat: Infinity, duration: 0.42, ease: 'linear' }}
                      >
                        {[...ROAD_DASHES, ...ROAD_DASHES].map((dashIdx, i) => (
                          <span
                            key={`${dashIdx}-${i}`}
                            className="h-[2px] w-5 shrink-0 rounded-full bg-[#D97706]/35 dark:bg-[#F5C242]/35 sm:w-7"
                          />
                        ))}
                      </motion.div>
                    </div>
                  </div>

                  {/* Keranjang Reefite bergerak cepat kiri -> kanan */}
                  <motion.div
                    className="pointer-events-none absolute inset-x-0 bottom-5"
                    initial={{ x: '-14%', opacity: 0 }}
                    animate={{
                      x: ['-14%', '30%', '62%', '116%'],
                      opacity: [0, 1, 1, 0],
                    }}
                    transition={{
                      x: {
                        duration: DASH_DURATION_SEC,
                        times: [0, 0.28, 0.72, 1],
                        ease: ['easeOut', 'linear', 'easeIn'],
                      },
                      opacity: {
                        duration: DASH_DURATION_SEC,
                        times: [0, 0.1, 0.88, 1],
                        ease: 'linear',
                      },
                    }}
                  >
                    {/* Anchor tepat di tengah sumbu x wrapper */}
                    <div className="relative left-0 size-20 -translate-x-1/2 sm:size-24">
                      {/* Garis angin (wind streaks) menyambung di bilah belakang logo */}
                      {WIND_STREAKS.map((w) => (
                        <motion.span
                          key={w.id}
                          aria-hidden="true"
                          className="absolute rounded-full bg-linear-to-l from-[#F59E0B] via-[#EA580C]/70 to-transparent dark:from-[#FDE047] dark:via-[#F59E0B]/70 dark:to-transparent"
                          style={{
                            top: w.top,
                            right: w.right,
                            width: w.width,
                            height: w.height,
                          }}
                          animate={{
                            x: [4, -w.travel],
                            scaleX: [0.35, 1.25, 0.3],
                            opacity: [0, 0.9, 0],
                          }}
                          transition={{
                            repeat: Infinity,
                            duration: w.duration,
                            delay: w.delay,
                            ease: 'easeOut',
                          }}
                        />
                      ))}

                      {/* Body & suspensi logo Reefite */}
                      <motion.div
                        className="relative size-full"
                        animate={{ y: [0, -1.5, 0.5, -1, 0] }}
                        transition={{ repeat: Infinity, duration: 0.24, ease: 'easeInOut' }}
                      >
                        <div
                          className="size-full"
                          style={{ transform: `translateY(${WHEEL_BASELINE_SHIFT_PCT}%)` }}
                        >
                          {/* Afterimage blur tipis di belakang bagian atas keranjang */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={BRAND_LOGO}
                            alt=""
                            aria-hidden="true"
                            draggable={false}
                            className="absolute inset-0 size-full -translate-x-2.5 select-none object-contain opacity-30 blur-[2px] dark:opacity-25"
                            style={{
                              transform: `rotate(${LEVEL_ROTATION_DEG}deg)`,
                              maskImage: 'linear-gradient(to bottom, black 55%, transparent 80%)',
                              WebkitMaskImage:
                                'linear-gradient(to bottom, black 55%, transparent 80%)',
                            }}
                          />

                          {/* Logo Reefite asli dengan efek wheelie bertumpu di roda belakang */}
                          <motion.div
                            className="relative size-full"
                            style={{ transformOrigin: `${REAR_WHEEL_X} 88.48%` }}
                            animate={{
                              rotate: [
                                LEVEL_ROTATION_DEG - 3.2,
                                LEVEL_ROTATION_DEG - 0.8,
                                LEVEL_ROTATION_DEG - 2.0,
                                LEVEL_ROTATION_DEG,
                                LEVEL_ROTATION_DEG - 3.8,
                                LEVEL_ROTATION_DEG - 1.5,
                              ],
                            }}
                            transition={{
                              duration: DASH_DURATION_SEC,
                              times: [0, 0.22, 0.48, 0.68, 0.84, 1],
                              ease: 'easeInOut',
                            }}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={BRAND_LOGO}
                              alt={`Logo ${BRAND_NAME}`}
                              loading="eager"
                              decoding="async"
                              draggable={false}
                              className="size-full select-none object-contain drop-shadow-[0_6px_14px_rgba(217,119,6,0.28)] dark:drop-shadow-[0_8px_20px_rgba(245,194,66,0.34)]"
                            />
                          </motion.div>
                        </div>
                      </motion.div>

                      {/* Titik kilatan gesekan panas tepat di bawah kedua roda */}
                      {[
                        { key: 'rear-glow', left: REAR_WHEEL_X, size: 'h-2 w-6' },
                        { key: 'front-glow', left: FRONT_WHEEL_X, size: 'h-1.5 w-5' },
                      ].map((g) => (
                        <motion.span
                          key={g.key}
                          aria-hidden="true"
                          className={`absolute -bottom-[2px] -translate-x-1/2 rounded-full bg-[#EA580C] blur-[2px] dark:bg-[#FEF08A] ${g.size}`}
                          style={{ left: g.left }}
                          animate={{
                            scale: [0.8, 1.35, 0.9, 1.25],
                            opacity: [0.65, 1, 0.55, 0.95],
                          }}
                          transition={{ repeat: Infinity, duration: 0.16, ease: 'linear' }}
                        />
                      ))}

                      {/* Percikan api (sparks) menyembur ke belakang dari roda belakang & depan */}
                      {SPARKS.map((s) => (
                        <span
                          key={s.id}
                          aria-hidden="true"
                          className="absolute bottom-0 size-0"
                          style={{ left: s.wheel === 'rear' ? REAR_WHEEL_X : FRONT_WHEEL_X }}
                        >
                          <motion.span
                            className="absolute bottom-0 right-0 rounded-full bg-linear-to-r from-[#C2410C] via-[#F59E0B] to-transparent shadow-[0_0_5px_rgba(234,88,12,0.55)] dark:from-[#FFFBEB] dark:via-[#FDE047] dark:to-transparent dark:shadow-[0_0_7px_rgba(251,191,36,0.9)]"
                            style={{
                              width: s.length,
                              height: s.thickness,
                              transformOrigin: 'right center',
                            }}
                            animate={{
                              x: [0, s.dxMid, s.dxEnd],
                              y: [0, s.dyPeak, s.dyEnd],
                              rotate: [s.rotStart, s.rotMid, s.rotEnd],
                              scaleX: [0.35, 1.25, 0.4],
                              opacity: [0, 1, 0],
                            }}
                            transition={{
                              repeat: Infinity,
                              duration: s.duration,
                              delay: s.delay,
                              times: [0, 0.35, 1],
                              ease: 'easeOut',
                            }}
                          />
                        </span>
                      ))}

                      {/* Serpihan bara (embers) kecil terpental di belakang roda */}
                      {EMBERS.map((e) => (
                        <span
                          key={e.id}
                          aria-hidden="true"
                          className="absolute bottom-0 size-0"
                          style={{ left: e.wheel === 'rear' ? REAR_WHEEL_X : FRONT_WHEEL_X }}
                        >
                          <motion.span
                            className="absolute bottom-0 right-0 rounded-full bg-[#EA580C] shadow-[0_0_6px_rgba(234,88,12,0.75)] dark:bg-[#FDE047] dark:shadow-[0_0_8px_rgba(253,224,71,0.95)]"
                            style={{ width: e.size, height: e.size }}
                            animate={{
                              x: [0, e.dx * 0.55, e.dx],
                              y: [0, e.dyPeak, e.dyEnd],
                              scale: [0.5, 1.15, 0],
                              opacity: [0, 1, 0],
                            }}
                            transition={{
                              repeat: Infinity,
                              duration: e.duration,
                              delay: e.delay,
                              times: [0, 0.4, 1],
                              ease: 'easeOut',
                            }}
                          />
                        </span>
                      ))}
                    </div>
                  </motion.div>
                </>
              )}
            </div>

            {/* Nama brand & slogan */}
            <motion.p
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduced ? 0 : 0.35, delay: reduced ? 0 : 0.12 }}
              className="mt-1 font-display text-lg font-bold tracking-tight text-[#141A21] dark:text-white sm:text-xl"
            >
              {BRAND_NAME}
            </motion.p>

            <motion.p
              initial={reduced ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduced ? 0 : 0.35, delay: reduced ? 0 : 0.22 }}
              className="mt-1 text-xs text-slate-500 dark:text-slate-400 sm:text-sm"
            >
              {site.slogan}
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}