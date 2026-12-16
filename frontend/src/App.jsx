import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  Menu,
  RefreshCw,
  X,
} from 'lucide-react';
import { api } from './api/client';
import BranchManagementPage from './components/BranchManagementPage';
import ComparisonPage from './components/ComparisonPage';
import FeedbackPage from './components/FeedbackPage';
import OverviewPage from './components/OverviewPage';
import QueuePage from './components/QueuePage';
import RealDatasetsPage from './components/RealDatasetsPage';
import Sidebar from './components/Sidebar';
import StaffingPage from './components/StaffingPage';
import TrafficPage from './components/TrafficPage';

const PAGE_TITLES = {
  overview: {
    title: 'Overview Dashboard',
    subtitle: 'Real-time counter load, traffic prediction, service categories, and imported CSV insights',
  },
  datasets: {
    title: 'Imported CSV Datasets & ML Analytics',
    subtitle: 'Cleaned, anonymized, and SQLite-backed analytics from all 7 uploaded CSV datasets',
  },
  branches: {
    title: 'Counter Management',
    subtitle: 'Configure counters, adjust staff on duty, and provision simulated counters',
  },
  traffic: {
    title: 'Traffic Prediction',
    subtitle: 'Scikit-learn RandomForest intraday and 7-day demand forecasting',
  },
  queues: {
    title: 'Queue Monitoring',
    subtitle: 'Track counter queues, issue new tickets, and simulate walk-in surges',
  },
  staffing: {
    title: 'Staff Recommendations',
    subtitle: 'Rebalance tellers and specialists across counters to eliminate SLA bottlenecks',
  },
  feedback: {
    title: 'Customer Feedback',
    subtitle: 'TF-IDF NLP sentiment scoring and topic breakdown across simulated counter visits',
  },
  comparison: {
    title: 'Counter Comparison',
    subtitle: 'Compare efficiency, wait times, utilization, and CSAT across the regional network',
  },
};

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dashboard, setDashboard] = useState(null);
  const [datasetSummary, setDatasetSummary] = useState(null);
  const [modelEvaluation, setModelEvaluation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [busyActionId, setBusyActionId] = useState(null);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message) => {
    setToast(message);
    setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 4000);
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      setError(null);
      const [dashData, dsData, evalData] = await Promise.all([
        api.getDashboard(),
        api.getDatasetsSummary(),
        api.getModelEvaluation(),
      ]);
      setDashboard(dashData);
      setDatasetSummary(dsData);
      setModelEvaluation(evalData);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard data from backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleActAiRec = async (recId, action) => {
    setBusyActionId(`ai-${recId}`);
    try {
      await api.actOnAiRecommendation(recId, action);
      showToast(
        action === 'apply'
          ? 'AI recommendation applied and counter metrics updated.'
          : 'AI recommendation dismissed.'
      );
      await loadDashboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSimulateSurge = async (branchId, payload) => {
    setBusyActionId(`surge-${branchId}`);
    try {
      const res = await api.simulateBranchLoad(branchId, payload);
      showToast(res.message);
      await loadDashboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleResetSimulation = async () => {
    setResetting(true);
    try {
      const res = await api.resetSimulation();
      showToast(res.message);
      await loadDashboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setResetting(false);
    }
  };

  const branches = dashboard?.branches || [];
  const meta = PAGE_TITLES[activeTab];

  return (
    <div className="flex min-h-screen bg-white text-navy-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onResetSimulation={handleResetSimulation}
        resetting={resetting}
        apiConnected={Boolean(dashboard && !error)}
        overloadedCount={dashboard?.kpis?.overloaded_branches_count || 0}
      />

      <div className="flex min-w-0 flex-1 flex-col bg-white">
        {/* Top Header */}
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 py-3.5 backdrop-blur-md sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-xl border border-slate-200 p-2 text-navy-900 hover:bg-slate-100 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-bold tracking-tight text-navy-900 sm:text-xl">
                    {meta.title}
                  </h1>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                    {datasetSummary
                      ? `${datasetSummary.total_imported_records.toLocaleString()} Real CSV Records`
                      : '7 CSV Datasets'}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-ice-200 bg-ice-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-ice-500">
                    <FlaskConical className="h-3 w-3" />
                    Simulated Ops Sandbox
                  </span>
                </div>
                <p className="text-xs text-slate-500">{meta.subtitle}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={loadDashboard}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 shadow-sm transition hover:bg-ice-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-ice-500 ${loading ? 'animate-spin' : ''}`} />
              Sync Telemetry
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 bg-white p-4 sm:p-6">
          {/* Error Banner */}
          {error && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadDashboard}
                  className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  className="rounded-lg p-1 text-rose-600 hover:bg-rose-100"
                  aria-label="Dismiss error"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Toast Notification */}
          {toast && (
            <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-navy-900 px-4 py-3 text-xs font-semibold text-white shadow-xl">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>{toast}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="ml-1 text-slate-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {loading && !dashboard ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-center shadow-sm">
              <RefreshCw className="h-8 w-8 animate-spin text-ice-500" />
              <p className="mt-3 text-sm font-semibold text-navy-900">
                Connecting to BranchIQ FastAPI &amp; ML Engine...
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Loading simulated counter telemetry and Scikit-learn predictions
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewPage
                  dashboard={dashboard}
                  datasetSummary={datasetSummary}
                  onActAiRec={handleActAiRec}
                  onSimulateSurge={handleSimulateSurge}
                  onNavigate={setActiveTab}
                  busyActionId={busyActionId}
                />
              )}
              {activeTab === 'datasets' && (
                <RealDatasetsPage
                  datasetSummary={datasetSummary}
                  modelEvaluation={modelEvaluation}
                />
              )}
              {activeTab === 'branches' && (
                <BranchManagementPage
                  branches={branches}
                  onDataMutated={loadDashboard}
                  onToast={showToast}
                  onError={setError}
                  onNavigate={setActiveTab}
                />
              )}
              {activeTab === 'traffic' && (
                <TrafficPage branches={branches} onError={setError} />
              )}
              {activeTab === 'queues' && (
                <QueuePage
                  branches={branches}
                  onDataMutated={loadDashboard}
                  onToast={showToast}
                  onError={setError}
                />
              )}
              {activeTab === 'staffing' && (
                <StaffingPage
                  onDataMutated={loadDashboard}
                  onToast={showToast}
                  onError={setError}
                />
              )}
              {activeTab === 'feedback' && (
                <FeedbackPage
                  branches={branches}
                  onDataMutated={loadDashboard}
                  onToast={showToast}
                  onError={setError}
                />
              )}
              {activeTab === 'comparison' && (
                <ComparisonPage branches={branches} onError={setError} />
              )}
            </>
          )}
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-200 bg-white px-6 py-3 text-center text-xs text-slate-500">
          BranchIQ &mdash; Intelligent Branch Service Load &amp; Customer Experience Optimizer
          &bull; All counter metrics, queues, and feedback shown are{' '}
          <strong className="text-navy-900">simulated synthetic data</strong>.
        </footer>
      </div>
    </div>
  );
}
