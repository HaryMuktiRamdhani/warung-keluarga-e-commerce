export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-warung-ink">{title}</h1>
        {subtitle && <p className="text-sm text-warung-gray">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
