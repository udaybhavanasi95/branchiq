import { useEffect, useState } from 'react';
import { BrainCircuit, Calendar, RefreshCw } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';

export default function TrafficPage({ branches, onError }) {
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadPredictions = async (branchIdVal = selectedBranchId) => {
    setLoading(true);
    try {
      const res = await api.getTrafficPredictions(branchIdVal ? Number(branchIdVal) : null);
      setData(res);
    } catch (err) {
      onError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPredictions(selectedBranchId);
  }, [selectedBranchId]);

  return (
    <div className="space-y-6">
      {/* Filter & ML Telemetry Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-ice-50 text-ice-500">
            <BrainCircuit className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-navy-900">
              Scikit-learn Traffic &amp; Wait-Time Forecasting Engine
            </h2>
            {data?.ml_metrics && (
              <p className="text-xs text-slate-500">
                Model: <strong>{data.ml_metrics.model_name}</strong> &bull; Traffic R²:{' '}
                <strong className="text-emerald-600">{data.ml_metrics.traffic_r2}</strong> &bull; MAE:{' '}
                <strong>{data.ml_metrics.traffic_mae}</strong> customers &bull; Trained on{' '}
                <strong>{data.ml_metrics.samples_trained.toLocaleString()}</strong> simulated hourly records
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-navy-900 focus:border-ice-400 focus:outline-none"
          >
            <option value="">All Branches (Network Total)</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => loadPredictions(selectedBranchId)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
          Running ML forecast across historical traffic windows...
        </div>
      ) : (
        data && (
          <>
            {/* Intraday Hourly Line Chart */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4">
                <h3 className="text-base font-bold text-navy-900">
                  Intraday Hourly Arrivals &amp; Predicted Wait Time (Line Chart)
                </h3>
                <p className="text-xs text-slate-500">
                  Tracks predicted customer arrival curves against counter service capacity
                </p>
              </div>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={data.today_hourly}
                    margin={{ top: 10, right: 20, left: -10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11, fill: '#0E84E3' }}
                      unit="m"
                    />
                    <Tooltip
                      contentStyle={{ borderRadius: '12px', border: '1px solid #BAE0FD' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="predicted_traffic"
                      name="Predicted Arrivals"
                      stroke="#173566"
                      strokeWidth={3}
                      dot={{ r: 3.5 }}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="actual_traffic"
                      name="Observed Arrivals"
                      stroke="#38A3F5"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      connectNulls={false}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="capacity_threshold"
                      name="Service Capacity"
                      stroke="#F59E0B"
                      strokeWidth={2}
                      strokeDasharray="5 5"
                      dot={false}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="predicted_wait_minutes"
                      name="Predicted Wait (min)"
                      stroke="#0E84E3"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 7-Day Forecast Line Chart + Peak Breakdown Table */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-3">
                <div className="mb-4 flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-ice-500" />
                  <h3 className="text-base font-bold text-navy-900">
                    7-Day Customer Traffic Forecast (Line Chart)
                  </h3>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={data.next_7_days}
                      margin={{ top: 10, right: 20, left: -8, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="day_label" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        tick={{ fontSize: 11, fill: '#0B1933' }}
                        unit="m"
                      />
                      <Tooltip
                        contentStyle={{ borderRadius: '12px', border: '1px solid #BAE0FD' }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Line
                        yAxisId="left"
                        type="monotone"
                        dataKey="predicted_traffic"
                        name="Predicted Daily Customers"
                        stroke="#0E84E3"
                        strokeWidth={3}
                        dot={{ r: 4 }}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="avg_predicted_wait"
                        name="Avg Predicted Wait (min)"
                        stroke="#0B1933"
                        strokeWidth={2.5}
                        dot={{ r: 3.5 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
                <h3 className="mb-3 text-base font-bold text-navy-900">7-Day Peak Breakdown</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 font-semibold">Day</th>
                        <th className="py-2 font-semibold">Customers</th>
                        <th className="py-2 font-semibold">Peak Hour</th>
                        <th className="py-2 font-semibold">Est Wait</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.next_7_days.map((d) => (
                        <tr key={d.date} className="hover:bg-ice-50/50">
                          <td className="py-2.5 font-semibold text-navy-900">
                            {d.day_label}
                            {d.is_payday && (
                              <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                Payday
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 font-medium text-slate-700">
                            {d.predicted_traffic.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-slate-600">{d.peak_hour}</td>
                          <td className="py-2.5 font-semibold text-ice-500">
                            {d.avg_predicted_wait}m
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
