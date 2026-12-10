import type { Product } from './types';
import { LOW_STOCK_THRESHOLD } from './constants';

export function stockInfo(stock: number) {
  if (stock <= 0) return { label: 'Habis', className: 'bg-gray-200 dark:bg-white/15 text-gray-600 dark:text-gray-300' };
  if (stock < LOW_STOCK_THRESHOLD)
    return { label: 'Hampir Habis', className: 'bg-warung-yellow/20 text-amber-700 dark:text-amber-300' };
  return { label: 'Tersedia', className: 'bg-warung-green/10 text-brand' };
}

export const BADGES = {
  'best-seller': { label: 'Terlaris', className: 'bg-warung-green text-white' },
  baru: { label: 'Baru', className: 'bg-warung-yellow text-warung-ink' },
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
