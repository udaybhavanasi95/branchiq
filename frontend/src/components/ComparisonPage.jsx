import { useEffect, useState } from 'react';
import { GitCompare } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import StatusBadge from './StatusBadge';

export default function ComparisonPage({ branches, onError }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [regionFilter, setRegionFilter] = useState('All');
  const [comparison, setComparison] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadComparison = async (ids = selectedIds) => {
    setLoading(true);
    try {
      const res = await api.compareBranches(ids);
      setComparison(res.branches);
    } catch (err) {
      onError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadComparison(selectedIds);
  }, [selectedIds]);

  const toggleBranch = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const visibleComparison = comparison.filter((b) =>
    regionFilter === 'All' ? true : b.region === regionFilter
  );

  const regions = ['All', ...Array.from(new Set(branches.map((b) => b.region)))];

  return (
    <div className="space-y-6">
      {/* Selector Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ice-50 text-ice-500">
              <GitCompare className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-navy-900">
                Multi-Counter Performance Benchmarking
              </h2>
              <p className="text-xs text-slate-500">
                Select specific counters to isolate or compare all {branches.length} counters side by side
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-navy-900"
            >
              {regions.map((r) => (
                <option key={r} value={r}>
                  Region: {r}
                </option>
              ))}
            </select>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="rounded-xl border border-ice-200 bg-ice-50 px-3 py-1.5 text-xs font-semibold text-ice-500 hover:bg-ice-100"
              >
                Show All ({branches.length})
              </button>
            )}
          </div>
        </div>

        {/* Toggle Chips */}
        <div className="mt-4 flex flex-wrap gap-2">
          {branches.map((b) => {
            const active = selectedIds.includes(b.id);
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => toggleBranch(b.id)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? 'border-navy-900 bg-navy-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-ice-300 hover:bg-ice-50'
                }`}
              >
                {b.code} &middot; {b.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Comparison Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-1 text-base font-bold text-navy-900">
            Efficiency Score vs Utilization (%)
          </h3>
          <p className="mb-4 text-xs text-slate-500">
            Composite efficiency balances CSAT, low wait times, and sustainable counter utilization
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={visibleComparison}
                margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#0B1933', fontWeight: 600 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #BAE0FD' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="efficiency_score"
                  name="Efficiency Score"
                  fill="#0E84E3"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="utilization_pct"
                  name="Utilization %"
                  fill="#173566"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-1 text-base font-bold text-navy-900">
            Wait Time vs Customers per Staff
          </h3>
          <p className="mb-4 text-xs text-slate-500">
            Identifies under-resourced counters carrying high customer-to-staff ratios
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={visibleComparison}
                margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#0B1933', fontWeight: 600 }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #BAE0FD' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="avg_wait_minutes"
                  name="Avg Wait (min)"
                  fill="#F59E0B"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="customers_per_staff"
                  name="Customers / Staff"
                  fill="#38A3F5"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Benchmark Matrix Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-base font-bold text-navy-900">Counter Scorecard Matrix</h3>
        {loading && visibleComparison.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">Loading comparison...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="px-3 py-3 font-semibold">Counter</th>
                  <th className="px-3 py-3 font-semibold">Region / Tier</th>
                  <th className="px-3 py-3 font-semibold">Today Traffic</th>
                  <th className="px-3 py-3 font-semibold">Live Queue</th>
                  <th className="px-3 py-3 font-semibold">Avg Wait</th>
                  <th className="px-3 py-3 font-semibold">Staff (Act/Rec)</th>
                  <th className="px-3 py-3 font-semibold">CSAT</th>
                  <th className="px-3 py-3 font-semibold">Efficiency</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleComparison.map((b) => (
                  <tr key={b.id} className="hover:bg-ice-50/40">
                    <td className="px-3 py-3">
                      <span className="font-bold text-ice-500">{b.code}</span>{' '}
                      <span className="font-semibold text-navy-900">{b.name}</span>
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {b.region} &bull; {b.tier}
                    </td>
                    <td className="px-3 py-3 font-semibold text-navy-900">{b.today_customers}</td>
                    <td className="px-3 py-3 font-medium text-slate-700">{b.current_queue}</td>
                    <td className="px-3 py-3 font-semibold text-navy-900">
                      {b.avg_wait_minutes} min
                    </td>
                    <td className="px-3 py-3 text-slate-700">
                      {b.active_staff} / {b.recommended_staff}
                    </td>
                    <td className="px-3 py-3 font-semibold text-amber-600">
                      {b.satisfaction_score} / 5
                    </td>
                    <td className="px-3 py-3 font-bold text-ice-500">{b.efficiency_score}%</td>
                    <td className="px-3 py-3">
                      <StatusBadge status={b.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
