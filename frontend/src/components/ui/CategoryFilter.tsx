export function CategoryFilter({
  categories,
  active,
  onChange,
}: {
  categories: { value: string; label: string }[];
  active: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Filter kategori">
      {categories.map((cat) => (
        <button
          key={cat.value}
          type="button"
          role="tab"
          aria-selected={active === cat.value}
          onClick={() => onChange(cat.value)}
          className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
            active === cat.value
              ? 'border-warung-green bg-warung-green text-warung-paper'
              : 'border-warung-green/20 bg-surface text-warung-ink/70 hover:border-warung-green/50'
          }`}
        >
          {cat.label}
        </button>
      ))}
    </div>
  );
}
