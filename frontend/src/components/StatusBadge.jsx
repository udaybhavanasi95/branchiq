export default function StatusBadge({ status }) {
  const styles = {
    Optimal: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Busy: 'bg-amber-50 text-amber-700 border-amber-200',
    Overloaded: 'bg-rose-50 text-rose-700 border-rose-200',
    Serving: 'bg-ice-50 text-ice-700 border-ice-200',
    Waiting: 'bg-amber-50 text-amber-700 border-amber-200',
    Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Pending: 'bg-ice-50 text-ice-700 border-ice-200',
    Applied: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Dismissed: 'bg-slate-100 text-slate-600 border-slate-200',
    Positive: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Neutral: 'bg-slate-100 text-slate-700 border-slate-200',
    Negative: 'bg-rose-50 text-rose-700 border-rose-200',
    Critical: 'bg-rose-100 text-rose-800 border-rose-300',
    High: 'bg-amber-100 text-amber-800 border-amber-300',
    Medium: 'bg-ice-100 text-ice-800 border-ice-300',
    Low: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        styles[status] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {status}
    </span>
  );
}
