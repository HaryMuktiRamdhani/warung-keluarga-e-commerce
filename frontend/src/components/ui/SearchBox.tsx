import { Search, X } from 'lucide-react';

export function SearchBox({ value, onChange, placeholder = 'Cari produk...' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative w-full">
      <Search className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-warung-gray" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label="Cari produk"
        className="w-full rounded-xl border border-warung-green/15 bg-surface py-3 pl-11 pr-10 text-sm text-warung-ink shadow-soft outline-none placeholder:text-warung-gray focus:border-warung-green"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Hapus pencarian" className="absolute right-3 top-1/2 -translate-y-1/2 text-warung-gray hover:text-warung-ink">
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
