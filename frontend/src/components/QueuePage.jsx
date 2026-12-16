import { useEffect, useState } from 'react';
import { Check, Play, Plus, RefreshCw, Zap } from 'lucide-react';
import { api } from '../api/client';
import StatusBadge from './StatusBadge';

const SERVICE_TYPES = [
  'Cash Deposit & Withdrawal',
  'Account & KYC Services',
  'Loan & Mortgage Advisory',
  'Wealth & Investment Desk',
  'Card & Digital Support',
];

export default function QueuePage({ branches, onDataMutated, onToast, onError }) {
  const [branchFilter, setBranchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [serviceFilter, setServiceFilter] = useState('All');
  const [queueData, setQueueData] = useState({ tickets: [], branch_summary: [] });
  const [loading, setLoading] = useState(true);
  const [busyTicketId, setBusyTicketId] = useState(null);
  const [creating, setCreating] = useState(false);

  const [newTicket, setNewTicket] = useState({
    branch_id: branches[0]?.id || 1,
    customer_name: '',
    service_type: SERVICE_TYPES[0],
    priority: 'Standard',
  });

  useEffect(() => {
    if (branches.length > 0 && !newTicket.branch_id) {
      setNewTicket((prev) => ({ ...prev, branch_id: branches[0].id }));
    }
  }, [branches]);

  const loadQueues = async () => {
    setLoading(true);
    try {
      const res = await api.getQueues({
        branch_id: branchFilter || undefined,
        status: statusFilter,
        service_type: serviceFilter,
      });
      setQueueData(res);
    } catch (err) {
      onError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQueues();
  }, [branchFilter, statusFilter, serviceFilter]);

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    if (!newTicket.customer_name.trim()) {
      onError('Please enter a customer name before issuing a queue ticket.');
      return;
    }
    setCreating(true);
    try {
      const res = await api.createQueueTicket({
        ...newTicket,
        branch_id: Number(newTicket.branch_id),
      });
      onToast(`Issued ticket ${res.ticket.ticket_number} for ${res.ticket.customer_name}`);
      setNewTicket((prev) => ({ ...prev, customer_name: '' }));
      await loadQueues();
      await onDataMutated();
    } catch (err) {
      onError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleAdvanceTicket = async (ticket, nextStatus) => {
    setBusyTicketId(ticket.id);
    try {
      await api.updateQueueTicket(ticket.id, { status: nextStatus });
      onToast(`Ticket ${ticket.ticket_number} moved to ${nextStatus}`);
      await loadQueues();
      await onDataMutated();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusyTicketId(null);
    }
  };

  const handleSimulateSurge = async (branchId) => {
    try {
      const res = await api.simulateBranchLoad(branchId, { surge_customers: 10, staff_delta: 0 });
      onToast(res.message);
      await loadQueues();
      await onDataMutated();
    } catch (err) {
      onError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Branch Queue Capacity Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {queueData.branch_summary.slice(0, 5).map((b) => (
          <div
            key={b.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-ice-500">{b.code}</span>
                <StatusBadge status={b.status} />
              </div>
              <h3 className="mt-1 truncate text-sm font-bold text-navy-900">{b.name}</h3>
              <p className="mt-2 text-xs text-slate-600">
                Queue: <strong className="text-navy-900">{b.current_queue}</strong> &bull; Wait:{' '}
                <strong className="text-navy-900">{b.avg_wait_minutes}m</strong>
              </p>
              <p className="text-[11px] text-slate-500">
                Counters Open: {b.active_counters}/{b.total_counters}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleSimulateSurge(b.id)}
              className="mt-3 inline-flex w-full items-center justify-center gap-1 rounded-lg border border-ice-200 bg-ice-50 px-2.5 py-1.5 text-xs font-semibold text-navy-800 transition hover:bg-ice-100"
            >
              <Zap className="h-3.5 w-3.5 text-ice-500" />
              Simulate +10 Walk-ins
            </button>
          </div>
        ))}
      </div>

      {/* Issue New Queue Ticket Form */}
      <form
        onSubmit={handleCreateTicket}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-navy-900">Issue Simulated Queue Ticket</h2>
            <p className="text-xs text-slate-500">
              Adds a live customer ticket to SQLite and recalculates branch queue telemetry
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={newTicket.branch_id}
            onChange={(e) => setNewTicket({ ...newTicket, branch_id: Number(e.target.value) })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-navy-900 focus:border-ice-400 focus:outline-none"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Customer full name"
            value={newTicket.customer_name}
            onChange={(e) => setNewTicket({ ...newTicket, customer_name: e.target.value })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-navy-900 focus:border-ice-400 focus:outline-none"
          />

          <select
            value={newTicket.service_type}
            onChange={(e) => setNewTicket({ ...newTicket, service_type: e.target.value })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-navy-900 focus:border-ice-400 focus:outline-none"
          >
            {SERVICE_TYPES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={newTicket.priority}
            onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-navy-900 focus:border-ice-400 focus:outline-none"
          >
            <option value="Standard">Standard</option>
            <option value="Priority">Priority</option>
            <option value="Senior">Senior</option>
          </select>

          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-ice-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-ice-400 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {creating ? 'Issuing...' : 'Issue Ticket'}
          </button>
        </div>
      </form>

      {/* Queue Filters & Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-navy-900">Live Queue Monitor</h2>
            <p className="text-xs text-slate-500">
              Showing {queueData.tickets.length} simulated tickets across branches
            </p>
          </div>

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
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-navy-900"
            >
              <option value="All">All Statuses</option>
              <option value="Waiting">Waiting</option>
              <option value="Serving">Serving</option>
              <option value="Completed">Completed</option>
            </select>

            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-navy-900"
            >
              <option value="All">All Services</option>
              {SERVICE_TYPES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={loadQueues}
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
                <th className="px-3 py-3 font-semibold">Ticket</th>
                <th className="px-3 py-3 font-semibold">Counter</th>
                <th className="px-3 py-3 font-semibold">Customer</th>
                <th className="px-3 py-3 font-semibold">Service Type</th>
                <th className="px-3 py-3 font-semibold">Priority</th>
                <th className="px-3 py-3 font-semibold">Wait</th>
                <th className="px-3 py-3 font-semibold">Counter</th>
                <th className="px-3 py-3 font-semibold">Status</th>
                <th className="px-3 py-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {queueData.tickets.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500">
                    No queue tickets match the active filters.
                  </td>
                </tr>
              ) : (
                queueData.tickets.map((t) => (
                  <tr key={t.id} className="hover:bg-ice-50/40">
                    <td className="px-3 py-3 font-bold text-navy-900">{t.ticket_number}</td>
                    <td className="px-3 py-3 text-slate-700">
                      <span className="font-semibold text-ice-500">{t.branch_code}</span>{' '}
                      {t.branch_name}
                    </td>
                    <td className="px-3 py-3 font-medium text-navy-900">{t.customer_name}</td>
                    <td className="px-3 py-3 text-slate-600">{t.service_type}</td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          t.priority === 'Priority'
                            ? 'bg-navy-900 text-white'
                            : t.priority === 'Senior'
                            ? 'bg-ice-100 text-navy-900'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {t.priority}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-semibold text-slate-700">{t.wait_minutes} min</td>
                    <td className="px-3 py-3 text-slate-600">{t.counter_assigned || '—'}</td>
                    <td className="px-3 py-3">
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="px-3 py-3 text-right">
                      {t.status === 'Waiting' && (
                        <button
                          type="button"
                          disabled={busyTicketId === t.id}
                          onClick={() => handleAdvanceTicket(t, 'Serving')}
                          className="inline-flex items-center gap-1 rounded-lg bg-ice-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-ice-400 disabled:opacity-50"
                        >
                          <Play className="h-3 w-3" />
                          Serve
                        </button>
                      )}
                      {t.status === 'Serving' && (
                        <button
                          type="button"
                          disabled={busyTicketId === t.id}
                          onClick={() => handleAdvanceTicket(t, 'Completed')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          <Check className="h-3 w-3" />
                          Complete
                        </button>
                      )}
                      {t.status === 'Completed' && (
                        <span className="text-[11px] font-medium text-slate-400">Closed</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
