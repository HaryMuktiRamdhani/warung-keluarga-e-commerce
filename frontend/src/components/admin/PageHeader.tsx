'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { MotionConfig, motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  eyebrow?: string;
  badge?: ReactNode;
  backHref?: string;
  backLabel?: string;
  bordered?: boolean;
  showThemeToggle?: boolean;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  action,
  eyebrow,
  badge,
  backHref,
  backLabel = 'Kembali',
  bordered = true,
  showThemeToggle = true,
  className = '',
}: PageHeaderProps) {
  const showMetaRow = Boolean(backHref || eyebrow);
  const hasBadge = badge !== null && badge !== undefined && badge !== false && badge !== '';
  const hasAction = action !== null && action !== undefined && action !== false;

  return (
    <MotionConfig reducedMotion="user">
      <header className={`mb-6 ${className}`.trim()}>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-4 sm:flex sm:flex-row sm:items-end sm:justify-between sm:gap-4">
          <div
            className={`row-start-1 min-w-0 flex-1 ${
              showThemeToggle ? 'col-start-1' : 'col-span-2'
            }`}
          >
            {showMetaRow && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: EASE_OUT }}
                className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5"
              >
                {backHref && (
                  <Link
                    href={backHref}
                    className="group inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition-colors hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white"
                  >
                    <ArrowLeft
                      className="size-3.5 transition-transform duration-200 group-hover:-translate-x-0.5"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span>{backLabel}</span>
                  </Link>
                )}

                {backHref && eyebrow && (
                  <span
                    className="h-3 w-px bg-black/[0.1] dark:bg-white/[0.12]"
                    aria-hidden="true"
                  />
                )}

                {eyebrow && (
                  <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                    <span
                      className="size-1.5 shrink-0 rounded-full bg-[#F5C242]"
                      aria-hidden="true"
                    />
                    <span>{eyebrow}</span>
                  </p>
                )}
              </motion.div>
            )}

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.04, ease: EASE_OUT }}
              className="flex flex-wrap items-center gap-2.5"
            >
              <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-[#141A21] dark:text-white sm:text-[28px]">
                {title}
              </h1>
              {hasBadge && (
                <div className="inline-flex shrink-0 items-center">{badge}</div>
              )}
            </motion.div>

            {subtitle && (
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.26, delay: 0.08, ease: EASE_OUT }}
                className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500 dark:text-slate-400"
              >
                {subtitle}
              </motion.p>
            )}
          </div>

          {(hasAction || showThemeToggle) && (
            <div className="contents sm:flex sm:shrink-0 sm:items-center sm:justify-end sm:gap-2">
              {hasAction && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, delay: 0.1, ease: EASE_OUT }}
                  className="col-span-2 row-start-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:row-start-auto sm:shrink-0"
                >
                  {action}
                </motion.div>
              )}

              {showThemeToggle && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.26, delay: 0.08, ease: EASE_OUT }}
                  className="col-start-2 row-start-1 flex shrink-0 items-center gap-2 self-start pt-0.5 sm:self-auto sm:pt-0"
                >
                  {hasAction && (
                    <span
                      aria-hidden="true"
                      className="hidden h-5 w-px bg-black/[0.08] sm:block dark:bg-white/[0.08]"
                    />
                  )}
                  <ThemeToggle />
                </motion.div>
              )}
            </div>
          )}
        </div>

        {bordered && (
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.34, delay: 0.06, ease: EASE_OUT }}
            aria-hidden="true"
            className="mt-5 h-px w-full origin-left bg-black/[0.06] dark:bg-white/[0.08]"
          />
        )}
      </header>
    </MotionConfig>
  );
}