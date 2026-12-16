import {
  Activity,
  BarChart3,
  Building2,
  Database,
  GitCompare,
  Landmark,
  LayoutDashboard,
  MessageSquareHeart,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview Dashboard', icon: LayoutDashboard },
  { id: 'datasets', label: 'Imported CSV & ML', icon: Database },
  { id: 'branches', label: 'Counter Management', icon: Landmark },
  { id: 'traffic', label: 'Traffic Prediction', icon: Activity },
  { id: 'queues', label: 'Queue Monitoring', icon: BarChart3 },
  { id: 'staffing', label: 'Staff Recommendations', icon: Users },
  { id: 'feedback', label: 'Customer Feedback', icon: MessageSquareHeart },
  { id: 'comparison', label: 'Counter Comparison', icon: GitCompare },
];

export default function Sidebar({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  onResetSimulation,
  resetting,
  apiConnected,
  overloadedCount,
}) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-navy-950/60 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col bg-navy-900 text-white shadow-2xl transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-ice-400 to-ice-500 shadow-lg shadow-ice-500/30">
              <Building2 className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">BranchIQ</h1>
              <p className="text-[11px] font-medium uppercase tracking-wider text-ice-300">
                Service &amp; CX Optimizer
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-ice-200 hover:bg-white/10 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Simulated Data Status Card */}
        <div className="mx-4 mt-4 rounded-xl border border-ice-400/25 bg-navy-800/80 px-3.5 py-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ice-200">
              <span
                className={`h-2 w-2 rounded-full ${
                  apiConnected ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'
                }`}
              />
              {apiConnected ? 'API & ML Online' : 'Backend Offline'}
            </span>
            <span className="rounded-md bg-ice-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ice-300">
              Simulated
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
            Synthetic banking telemetry powered by Scikit-learn &amp; SQLite.
          </p>
        </div>

        {/* Navigation Links */}
        <nav className="mt-5 flex-1 space-y-1 px-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-ice-500 to-ice-400 text-white shadow-md shadow-ice-500/25'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-ice-300'}`} />
                  {item.label}
                </span>
                {item.id === 'queues' && overloadedCount > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {overloadedCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Reset Control */}
        <div className="border-t border-white/10 p-4">
          <button
            type="button"
            onClick={onResetSimulation}
            disabled={resetting}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-ice-400/30 bg-navy-800 px-3.5 py-2.5 text-xs font-semibold text-ice-100 transition hover:bg-navy-700 disabled:opacity-50"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} />
            {resetting ? 'Resetting Simulation...' : 'Reset Simulated Dataset'}
          </button>
        </div>
      </aside>
    </>
  );
}
