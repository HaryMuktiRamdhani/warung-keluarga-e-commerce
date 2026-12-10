'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/components/providers/ThemeProvider';

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
      aria-pressed={isDark}
      className={`relative inline-flex h-9 w-16 shrink-0 items-center rounded-full border border-warung-green/20 bg-warung-paper-dim px-1 transition-colors dark:border-white/10 ${className}`}
    >
      <span
        className={`flex size-7 items-center justify-center rounded-full bg-warung-green text-warung-paper shadow-soft transition-transform duration-300 ${
          isDark ? 'translate-x-7' : 'translate-x-0'
        }`}
      >
        {isDark ? <Moon size={14} /> : <Sun size={14} />}
      </span>
    </button>
  );
}
