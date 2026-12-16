import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Database,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import KpiCard from './KpiCard';
import StatusBadge from './StatusBadge';

const DONUT_COLORS = ['#0B1933', '#0E84E3', '#38A3F5', '#7CC4FA', '#173566'];

export default function OverviewPage({
  dashboard,
  datasetSummary,
  onActAiRec,
  onSimulateSurge,
  onNavigate,
  busyActionId,
}) {
  if (!dashboard) return null;

  const {
    kpis,
    hourly_traffic,
    service_categories = [],
    branches,
    overloaded_branches,
    ai_recommendations,
    ml_metrics,
  } = dashboard;

  const branchComparisonData = branches.slice(0, 8).map((b) => ({
    code: b.code,
    wait: b.avg_wait_minutes,
    queue: b.current_queue,
  }));

  return (
    <div className="space-y-6">
      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Counters"
          value={kpis.total_branches}
          subtitle="Active regional network"
          icon={Building2}
          tone="navy"
          badge={
            <button
              type="button"
              onClick={() => onNavigate('branches')}
              className="text-xs font-semibold text-ice-500 hover:underline"
            >
              Manage &rarr;
            </button>
          }
        />
        <KpiCard
          title="Total Customers"
          value={kpis.total_customers.toLocaleString()}
          subtitle={`${kpis.current_queue_total} currently in live queues`}
          icon={Users}
          tone="blue"
        />
        <KpiCard
          title="Average Waiting Time"
          value={`${kpis.avg_wait_minutes} min`}
          subtitle="Target SLA: < 10.0 min"
          icon={Clock}
          tone={kpis.avg_wait_minutes >= 12 ? 'amber' : 'emerald'}
        />
        <KpiCard
          title="Active Staff"
          value={kpis.active_staff}
          subtitle={`${kpis.pending_staff_actions} staffing shifts recommended`}
          icon={UserCheck}
          tone="navy"
        />
        <KpiCard
          title="Predicted Customer Traffic"
          value={kpis.predicted_customer_traffic.toLocaleString()}
          subtitle={`ML R² ${ml_metrics?.traffic_r2 ?? 0.92} (today forecast)`}
          icon={TrendingUp}
          tone="blue"
        />
        <KpiCard
          title="Overloaded Counters"
          value={kpis.overloaded_branches_count}
          subtitle={
            kpis.overloaded_branches_count > 0
              ? 'Wait ≥ 14m or Utilization ≥ 88%'
              : 'All counters within SLA'
          }
          icon={AlertTriangle}
          tone={kpis.overloaded_branches_count > 0 ? 'rose' : 'emerald'}
        />
        <KpiCard
          title="AI Recommendations"
          value={kpis.ai_recommendations_count}
          subtitle={`${kpis.positive_sentiment_pct}% positive CSAT sentiment`}
          icon={Sparkles}
          tone="blue"
        />
        <div className="flex flex-col justify-between rounded-2xl border border-ice-200 bg-gradient-to-br from-navy-900 via-navy-800 to-navy-700 p-4 text-white shadow-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ice-300">
              Hackathon Control Center
            </p>
            <p className="mt-1.5 text-sm font-medium text-slate-100">
              Adjust counter staffing or inspect live counter queues in one click.
            </p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('staffing')}
              className="rounded-lg bg-ice-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-ice-400"
            >
              Staffing AI
            </button>
            <button
              type="button"
              onClick={() => onNavigate('branches')}
              className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
            >
              Branches
            </button>
          </div>
        </div>
      </div>

      {/* Overloaded Branch Alert Cards */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            <h2 className="text-base font-bold text-navy-900">Overloaded Counter Alerts</h2>
          </div>
          <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
            {overloaded_branches.length} Active Alert{overloaded_branches.length === 1 ? '' : 's'}
          </span>
        </div>

        {overloaded_branches.length === 0 ? (
          <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              <div>
                <p className="text-sm font-bold text-emerald-900">
                  Zero Overloaded Branches — Network Healthy
                </p>
                <p className="text-xs text-emerald-700">
                  All branches are currently below the 14-minute wait SLA. Simulate a walk-in surge in
                  Branch Management or Queue Monitoring to test alerts.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('branches')}
              className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
            >
              Open Branches
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {overloaded_branches.map((branch) => (
              <div
                key={branch.id}
                className="flex flex-col justify-between rounded-2xl border border-rose-200 border-l-4 border-l-rose-600 bg-rose-50/40 p-4 shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                      ALERT &bull; {branch.code}
                    </span>
                    <StatusBadge status={branch.status} />
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-navy-900">{branch.name}</h3>
                  <p className="mt-1 text-xs text-slate-600">
                    Avg Wait: <strong className="text-rose-700">{branch.avg_wait_minutes} min</strong>{' '}
                    &bull; Queue: <strong>{branch.current_queue}</strong> &bull; Util:{' '}
                    <strong>{branch.utilization_pct}%</strong>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Staff deficit: {branch.active_staff} active vs {branch.recommended_staff}{' '}
                    recommended
                  </p>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSimulateSurge(branch.id, { surge_customers: 8, staff_delta: 0 })}
                    disabled={busyActionId === `surge-${branch.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    +8 Surge
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('staffing')}
                    className="flex-1 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
                  >
                    Reallocate Staff
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Primary Charts Row: Line Chart (Traffic Prediction) + Donut Chart (Service Categories) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Line Chart for Traffic Prediction */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-navy-900">
                Traffic Prediction Line Chart (Hourly)
              </h2>
              <p className="text-xs text-slate-500">
                Scikit-learn predicted customer arrivals vs observed traffic and counter capacity
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('traffic')}
              className="rounded-lg border border-ice-200 bg-ice-50 px-3 py-1.5 text-xs font-semibold text-ice-500 transition hover:bg-ice-100"
            >
              Full Forecast &rarr;
            </button>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hourly_traffic} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #BAE0FD',
                    boxShadow: '0 4px 12px rgba(11,25,51,0.08)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="predicted_traffic"
                  name="ML Predicted Arrivals"
                  stroke="#0E84E3"
                  strokeWidth={3}
                  dot={{ r: 3.5 }}
                />
                <Line
                  type="monotone"
                  dataKey="actual_traffic"
                  name="Observed Arrivals"
                  stroke="#0B1933"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey="capacity_threshold"
                  name="Counter Capacity"
                  stroke="#F59E0B"
                  strokeDasharray="5 5"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Donut Chart for Service Categories */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-navy-900">Service Categories</h2>
              <p className="text-xs text-slate-500">Queue volume share by banking service</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('queues')}
              className="text-xs font-semibold text-ice-500 hover:underline"
            >
              Queues
            </button>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={service_categories}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={56}
                  outerRadius={86}
                  paddingAngle={3}
                >
                  {service_categories.map((entry, idx) => (
                    <Cell key={entry.name} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #BAE0FD' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Row: Branch Comparison Bar Chart & AI Recommendations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Bar Chart for Branch Comparisons */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-navy-900">
                Counter Comparison (Wait Time &amp; Queue)
              </h2>
              <p className="text-xs text-slate-500">
                Live wait duration (min) and active queue across top counters
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('comparison')}
              className="text-xs font-semibold text-ice-500 hover:underline"
            >
              Compare All &rarr;
            </button>
          </div>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={branchComparisonData}
                margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#0B1933', fontWeight: 600 }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #BAE0FD' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="wait" name="Avg Wait (min)" fill="#0B1933" radius={[6, 6, 0, 0]} />
                <Bar dataKey="queue" name="Current Queue" fill="#0E84E3" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* AI Operational Recommendations */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-navy-900">AI Operational Recommendations</h2>
              <p className="text-xs text-slate-500">
                Prioritized actions from ML wait-time &amp; load models
              </p>
            </div>
            <span className="rounded-full bg-ice-50 px-2.5 py-1 text-xs font-bold text-ice-500">
              {kpis.ai_recommendations_count} Pending
            </span>
          </div>

          <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
            {ai_recommendations.map((rec) => {
              const isDone = rec.status !== 'Pending';
              const isBusy = busyActionId === `ai-${rec.id}`;
              return (
                <div
                  key={rec.id}
                  className={`rounded-xl border p-3.5 transition ${
                    isDone
                      ? 'border-slate-200 bg-slate-50/70 opacity-75'
                      : 'border-ice-200 bg-ice-50/35'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={rec.urgency} />
                        <span className="text-xs font-semibold text-ice-500">{rec.category}</span>
                        <span className="text-xs text-slate-400">&bull;</span>
                        <span className="text-xs font-medium text-slate-600">
                          {rec.confidence}% confidence
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-navy-900">{rec.title}</h3>
                      <p className="text-xs text-slate-600">{rec.impact_summary}</p>
                    </div>

                    {isDone ? (
                      <StatusBadge status={rec.status} />
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onActAiRec(rec.id, 'apply')}
                          className="inline-flex items-center gap-1 rounded-lg bg-ice-500 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-ice-400 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Apply
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onActAiRec(rec.id, 'dismiss')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Imported Real CSV Datasets Analytics Strip */}
      {datasetSummary && (
        <div className="rounded-2xl border border-ice-200 bg-gradient-to-br from-white to-ice-50/40 p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-white">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-navy-900">
                  Imported Real CSV Datasets ({datasetSummary.total_imported_records.toLocaleString()} Records)
                </h2>
                <p className="text-xs text-slate-500">
                  Live metrics &amp; Scikit-learn evaluations computed from SQLite tables across {datasetSummary.datasets_count} uploaded CSV files
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('datasets')}
              className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-800"
            >
              Explore All 7 Datasets &rarr;
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Counter Directory</p>
              <p className="mt-1 text-lg font-bold text-navy-900">
                {datasetSummary.branch_analytics?.summary?.total_branches?.toLocaleString()} Branches
              </p>
              <p className="text-[11px] text-slate-600">
                {datasetSummary.branch_analytics?.summary?.states_covered} states &bull; +{datasetSummary.branch_analytics?.summary?.avg_yoy_growth_pct}% YoY deposits
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Real Queue Stats</p>
              <p className="mt-1 text-lg font-bold text-navy-900">
                {datasetSummary.queue_statistics?.summary?.avg_wait_min} min avg
              </p>
              <p className="text-[11px] text-slate-600">
                Avg len {datasetSummary.queue_statistics?.summary?.avg_queue_length} &bull; {datasetSummary.queue_statistics?.summary?.total_records} records
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Employee Analytics</p>
              <p className="mt-1 text-lg font-bold text-navy-900">
                {datasetSummary.employee_analytics?.attendance_summary?.avg_worked_hours} hrs/shift
              </p>
              <p className="text-[11px] text-slate-600">
                {datasetSummary.employee_analytics?.hr_summary?.total_employees} HR &bull; {datasetSummary.employee_analytics?.hr_summary?.attrition_rate_pct}% attrition
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Customer Sentiment</p>
              <p className="mt-1 text-lg font-bold text-emerald-700">
                {datasetSummary.customer_sentiment?.summary?.avg_rating} / 5.0
              </p>
              <p className="text-[11px] text-slate-600">
                {datasetSummary.customer_sentiment?.summary?.positive_count} positive / {datasetSummary.customer_sentiment?.summary?.total_reviews} reviews
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Real ML Predictions</p>
              <p className="mt-1 text-lg font-bold text-ice-500">
                R² {datasetSummary.ml_models?.traffic_demand?.r2 ?? '—'}
              </p>
              <p className="text-[11px] text-slate-600">
                Sentiment Acc {Math.round((datasetSummary.ml_models?.customer_sentiment?.accuracy || 0) * 100)}% &bull; HR {Math.round((datasetSummary.ml_models?.workforce_attrition?.accuracy || 0) * 100)}%
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500">Datasets:</span>
            {datasetSummary.datasets.map((d) => (
              <span
                key={d.dataset_name}
                className="rounded-md border border-ice-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-navy-900"
              >
                {d.dataset_name} ({d.imported_records.toLocaleString()})
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
