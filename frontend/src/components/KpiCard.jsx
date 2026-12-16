export default function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'blue',
  badge = null,
}) {
  const toneStyles = {
    blue: {
      iconBg: 'bg-ice-50 text-ice-500 border-ice-200',
      accent: 'border-l-ice-500',
    },
    navy: {
      iconBg: 'bg-navy-900/10 text-navy-800 border-navy-900/15',
      accent: 'border-l-navy-800',
    },
    amber: {
      iconBg: 'bg-amber-50 text-amber-600 border-amber-200',
      accent: 'border-l-amber-500',
    },
    rose: {
      iconBg: 'bg-rose-50 text-rose-600 border-rose-200',
      accent: 'border-l-rose-500',
    },
    emerald: {
      iconBg: 'bg-emerald-50 text-emerald-600 border-emerald-200',
      accent: 'border-l-emerald-500',
    },
  }[tone];

  return (
    <div
      className={`rounded-2xl border border-slate-200/80 border-l-4 ${toneStyles.accent} bg-white p-4 shadow-sm transition hover:shadow-md`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {title}
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-navy-900">{value}</p>
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${toneStyles.iconBg}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">{subtitle}</p>
        {badge}
      </div>
    </div>
  );
}
