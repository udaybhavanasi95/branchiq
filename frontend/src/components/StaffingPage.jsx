import { useEffect, useState } from 'react';
import { CheckCircle2, UserPlus, Users, XCircle } from 'lucide-react';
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

export default function StaffingPage({ onDataMutated, onToast, onError }) {
  const [data, setData] = useState({ recommendations: [], branches: [] });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [filterStatus, setFilterStatus] = useState('All');

  const loadStaffing = async () => {
    setLoading(true);
    try {
      const res = await api.getStaffingRecommendations();
      setData(res);
    } catch (err) {
      onError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStaffing();
  }, []);

  const handleApply = async (recId) => {
    setBusyId(recId);
    try {
      const res = await api.applyStaffingRecommendation(recId);
      onToast(res.message);
      await loadStaffing();
      await onDataMutated();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDismiss = async (recId) => {
    setBusyId(recId);
    try {
      await api.dismissStaffingRecommendation(recId);
      onToast('Staffing recommendation dismissed');
      await loadStaffing();
      await onDataMutated();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const chartData = data.branches.map((b) => ({
    code: b.code,
    name: b.name,
    active: b.active_staff,
    recommended: b.recommended_staff,
  }));

  const visibleRecs = data.recommendations.filter((r) =>
    filterStatus === 'All' ? true : r.status === filterStatus
  );

  return (
    <div className="space-y-6">
      {/* Staff Capacity Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-white">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-navy-900">
                Active vs ML-Recommended Staff Allocation
              </h2>
              <p className="text-xs text-slate-500">
                Target utilization &lt;80% and average wait time &lt;10 minutes across branches
              </p>
            </div>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#0B1933', fontWeight: 600 }} />
              <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #BAE0FD' }} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar
                dataKey="active"
                name="Active Staff"
                fill="#173566"
                radius={[6, 6, 0, 0]}
              />
              <Bar
                dataKey="recommended"
                name="Recommended Staff"
                fill="#38A3F5"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recommendations List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-navy-900">
              Shift &amp; Counter Reallocation Recommendations
            </h2>
            <p className="text-xs text-slate-500">
              Applying an allocation immediately deploys simulated staff and recalculates branch wait times
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1">
            {['All', 'Pending', 'Applied', 'Dismissed'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterStatus(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  filterStatus === tab
                    ? 'bg-navy-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {loading && data.recommendations.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Loading staffing recommendations...
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {visibleRecs.map((rec) => {
              const isPending = rec.status === 'Pending';
              const isBusy = busyId === rec.id;
              return (
                <div
                  key={rec.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    isPending
                      ? 'border-ice-200 bg-ice-50/35'
                      : 'border-slate-200 bg-slate-50/60 opacity-80'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-navy-900 px-2 py-0.5 text-[11px] font-bold text-white">
                          {rec.branch_code}
                        </span>
                        <span className="text-sm font-bold text-navy-900">{rec.branch_name}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={rec.priority} />
                        <StatusBadge status={rec.status} />
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-4 rounded-xl bg-white p-3 text-xs border border-slate-100">
                      <div>
                        <span className="text-slate-400">Role</span>
                        <p className="font-bold text-navy-900">{rec.role}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Allocation</span>
                        <p className="font-bold text-ice-500">
                          {rec.current_count} &rarr; {rec.recommended_count}{' '}
                          {rec.delta > 0 ? `(+${rec.delta})` : '(Balanced)'}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400">Wait Reduction</span>
                        <p className="font-bold text-emerald-600">
                          -{rec.projected_wait_reduction_pct}%
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400">Counter Wait</span>
                        <p className="font-bold text-navy-900">{rec.avg_wait_minutes} min</p>
                      </div>
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{rec.reason}</p>
                  </div>

                  {isPending && (
                    <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-200/60 pt-3">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDismiss(rec.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Dismiss
                      </button>
                      {rec.delta > 0 ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApply(rec.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-ice-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-ice-400 disabled:opacity-50"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          {isBusy ? 'Deploying...' : `Deploy +${rec.delta} Staff`}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApply(rec.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Confirm Optimal
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
