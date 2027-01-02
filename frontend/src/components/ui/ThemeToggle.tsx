'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/components/providers/ThemeProvider';

export interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className = '' }: ThemeToggleProps) {
  const { isDark, mounted, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={(e) => toggleTheme(e)}
      aria-label={
        mounted
          ? isDark
            ? 'Aktifkan mode terang'
            : 'Aktifkan mode gelap'
          : 'Ganti tema tampilan'
      }
      aria-pressed={mounted ? isDark : undefined}
      title={
        mounted
          ? isDark
            ? 'Ganti ke mode terang'
            : 'Ganti ke mode gelap'
          : 'Ganti tema'
      }
      className={`group relative inline-flex h-9 w-16 shrink-0 cursor-pointer items-center rounded-full bg-[#F7F8FA] p-1 ring-1 ring-inset ring-black/[0.08] transition-[background-color,box-shadow,transform] duration-200 hover:ring-black/[0.16] active:scale-[0.96] dark:bg-[#171F28] dark:ring-white/[0.08] dark:hover:ring-white/[0.18] ${className}`.trim()}
    >
      {/* Ikon panduan latar sejajar presisi dengan posisi knob */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-between px-[11px] text-slate-400 dark:text-slate-500"
      >
        <Sun className="size-3.5" strokeWidth={2} />
        <Moon className="size-3.5" strokeWidth={2} />
      </span>

      {/* Knob aktif dikontrol class dark: agar posisi & ikon akurat sejak frame pertama */}
      <span
        aria-hidden="true"
        className={`relative z-10 flex size-7 translate-x-0 items-center justify-center rounded-full bg-[#F5C242] text-[#141A21] shadow-[0_1px_4px_rgba(20,26,33,0.18)] dark:translate-x-7 dark:shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${
          mounted ? 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]' : ''
        }`}
      >
        <Sun
          className="block size-3.5 transition-transform duration-200 group-hover:rotate-12 dark:hidden"
          strokeWidth={2.2}
        />
        <Moon
          className="hidden size-3.5 transition-transform duration-200 group-hover:-rotate-12 dark:block"
          strokeWidth={2.2}
        />
      </span>
    </button>
  );
}