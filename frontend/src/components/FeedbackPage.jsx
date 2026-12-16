import { useEffect, useState } from 'react';
import { MessageSquarePlus, Star } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import StatusBadge from './StatusBadge';

const SENTIMENT_COLORS = {
  Positive: '#10B981',
  Neutral: '#64748B',
  Negative: '#F43F5E',
};

const TOPICS = [
  'Wait Time',
  'Staff Courtesy',
  'Counter Speed',
  'Digital Kiosk',
  'Loan Processing',
];

const SERVICE_TYPES = [
  'Cash Deposit & Withdrawal',
  'Account & KYC Services',
  'Loan & Mortgage Advisory',
  'Wealth & Investment Desk',
  'Card & Digital Support',
];

export default function FeedbackPage({ branches, onDataMutated, onToast, onError }) {
  const [branchFilter, setBranchFilter] = useState('');
  const [sentimentFilter, setSentimentFilter] = useState('All');
  const [feedbackData, setFeedbackData] = useState({
    items: [],
    summary: { total: 0, avg_rating: 0, sentiment_distribution: [], topics: [] },
  });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    branch_id: branches[0]?.id || 1,
    customer_name: '',
    service_type: SERVICE_TYPES[0],
    rating: 5,
    topic: TOPICS[0],
    comment: '',
  });

  useEffect(() => {
    if (branches.length > 0 && !form.branch_id) {
      setForm((prev) => ({ ...prev, branch_id: branches[0].id }));
    }
  }, [branches]);

  const loadFeedback = async () => {
    setLoading(true);
    try {
      const res = await api.getFeedback({
        branch_id: branchFilter || undefined,
        sentiment: sentimentFilter,
      });
      setFeedbackData(res);
    } catch (err) {
      onError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeedback();
  }, [branchFilter, sentimentFilter]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.customer_name.trim() || form.comment.trim().length < 5) {
      onError('Please provide a customer name and feedback comment (at least 5 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.submitFeedback({
        ...form,
        branch_id: Number(form.branch_id),
        rating: Number(form.rating),
      });
      onToast(
        `Feedback analyzed as ${res.feedback.sentiment} (score ${res.feedback.sentiment_score})`
      );
      setForm((prev) => ({ ...prev, customer_name: '', comment: '' }));
      await loadFeedback();
      await onDataMutated();
    } catch (err) {
      onError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Sentiment Distribution */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-navy-900">NLP Sentiment Breakdown</h2>
              <p className="text-xs text-slate-500">
                Avg CSAT: <strong>{feedbackData.summary.avg_rating} / 5.0</strong> across{' '}
                {feedbackData.summary.total} reviews
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={feedbackData.summary.sentiment_distribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={84}
                  paddingAngle={4}
                >
                  {feedbackData.summary.sentiment_distribution.map((entry) => (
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

        {/* Topic Breakdown */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-3">
            <h2 className="text-base font-bold text-navy-900">Feedback Drivers by Topic</h2>
            <p className="text-xs text-slate-500">
              Identifies primary root causes behind positive and negative branch experiences
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={feedbackData.summary.topics}
                margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="topic" tick={{ fontSize: 11, fill: '#0B1933' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #BAE0FD' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="positive" stackId="a" name="Positive" fill="#10B981" />
                <Bar dataKey="neutral" stackId="a" name="Neutral" fill="#94A3B8" />
                <Bar
                  dataKey="negative"
                  stackId="a"
                  name="Negative"
                  fill="#F43F5E"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Submit Simulated Feedback Form (Scored live with Scikit-learn TF-IDF + LogisticRegression) */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="mb-3">
          <h2 className="text-base font-bold text-navy-900">
            Analyze &amp; Log Simulated Customer Feedback
          </h2>
          <p className="text-xs text-slate-500">
            Submitted text is scored in real time by the backend Scikit-learn TF-IDF sentiment
            pipeline
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={form.branch_id}
            onChange={(e) => setForm({ ...form, branch_id: Number(e.target.value) })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-navy-900"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Customer name"
            value={form.customer_name}
            onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-navy-900"
          />

          <select
            value={form.service_type}
            onChange={(e) => setForm({ ...form, service_type: e.target.value })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-navy-900"
          >
            {SERVICE_TYPES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={form.topic}
            onChange={(e) => setForm({ ...form, topic: e.target.value })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-navy-900"
          >
            {TOPICS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={form.rating}
            onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-navy-900"
          >
            <option value={5}>5 Stars (Excellent)</option>
            <option value={4}>4 Stars (Good)</option>
            <option value={3}>3 Stars (Average)</option>
            <option value={2}>2 Stars (Poor)</option>
            <option value={1}>1 Star (Critical)</option>
          </select>
        </div>

        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            placeholder="Describe counter experience (e.g., 'Fast teller service at counter 2' or 'Long lunch queue wait')"
            value={form.comment}
            onChange={(e) => setForm({ ...form, comment: e.target.value })}
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-navy-900"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-navy-900 px-5 py-2 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:opacity-50"
          >
            <MessageSquarePlus className="h-4 w-4" />
            {submitting ? 'Analyzing...' : 'Analyze & Submit'}
          </button>
        </div>
      </form>

      {/* Feedback Feed */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-navy-900">Recent Customer Feedback</h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-navy-900"
            >
              <option value="">All Counters</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
            <select
              value={sentimentFilter}
              onChange={(e) => setSentimentFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-navy-900"
            >
              <option value="All">All Sentiments</option>
              <option value="Positive">Positive</option>
              <option value="Neutral">Neutral</option>
              <option value="Negative">Negative</option>
            </select>
          </div>
        </div>

        {loading && feedbackData.items.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">Loading feedback...</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {feedbackData.items.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition hover:bg-ice-50/30"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-navy-900">{item.customer_name}</span>
                      <span className="text-xs font-semibold text-ice-500">{item.branch_code}</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {item.branch_name} &bull; {item.service_type} &bull; Topic:{' '}
                      <strong>{item.topic}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-600">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                      {item.rating}
                    </span>
                    <StatusBadge status={item.sentiment} />
                  </div>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-slate-700">“{item.comment}”</p>
                <p className="mt-2 text-[10px] font-medium text-slate-400">
                  Sentiment Score: {item.sentiment_score}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
