import type { Product } from './types';
import { LOW_STOCK_THRESHOLD } from './constants';

export function stockInfo(stock: number) {
  if (stock <= 0) {
    return {
      label: 'Habis',
      className: 'bg-slate-200/80 text-slate-600 dark:bg-white/10 dark:text-slate-300',
      dotClass: 'bg-slate-400',
    };
  }
  if (stock < LOW_STOCK_THRESHOLD) {
    return {
      label: 'Hampir Habis',
      className: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
      dotClass: 'bg-amber-500',
    };
  }
  return {
    label: 'Tersedia',
    className: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    dotClass: 'bg-emerald-500',
  };
}

export const BADGES = {
  'best-seller': { label: 'Terlaris', className: 'bg-[#F5C242] text-[#141A21] shadow-xs' },
  baru: { label: 'Baru', className: 'bg-[#141A21] text-white dark:bg-white dark:text-[#141A21]' },
  promo: { label: 'Promo', className: 'bg-rose-500 text-white' },
} as const;

export type SortKey = 'terlaris' | 'baru' | 'harga-asc' | 'harga-desc';

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'terlaris', label: 'Terlaris' },
  { value: 'baru', label: 'Produk Baru' },
  { value: 'harga-asc', label: 'Harga Terendah' },
  { value: 'harga-desc', label: 'Harga Tertinggi' },
];

export function sortProducts(list: Product[], sort: SortKey): Product[] {
  const out = [...list];
  switch (sort) {
    case 'harga-asc':
      return out.sort((a, b) => a.price - b.price);
    case 'harga-desc':
      return out.sort((a, b) => b.price - a.price);
    case 'baru':
      return out.sort((a, b) => Number(b.is_new) - Number(a.is_new));
    default:
      return out.sort((a, b) => Number(b.badge === 'best-seller') - Number(a.badge === 'best-seller'));
  }
}
