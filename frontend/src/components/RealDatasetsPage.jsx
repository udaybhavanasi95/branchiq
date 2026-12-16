import { useState } from 'react';
import {
  BrainCircuit,
  Building2,
  Clock,
  Database,
  FileSpreadsheet,
  Layers,
  MessageSquareHeart,
  ShieldCheck,
  TrendingUp,
  Users,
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

const SENTIMENT_COLORS = {
  Positive: '#10B981',
  Neutral: '#64748B',
  Negative: '#F43F5E',
};

export default function RealDatasetsPage({ datasetSummary, modelEvaluation }) {
  const [selectedRegIdx, setSelectedRegIdx] = useState(0);

  if (!datasetSummary) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Loading imported CSV dataset metrics...
      </div>
    );
  }

  const regModels = modelEvaluation?.regression_models || [];
  const activeReg = regModels[selectedRegIdx] || regModels[0] || null;
  const clsModels = modelEvaluation?.classification_models || [];
  const clusterModel = modelEvaluation?.clustering_model || null;

  const {
    datasets_count,
    total_raw_records,
    total_imported_records,
    datasets,
    branch_analytics,
    transaction_analytics,
    queue_statistics,
    employee_analytics,
    customer_sentiment,
    marketing_insights,
    ml_models,
  } = datasetSummary;

  const qSum = queue_statistics?.summary || {};
  const hrSum = employee_analytics?.hr_summary || {};
  const attSum = employee_analytics?.attendance_summary || {};
  const revSum = customer_sentiment?.summary || {};
  const brSum = branch_analytics?.summary || {};
  const txSum = transaction_analytics?.summary || {};

  return (
    <div className="space-y-6">
      {/* Top KPI Summary from Real Imported CSVs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Records Imported"
          value={total_imported_records.toLocaleString()}
          subtitle={`From ${datasets_count} CSV datasets (${total_raw_records.toLocaleString()} raw)`}
          icon={Database}
          tone="navy"
        />
        <KpiCard
          title="Real Transactions Analyzed"
          value={(txSum.total_transactions || 0).toLocaleString()}
          subtitle={`Avg ticket INR ${(txSum.avg_ticket_inr || 0).toLocaleString()} | ML R² ${ml_models?.traffic_demand?.r2 ?? '—'}`}
          icon={TrendingUp}
          tone="blue"
        />
        <KpiCard
          title="Queue Avg Wait & Length"
          value={`${qSum.avg_wait_min ?? 0} min`}
          subtitle={`Avg queue ${qSum.avg_queue_length ?? 0} | Service ${qSum.avg_service_min ?? 0} min`}
          icon={Clock}
          tone="amber"
        />
        <KpiCard
          title="Customer Sentiment (Reviews)"
          value={`${revSum.avg_rating ?? 0} / 5.0`}
          subtitle={`${revSum.total_reviews ?? 0} reviews | ML Acc ${Math.round((ml_models?.customer_sentiment?.accuracy || 0) * 100)}%`}
          icon={MessageSquareHeart}
          tone="emerald"
        />
      </div>

      {/* Dataset Registry Table (All 7 Datasets) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-white">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-navy-900">
                Imported CSV Dataset Registry &amp; Preprocessing Audit
              </h2>
              <p className="text-xs text-slate-500">
                Cleaned with Pandas, deduplicated, PII-anonymized, and stored idempotently in SQLite
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            {datasets_count} / 7 Datasets Verified
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-3 py-3 font-semibold">Dataset Name</th>
                <th className="px-3 py-3 font-semibold">Mapped Module</th>
                <th className="px-3 py-3 font-semibold">Raw Rows</th>
                <th className="px-3 py-3 font-semibold">Imported</th>
                <th className="px-3 py-3 font-semibold">Duplicates</th>
                <th className="px-3 py-3 font-semibold">Invalid</th>
                <th className="px-3 py-3 font-semibold">Preprocessing Applied</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {datasets.map((d) => (
                <tr key={d.dataset_name} className="hover:bg-ice-50/40">
                  <td className="px-3 py-3 font-bold text-navy-900">{d.dataset_name}</td>
                  <td className="px-3 py-3 font-medium text-ice-500">{d.mapped_module}</td>
                  <td className="px-3 py-3 text-slate-600">{d.raw_records.toLocaleString()}</td>
                  <td className="px-3 py-3 font-bold text-emerald-700">
                    {d.imported_records.toLocaleString()}
                  </td>
                  <td className="px-3 py-3 text-slate-600">{d.duplicates_removed}</td>
                  <td className="px-3 py-3 text-slate-600">{d.invalid_removed}</td>
                  <td className="px-3 py-3 text-slate-600">{d.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ML Models Evaluation Strip */}
      <div className="rounded-2xl border border-ice-200 bg-ice-50/35 p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <BrainCircuit className="h-5 w-5 text-ice-500" />
          <h2 className="text-base font-bold text-navy-900">
            Scikit-learn Models Trained on Real Imported Datasets
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {ml_models?.traffic_demand && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-bold uppercase text-ice-500">
                1. Customer Traffic Prediction
              </p>
              <p className="mt-1 text-sm font-bold text-navy-900">
                {ml_models.traffic_demand.model}
              </p>
              <p className="mt-2 text-xs text-slate-600">
                Dataset: <strong>{ml_models.traffic_demand.dataset}</strong>
              </p>
              <p className="mt-1 text-xs font-semibold text-emerald-700">
                R² = {ml_models.traffic_demand.r2} &bull; MAE = {ml_models.traffic_demand.mae} tx/hr (
                {ml_models.traffic_demand.samples} hourly buckets)
              </p>
            </div>
          )}

          {ml_models?.queue_wait_estimation && (
            <div className="rounded-xl border border-amber-200 bg-white p-4">
              <p className="text-[11px] font-bold uppercase text-amber-600">
                2. Queue Wait-Time Estimation
              </p>
              <p className="mt-1 text-sm font-bold text-navy-900">
                {ml_models.queue_wait_estimation.model}
              </p>
              <p className="mt-2 text-xs text-slate-600">
                Dataset: <strong>{ml_models.queue_wait_estimation.dataset}</strong> ({qSum.total_records} valid)
              </p>
              <p className="mt-1 text-[11px] text-amber-700">
                Pre-arrival R² = {ml_models.queue_wait_estimation.r2} &bull; Uses empirical p50 ({qSum.median_wait_min}m) / p90 ({qSum.p90_wait_min}m) honestly without finish-time leakage.
              </p>
            </div>
          )}

          {ml_models?.customer_sentiment && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-bold uppercase text-ice-500">
                3. Customer Sentiment Analysis
              </p>
              <p className="mt-1 text-sm font-bold text-navy-900">
                {ml_models.customer_sentiment.model}
              </p>
              <p className="mt-2 text-xs text-slate-600">
                Dataset: <strong>{ml_models.customer_sentiment.dataset}</strong>
              </p>
              <p className="mt-1 text-xs font-semibold text-emerald-700">
                Holdout Accuracy = {Math.round(ml_models.customer_sentiment.accuracy * 100)}% (
                {ml_models.customer_sentiment.samples} reviews)
              </p>
            </div>
          )}

          {ml_models?.workforce_attrition && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-bold uppercase text-ice-500">
                4. Workforce Attrition Risk
              </p>
              <p className="mt-1 text-sm font-bold text-navy-900">
                {ml_models.workforce_attrition.model}
              </p>
              <p className="mt-2 text-xs text-slate-600">
                Dataset: <strong>{ml_models.workforce_attrition.dataset}</strong>
              </p>
              <p className="mt-1 text-xs font-semibold text-emerald-700">
                Holdout Accuracy = {Math.round(ml_models.workforce_attrition.accuracy * 100)}% (
                {ml_models.workforce_attrition.samples} staff records)
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Transaction Traffic Prediction (Line Chart) & Queue Hourly Stats (Line Chart) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-navy-900">
            Hourly Transaction Demand &amp; ML Forecast (bank_transactions.csv)
          </h3>
          <p className="mb-4 text-xs text-slate-500">
            Observed average hourly volume across 1,047,732 valid transactions vs RandomForestRegressor
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={transaction_analytics?.hourly_demand_forecast || []}
                margin={{ top: 8, right: 16, left: -8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #BAE0FD' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="avg_observed_tx"
                  name="Avg Observed Tx/Hr"
                  stroke="#0B1933"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="predicted_tx"
                  name="ML Predicted Tx/Hr"
                  stroke="#0E84E3"
                  strokeWidth={2.5}
                  dot={{ r: 2.5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-navy-900">
            Queue Wait Time &amp; Length by Hour (queue_data.csv)
          </h3>
          <p className="mb-4 text-xs text-slate-500">
            546 cleaned queue observations &bull; SLA breaches (&gt;14m): {qSum.sla_breach_count} (
            {qSum.sla_breach_pct}%)
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={queue_statistics?.hourly || []}
                margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="hour"
                  tickFormatter={(h) => `${h}:00`}
                  tick={{ fontSize: 11, fill: '#475569' }}
                />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #BAE0FD' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="avg_wait_min"
                  name="Avg Wait (min)"
                  stroke="#F59E0B"
                  strokeWidth={2.5}
                />
                <Line
                  type="monotone"
                  dataKey="avg_queue_length"
                  name="Avg Queue Length"
                  stroke="#0E84E3"
                  strokeWidth={2.5}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Branch Directory Analytics (database.csv) & Customer Sentiment (bank_reviews3.csv) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-ice-500" />
              <h3 className="text-base font-bold text-navy-900">
                Branch Directory by State (database.csv — {brSum.total_branches?.toLocaleString()} Branches)
              </h3>
            </div>
            <span className="text-xs font-semibold text-emerald-700">
              Avg YoY Deposit Growth: {brSum.avg_yoy_growth_pct}%
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={branch_analytics?.top_states || []}
                margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="state" tick={{ fontSize: 11, fill: '#0B1933', fontWeight: 600 }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #BAE0FD' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="branch_count"
                  name="Branch Count"
                  fill="#173566"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-navy-900">
            Customer Sentiment (bank_reviews3.csv)
          </h3>
          <p className="mb-2 text-xs text-slate-500">
            {revSum.total_reviews} anonymized reviews &bull; Avg {revSum.avg_rating}/5
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={customer_sentiment?.distribution || []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={50}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {(customer_sentiment?.distribution || []).map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={SENTIMENT_COLORS[entry.name] || '#0E84E3'}
                    />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #BAE0FD' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Employee & Attendance Analytics + Product Profile (mydata.csv) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-ice-500" />
              <h3 className="text-base font-bold text-navy-900">
                Employee Workforce &amp; Overtime Risk (HR_Analytics.csv)
              </h3>
            </div>
            <span className="text-xs text-slate-500">
              {hrSum.total_employees} staff &bull; Attrition {hrSum.attrition_rate_pct}% &bull; Overtime {hrSum.overtime_rate_pct}%
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={employee_analytics?.departments || []}
                margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="department" tick={{ fontSize: 11, fill: '#0B1933' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #BAE0FD' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="overtime_pct"
                  name="Overtime %"
                  fill="#0E84E3"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="attrition_pct"
                  name="Attrition %"
                  fill="#F43F5E"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <h3 className="text-base font-bold text-navy-900">
              Shift Attendance &amp; Product Insights
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Employee_Login_Logout_TimeSeries.csv &amp; mydata.csv
            </p>
            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="font-semibold text-slate-500">Attendance Working Days</p>
                <p className="mt-1 text-base font-bold text-navy-900">
                  {attSum.working_days} working / {attSum.holiday_weekend_days} holiday-weekend
                </p>
                <p className="text-slate-600">
                  Avg Shift: <strong>{attSum.avg_worked_hours} hrs</strong> &bull; Overtime (&gt;9h):{' '}
                  <strong>{attSum.overtime_days} days</strong>
                </p>
              </div>

              <div className="rounded-xl bg-ice-50/50 p-3">
                <p className="font-semibold text-ice-500">
                  Deposit &amp; Loan Campaign Profile (mydata.csv)
                </p>
                <p className="mt-1 text-base font-bold text-navy-900">
                  {marketing_insights?.total_records?.toLocaleString()} Customer Profiles
                </p>
                <p className="text-slate-600">
                  Term Deposit Conversion: <strong>{marketing_insights?.deposit_rate_pct}%</strong> &bull;
                  Housing Loans: <strong>{marketing_insights?.housing_loan_count?.toLocaleString()}</strong>
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {datasets.map((d) => (
              <StatusBadge key={d.dataset_name} status={d.dataset_name} />
            ))}
          </div>
        </div>
      </div>

      {/* Unseen-Test Model Evaluation Comparison Table & Detailed Diagnostics */}
      {modelEvaluation && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-white">
                  <BrainCircuit className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-navy-900">
                    Unseen-Test ML Model Evaluation Comparison
                  </h2>
                  <p className="text-xs text-slate-500">
                    80/20 splits (chronological for time-series traffic &amp; queue data, stratified for classification) &bull; Exported to{' '}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-navy-900">
                      {modelEvaluation.report_csv_path}
                    </code>
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="px-3 py-3 font-semibold">Model</th>
                    <th className="px-3 py-3 font-semibold">Type</th>
                    <th className="px-3 py-3 font-semibold">Split Strategy</th>
                    <th className="px-3 py-3 font-semibold">Train / Test</th>
                    <th className="px-3 py-3 font-semibold">MAE / RMSE / R²</th>
                    <th className="px-3 py-3 font-semibold">Acc / Prec / Rec / F1</th>
                    <th className="px-3 py-3 font-semibold">Silhouette</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {modelEvaluation.comparison_table.map((row) => (
                    <tr key={row.model_name} className="hover:bg-ice-50/40">
                      <td className="px-3 py-3">
                        <p className="font-bold text-navy-900">{row.model_name}</p>
                        <p className="text-[11px] text-slate-500">{row.algorithm} &bull; {row.dataset}</p>
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={row.task_type} />
                      </td>
                      <td className="px-3 py-3 font-medium text-slate-700">{row.split_strategy}</td>
                      <td className="px-3 py-3 text-slate-700">
                        {row.train_samples} / {row.test_samples}
                      </td>
                      <td className="px-3 py-3 font-semibold text-navy-900">
                        {row.r2 !== null ? (
                          <span>
                            {row.mae} / {row.rmse} /{' '}
                            <span className={row.r2 >= 0.5 ? 'text-emerald-700' : 'text-amber-700'}>
                              {row.r2}
                            </span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-3 font-semibold text-navy-900">
                        {row.accuracy !== null ? (
                          <span className="text-emerald-700">
                            {(row.accuracy * 100).toFixed(1)}% / {(row.precision * 100).toFixed(1)}% /{' '}
                            {(row.recall * 100).toFixed(1)}% / {(row.f1_score * 100).toFixed(1)}%
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-3 font-bold text-ice-500">
                        {row.silhouette_score !== null ? row.silhouette_score : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Regression Actual vs Predicted & Prediction Errors */}
          {activeReg && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-navy-900">
                    Regression Actual vs Predicted &amp; Prediction Errors (Unseen 20% Test Set)
                  </h3>
                  <p className="text-xs text-slate-500">
                    MAE: <strong>{activeReg.mae}</strong> &bull; RMSE:{' '}
                    <strong>{activeReg.rmse}</strong> &bull; R²: <strong>{activeReg.r2}</strong> &bull;
                    Mean Error: <strong>{activeReg.mean_error}</strong> &bull; Max Abs Error:{' '}
                    <strong>{activeReg.max_abs_error}</strong> ({activeReg.unit})
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {regModels.map((rm, idx) => (
                    <button
                      key={rm.model_name}
                      type="button"
                      onClick={() => setSelectedRegIdx(idx)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        idx === selectedRegIdx
                          ? 'bg-navy-900 text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-ice-50'
                      }`}
                    >
                      {rm.model_name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                      <th className="px-3 py-2.5 font-semibold">Test Window / Sample</th>
                      <th className="px-3 py-2.5 font-semibold">Actual ({activeReg.unit})</th>
                      <th className="px-3 py-2.5 font-semibold">Predicted ({activeReg.unit})</th>
                      <th className="px-3 py-2.5 font-semibold">Error (Actual − Pred)</th>
                      <th className="px-3 py-2.5 font-semibold">Absolute Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeReg.samples.map((s) => (
                      <tr key={s.sample_id} className="hover:bg-ice-50/40">
                        <td className="px-3 py-2.5 font-semibold text-navy-900">{s.sample_id}</td>
                        <td className="px-3 py-2.5 font-bold text-navy-900">{s.actual}</td>
                        <td className="px-3 py-2.5 font-semibold text-ice-500">{s.predicted}</td>
                        <td
                          className={`px-3 py-2.5 font-semibold ${
                            s.error >= 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {s.error >= 0 ? `+${s.error}` : s.error}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">{s.abs_error}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Classification Confusion Matrices & K-Means Workload Clusters */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {clsModels.map((cm) => (
              <div
                key={cm.model_name}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <h3 className="text-sm font-bold text-navy-900">{cm.model_name}</h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {cm.dataset} &bull; Acc {(cm.accuracy * 100).toFixed(1)}% &bull; F1{' '}
                  {(cm.f1_score * 100).toFixed(1)}%
                </p>
                <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-[11px]">
                  <div className="rounded bg-slate-50 p-1.5">
                    <span className="text-slate-400">Acc</span>
                    <p className="font-bold text-navy-900">{(cm.accuracy * 100).toFixed(1)}%</p>
                  </div>
                  <div className="rounded bg-slate-50 p-1.5">
                    <span className="text-slate-400">Prec</span>
                    <p className="font-bold text-navy-900">{(cm.precision * 100).toFixed(1)}%</p>
                  </div>
                  <div className="rounded bg-slate-50 p-1.5">
                    <span className="text-slate-400">Rec</span>
                    <p className="font-bold text-navy-900">{(cm.recall * 100).toFixed(1)}%</p>
                  </div>
                  <div className="rounded bg-slate-50 p-1.5">
                    <span className="text-slate-400">F1</span>
                    <p className="font-bold text-emerald-700">{(cm.f1_score * 100).toFixed(1)}%</p>
                  </div>
                </div>

                <p className="mt-3 text-[11px] font-semibold uppercase text-slate-500">
                  Confusion Matrix (Rows: Actual, Cols: Predicted)
                </p>
                <div className="mt-1.5 overflow-x-auto">
                  <table className="w-full border-collapse text-center text-[11px]">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500">
                        <th className="border border-slate-200 px-2 py-1">Actual \ Pred</th>
                        {cm.labels.map((lbl) => (
                          <th key={lbl} className="border border-slate-200 px-2 py-1 font-semibold">
                            {lbl}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {cm.confusion_matrix.map((rowVals, rIdx) => (
                        <tr key={cm.labels[rIdx]}>
                          <td className="border border-slate-200 bg-slate-50 px-2 py-1 font-semibold text-navy-900">
                            {cm.labels[rIdx]}
                          </td>
                          {rowVals.map((val, cIdx) => (
                            <td
                              key={cIdx}
                              className={`border border-slate-200 px-2 py-1 font-bold ${
                                rIdx === cIdx
                                  ? 'bg-emerald-50 text-emerald-800'
                                  : 'bg-white text-slate-600'
                              }`}
                            >
                              {val}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}

            {clusterModel && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-navy-900">{clusterModel.model_name}</h3>
                    <p className="text-[11px] text-slate-500">{clusterModel.dataset}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-ice-50 px-2.5 py-1 text-xs font-bold text-ice-500">
                    <Layers className="h-3.5 w-3.5" />
                    Sil: {clusterModel.silhouette_score}
                  </span>
                </div>

                <div className="mt-3 space-y-2">
                  {clusterModel.clusters.map((c) => (
                    <div
                      key={c.cluster_id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-navy-900">{c.cluster_name}</p>
                        <p className="text-[11px] text-slate-500">
                          Avg Hour: {c.avg_hour}:00 &bull; Weekend: {c.weekend_pct}%
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-ice-500">{c.avg_tx_count} tx/hr</p>
                        <p className="text-[11px] text-slate-500">{c.test_buckets} test hrs</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
