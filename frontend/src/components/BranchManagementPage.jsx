import { useState } from 'react';
import {
  Building2,
  MapPin,
  Minus,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
  Zap,
} from 'lucide-react';
import { api } from '../api/client';
import StatusBadge from './StatusBadge';

const REGIONS = ['All', 'Northeast', 'West', 'Midwest', 'South'];
const TIERS = ['All', 'Flagship', 'Urban', 'Suburban', 'Commercial'];
const STATUSES = ['All', 'Optimal', 'Busy', 'Overloaded'];

export default function BranchManagementPage({
  branches,
  onDataMutated,
  onToast,
  onError,
  onNavigate,
}) {
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState('All');
  const [tierFilter, setTierFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [showAddForm, setShowAddForm] = useState(false);
  const [busyBranchId, setBusyBranchId] = useState(null);
  const [creating, setCreating] = useState(false);

  const [newBranch, setNewBranch] = useState({
    code: '',
    name: '',
    region: 'Northeast',
    city: '',
    tier: 'Urban',
    total_counters: 8,
    active_staff: 6,
  });

  const filtered = branches.filter((b) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      b.name.toLowerCase().includes(q) ||
      b.code.toLowerCase().includes(q) ||
      b.city.toLowerCase().includes(q);
    const matchesRegion = regionFilter === 'All' || b.region === regionFilter;
    const matchesTier = tierFilter === 'All' || b.tier === tierFilter;
    const matchesStatus = statusFilter === 'All' || b.status === statusFilter;
    return matchesSearch && matchesRegion && matchesTier && matchesStatus;
  });

  const handleAdjustStaff = async (branch, delta) => {
    const nextStaff = Math.max(1, branch.active_staff + delta);
    setBusyBranchId(branch.id);
    try {
      await api.updateBranch(branch.id, {
        active_staff: nextStaff,
        active_counters: Math.min(branch.total_counters, nextStaff),
      });
      onToast(`Updated ${branch.code} active staff to ${nextStaff}`);
      await onDataMutated();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusyBranchId(null);
    }
  };

  const handleTierChange = async (branch, nextTier) => {
    setBusyBranchId(branch.id);
    try {
      await api.updateBranch(branch.id, { tier: nextTier });
      onToast(`Changed ${branch.code} tier to ${nextTier}`);
      await onDataMutated();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusyBranchId(null);
    }
  };

  const handleSimulateSurge = async (branch) => {
    setBusyBranchId(branch.id);
    try {
      const res = await api.simulateBranchLoad(branch.id, {
        surge_customers: 10,
        staff_delta: 0,
      });
      onToast(res.message);
      await onDataMutated();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusyBranchId(null);
    }
  };

  const handleCreateBranch = async (e) => {
    e.preventDefault();
    if (!newBranch.code.trim() || !newBranch.name.trim() || !newBranch.city.trim()) {
      onError('Please provide branch code, name, and city.');
      return;
    }
    setCreating(true);
    try {
      const res = await api.createBranch({
        ...newBranch,
        total_counters: Number(newBranch.total_counters),
        active_staff: Number(newBranch.active_staff),
      });
      onToast(`Created simulated branch ${res.branch.code} — ${res.branch.name}`);
      setNewBranch({
        code: '',
        name: '',
        region: 'Northeast',
        city: '',
        tier: 'Urban',
        total_counters: 8,
        active_staff: 6,
      });
      setShowAddForm(false);
      await onDataMutated();
    } catch (err) {
      onError(err.message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-white">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-navy-900">
                Branch Network Directory &amp; Counter Controls
              </h2>
              <p className="text-xs text-slate-500">
                Manage {branches.length} simulated banking branches, adjust active staff, or onboard a
                new branch
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-ice-500 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-ice-400"
          >
            <Plus className="h-4 w-4" />
            {showAddForm ? 'Close Form' : 'Add Simulated Branch'}
          </button>
        </div>

        {/* Filters */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search code, branch, or city..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-navy-900 focus:border-ice-400 focus:outline-none"
            />
          </div>

          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-navy-900"
          >
            {REGIONS.map((r) => (
              <option key={r} value={r}>
                Region: {r}
              </option>
            ))}
          </select>

          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-navy-900"
          >
            {TIERS.map((t) => (
              <option key={t} value={t}>
                Tier: {t}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-navy-900"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                Status: {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Add Branch Drawer Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateBranch}
          className="rounded-2xl border border-ice-200 bg-ice-50/40 p-5 shadow-sm"
        >
          <div className="mb-3 flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-ice-500" />
            <h3 className="text-sm font-bold text-navy-900">Provision New Simulated Branch</h3>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              placeholder="Branch Code (e.g., BR-111)"
              value={newBranch.code}
              onChange={(e) => setNewBranch({ ...newBranch, code: e.target.value })}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-navy-900"
            />
            <input
              type="text"
              placeholder="Branch Name"
              value={newBranch.name}
              onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-navy-900"
            />
            <input
              type="text"
              placeholder="City"
              value={newBranch.city}
              onChange={(e) => setNewBranch({ ...newBranch, city: e.target.value })}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-navy-900"
            />
            <select
              value={newBranch.region}
              onChange={(e) => setNewBranch({ ...newBranch, region: e.target.value })}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-navy-900"
            >
              {REGIONS.filter((r) => r !== 'All').map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <select
              value={newBranch.tier}
              onChange={(e) => setNewBranch({ ...newBranch, tier: e.target.value })}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-navy-900"
            >
              {TIERS.filter((t) => t !== 'All').map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={2}
              max={24}
              placeholder="Total Counters"
              value={newBranch.total_counters}
              onChange={(e) => setNewBranch({ ...newBranch, total_counters: e.target.value })}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-navy-900"
            />
            <input
              type="number"
              min={1}
              max={24}
              placeholder="Active Staff"
              value={newBranch.active_staff}
              onChange={(e) => setNewBranch({ ...newBranch, active_staff: e.target.value })}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-navy-900"
            />
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Create Branch'}
            </button>
          </div>
        </form>
      )}

      {/* Branch Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No branches match the selected filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((b) => {
            const isBusy = busyBranchId === b.id;
            return (
              <div
                key={b.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-ice-300 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-navy-900 px-2 py-0.5 text-[11px] font-bold text-white">
                          {b.code}
                        </span>
                        <StatusBadge status={b.status} />
                      </div>
                      <h3 className="mt-2 text-base font-bold text-navy-900">{b.name}</h3>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3.5 w-3.5 text-ice-500" />
                        {b.city} &bull; {b.region}
                      </p>
                    </div>

                    <select
                      value={b.tier}
                      disabled={isBusy}
                      onChange={(e) => handleTierChange(b, e.target.value)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-navy-900"
                      aria-label={`Change tier for ${b.name}`}
                    >
                      {TIERS.filter((t) => t !== 'All').map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Metrics Grid */}
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-center text-xs">
                    <div>
                      <p className="text-[11px] text-slate-500">Avg Wait</p>
                      <p className="font-bold text-navy-900">{b.avg_wait_minutes}m</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Queue</p>
                      <p className="font-bold text-ice-500">{b.current_queue}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Utilization</p>
                      <p className="font-bold text-navy-900">{b.utilization_pct}%</p>
                    </div>
                  </div>

                  {/* Counter & Staff Bar */}
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                    <span className="flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-ice-500" />
                      Staff: <strong className="text-navy-900">{b.active_staff}</strong> /{' '}
                      {b.recommended_staff} rec
                    </span>
                    <span>
                      Counters: <strong className="text-navy-900">{b.active_counters}</strong>/
                      {b.total_counters}
                    </span>
                  </div>
                </div>

                {/* Live Operational Controls */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isBusy || b.active_staff <= 1}
                      onClick={() => handleAdjustStaff(b, -1)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-navy-900 hover:bg-slate-100 disabled:opacity-40"
                      title="Remove 1 staff"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-1.5 text-[11px] font-semibold text-slate-600">Staff</span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAdjustStaff(b, 1)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-navy-900 hover:bg-slate-100 disabled:opacity-40"
                      title="Add 1 staff"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSimulateSurge(b)}
                      className="inline-flex items-center gap-1 rounded-lg border border-ice-200 bg-ice-50 px-2.5 py-1.5 text-[11px] font-semibold text-navy-900 hover:bg-ice-100 disabled:opacity-50"
                    >
                      <Zap className="h-3 w-3 text-ice-500" />
                      +10 Surge
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('queues')}
                      className="rounded-lg bg-navy-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-navy-800"
                    >
                      Queues
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
