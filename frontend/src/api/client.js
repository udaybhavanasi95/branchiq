import { STATIC_SNAPSHOT } from './staticSnapshot';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export class ApiError extends Error {
  constructor(message, status, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

let demoState = null;

function getDemoState() {
  if (!demoState) {
    demoState = JSON.parse(JSON.stringify(STATIC_SNAPSHOT));
  }
  return demoState;
}

function recomputeDemoKpis(state) {
  const branches = state.dashboard.branches;
  const totalBranches = branches.length;
  state.dashboard.kpis.total_branches = totalBranches;
  state.dashboard.kpis.total_customers = branches.reduce((s, b) => s + b.today_customers, 0);
  state.dashboard.kpis.current_queue_total = branches.reduce((s, b) => s + b.current_queue, 0);
  state.dashboard.kpis.avg_wait_minutes = Number(
    (branches.reduce((s, b) => s + b.avg_wait_minutes, 0) / Math.max(1, totalBranches)).toFixed(1)
  );
  state.dashboard.kpis.active_staff = branches.reduce((s, b) => s + b.active_staff, 0);
  state.dashboard.overloaded_branches = branches.filter((b) => b.status === 'Overloaded');
  state.dashboard.kpis.overloaded_branches_count = state.dashboard.overloaded_branches.length;
  state.dashboard.kpis.ai_recommendations_count = state.dashboard.ai_recommendations.filter(
    (r) => r.status === 'Pending'
  ).length;
}

function recomputeStatus(waitMin, utilPct) {
  if (waitMin >= 14.0 || utilPct >= 88.0) return 'Overloaded';
  if (waitMin >= 9.0 || utilPct >= 75.0) return 'Busy';
  return 'Optimal';
}

function handleStaticDemoFallback(path, options = {}) {
  const state = getDemoState();
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};
  const [cleanPath, queryString] = path.split('?');
  const qs = new URLSearchParams(queryString || '');

  if (cleanPath === '/health') {
    return { status: 'ok', service: 'BranchIQ Static Snapshot', simulated_data: true };
  }
  if (cleanPath === '/dashboard') {
    return state.dashboard;
  }
  if (cleanPath === '/datasets/summary') {
    return state.datasetsSummary;
  }
  if (cleanPath === '/models/evaluation') {
    return state.modelEvaluation;
  }
  if (cleanPath === '/traffic/predictions') {
    return state.trafficPredictions;
  }
  if (cleanPath === '/branches' && method === 'GET') {
    return { simulated_data: true, branches: state.dashboard.branches };
  }
  if (cleanPath === '/branches' && method === 'POST') {
    const id = Math.max(0, ...state.dashboard.branches.map((b) => b.id)) + 1;
    const branch = {
      id,
      code: String(body.code || `CR-${100 + id}`).toUpperCase(),
      name: body.name,
      region: body.region,
      city: body.city,
      tier: body.tier,
      total_counters: Number(body.total_counters || 8),
      active_counters: Math.min(Number(body.total_counters || 8), Number(body.active_staff || 6)),
      active_staff: Number(body.active_staff || 6),
      recommended_staff: Number(body.active_staff || 6),
      current_queue: 0,
      today_customers: 0,
      avg_wait_minutes: 6.5,
      avg_service_minutes: 7.5,
      utilization_pct: 64.0,
      satisfaction_score: 4.5,
      status: 'Optimal',
      is_simulated: 1,
    };
    state.dashboard.branches.push(branch);
    recomputeDemoKpis(state);
    return { simulated_data: true, branch };
  }
  if (cleanPath.startsWith('/branches/') && method === 'PATCH') {
    const bid = Number(cleanPath.split('/')[2]);
    const b = state.dashboard.branches.find((item) => item.id === bid);
    if (b) {
      if (body.active_staff !== undefined) b.active_staff = Number(body.active_staff);
      if (body.active_counters !== undefined) b.active_counters = Number(body.active_counters);
      if (body.tier !== undefined) b.tier = body.tier;
      b.status = recomputeStatus(b.avg_wait_minutes, b.utilization_pct);
      recomputeDemoKpis(state);
    }
    return { simulated_data: true, branch: b };
  }
  if (cleanPath.endsWith('/simulate-load') && method === 'POST') {
    const bid = Number(cleanPath.split('/')[2]);
    const b = state.dashboard.branches.find((item) => item.id === bid);
    if (b) {
      const surge = Number(body.surge_customers || 0);
      b.current_queue = Math.max(0, b.current_queue + surge);
      b.today_customers = Math.max(0, b.today_customers + Math.max(0, surge));
      b.avg_wait_minutes = Number(Math.max(2.5, b.avg_wait_minutes + surge * 0.25).toFixed(1));
      b.utilization_pct = Number(Math.min(99, Math.max(30, b.utilization_pct + surge * 0.7)).toFixed(1));
      b.status = recomputeStatus(b.avg_wait_minutes, b.utilization_pct);
      recomputeDemoKpis(state);
      return { simulated_data: true, message: `Simulated load update applied to ${b.name}`, branch: b };
    }
  }
  if (cleanPath === '/branches/compare') {
    const idsParam = qs.get('ids');
    const idSet = idsParam ? new Set(idsParam.split(',').map(Number)) : null;
    const rows = state.dashboard.branches.map((b) => ({
      ...b,
      efficiency_score: Number(Math.max(35, Math.min(98, 92 - b.avg_wait_minutes * 1.4)).toFixed(1)),
      customers_per_staff: Number((b.today_customers / Math.max(1, b.active_staff)).toFixed(1)),
    }));
    return {
      simulated_data: true,
      branches: idSet ? rows.filter((r) => idSet.has(r.id)) : rows,
    };
  }
  if (cleanPath === '/queues' && method === 'GET') {
    let tickets = state.queues.tickets;
    if (qs.get('branch_id')) tickets = tickets.filter((t) => t.branch_id === Number(qs.get('branch_id')));
    if (qs.get('status')) tickets = tickets.filter((t) => t.status === qs.get('status'));
    if (qs.get('service_type')) tickets = tickets.filter((t) => t.service_type === qs.get('service_type'));
    return { ...state.queues, tickets };
  }
  if (cleanPath === '/queues' && method === 'POST') {
    const b = state.dashboard.branches.find((item) => item.id === Number(body.branch_id)) || state.dashboard.branches[0];
    const id = Math.max(0, ...state.queues.tickets.map((t) => t.id)) + 1;
    const ticket = {
      id,
      ticket_number: `${b.code.split('-')[1]}-${300 + id}`,
      branch_id: b.id,
      branch_name: b.name,
      branch_code: b.code,
      branch_status: b.status,
      customer_name: body.customer_name,
      service_type: body.service_type,
      priority: body.priority || 'Standard',
      wait_minutes: Math.round(b.avg_wait_minutes),
      estimated_service_minutes: Math.round(b.avg_service_minutes),
      counter_assigned: null,
      status: 'Waiting',
    };
    state.queues.tickets.unshift(ticket);
    b.current_queue += 1;
    b.today_customers += 1;
    recomputeDemoKpis(state);
    return { simulated_data: true, ticket };
  }
  if (cleanPath.startsWith('/queues/') && method === 'PATCH') {
    const tid = Number(cleanPath.split('/')[2]);
    const t = state.queues.tickets.find((item) => item.id === tid);
    if (t) {
      t.status = body.status;
      if (body.status === 'Serving' && !t.counter_assigned) t.counter_assigned = 'Counter 1';
      const b = state.dashboard.branches.find((item) => item.id === t.branch_id);
      if (b && body.status !== 'Waiting') {
        b.current_queue = Math.max(0, b.current_queue - 1);
        b.avg_wait_minutes = Number(Math.max(2.5, b.avg_wait_minutes - 0.4).toFixed(1));
        b.status = recomputeStatus(b.avg_wait_minutes, b.utilization_pct);
      }
      recomputeDemoKpis(state);
    }
    return { simulated_data: true, ticket: t };
  }
  if (cleanPath === '/staffing/recommendations') {
    return { simulated_data: true, recommendations: state.staffing.recommendations, branches: state.dashboard.branches };
  }
  if (cleanPath.startsWith('/staffing/recommendations/') && method === 'POST') {
    const parts = cleanPath.split('/');
    const recId = Number(parts[3]);
    const action = parts[4];
    const rec = state.staffing.recommendations.find((r) => r.id === recId);
    if (rec) {
      rec.status = action === 'apply' ? 'Applied' : 'Dismissed';
      const b = state.dashboard.branches.find((item) => item.id === rec.branch_id);
      if (b && action === 'apply') {
        b.active_staff += Math.max(0, rec.delta);
        b.avg_wait_minutes = Number(Math.max(3.0, b.avg_wait_minutes * 0.72).toFixed(1));
        b.utilization_pct = Number(Math.max(45, b.utilization_pct - rec.delta * 6).toFixed(1));
        b.status = recomputeStatus(b.avg_wait_minutes, b.utilization_pct);
      }
      recomputeDemoKpis(state);
      return {
        simulated_data: true,
        message: action === 'apply' ? `Applied staffing allocation at ${b?.name}` : 'Dismissed',
        recommendation: rec,
        branch: b,
      };
    }
  }
  if (cleanPath.startsWith('/recommendations/') && cleanPath.endsWith('/action') && method === 'POST') {
    const recId = Number(cleanPath.split('/')[2]);
    const rec = state.dashboard.ai_recommendations.find((r) => r.id === recId);
    if (rec) {
      rec.status = body.action === 'apply' ? 'Applied' : 'Dismissed';
      if (body.action === 'apply') {
        const b = state.dashboard.branches.find((item) => item.id === rec.branch_id);
        if (b) {
          b.active_staff += Math.max(0, rec.staff_delta || 0);
          b.avg_wait_minutes = Number(Math.max(3.2, b.avg_wait_minutes - (rec.wait_reduction_minutes || 1.5)).toFixed(1));
          b.utilization_pct = Number(Math.max(45, b.utilization_pct - 6).toFixed(1));
          b.status = recomputeStatus(b.avg_wait_minutes, b.utilization_pct);
        }
      }
      recomputeDemoKpis(state);
    }
    return { simulated_data: true, status: rec?.status || 'Applied', id: recId };
  }
  if (cleanPath === '/feedback' && method === 'GET') {
    let items = state.feedback.items;
    if (qs.get('branch_id')) items = items.filter((f) => f.branch_id === Number(qs.get('branch_id')));
    if (qs.get('sentiment')) items = items.filter((f) => f.sentiment === qs.get('sentiment'));
    return { ...state.feedback, items };
  }
  if (cleanPath === '/feedback' && method === 'POST') {
    const b = state.dashboard.branches.find((item) => item.id === Number(body.branch_id)) || state.dashboard.branches[0];
    const rating = Number(body.rating || 5);
    const sentiment = rating >= 4 ? 'Positive' : rating === 3 ? 'Neutral' : 'Negative';
    const score = Number(((rating - 3) / 2).toFixed(2));
    const item = {
      id: Math.max(0, ...state.feedback.items.map((f) => f.id)) + 1,
      branch_id: b.id,
      branch_name: b.name,
      branch_code: b.code,
      customer_name: body.customer_name,
      service_type: body.service_type,
      rating,
      sentiment,
      sentiment_score: score,
      topic: body.topic,
      comment: body.comment,
      submitted_at: new Date().toISOString(),
    };
    state.feedback.items.unshift(item);
    return { simulated_data: true, feedback: item };
  }
  if (cleanPath === '/simulation/reset' && method === 'POST') {
    demoState = JSON.parse(JSON.stringify(STATIC_SNAPSHOT));
    return { simulated_data: true, message: 'Demo snapshot reset to baseline.' };
  }
  return {};
}

async function request(path, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');

    // Standalone static deploy (e.g., Netlify without VITE_API_BASE_URL): SPA redirect returns HTML
    if (!import.meta.env.VITE_API_BASE_URL && !isJson) {
      return handleStaticDemoFallback(path, options);
    }

    const data = isJson ? await response.json() : { error: await response.text() };

    if (!response.ok) {
      const message =
        data?.error || data?.detail || `Request failed with status ${response.status}`;
      throw new ApiError(message, response.status, data?.details || null);
    }

    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (!import.meta.env.VITE_API_BASE_URL) {
      return handleStaticDemoFallback(path, options);
    }
    if (err.name === 'AbortError') {
      throw new ApiError('Request timed out. Please verify the FastAPI backend is running.', 408);
    }
    throw new ApiError(
      'Unable to reach BranchIQ backend service. Please ensure FastAPI is running on port 8000.',
      0
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

export const api = {
  getHealth: () => request('/health'),
  getDashboard: () => request('/dashboard'),
  getDatasetsSummary: () => request('/datasets/summary'),
  getModelEvaluation: () => request('/models/evaluation'),
  getBranches: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.region && params.region !== 'All') qs.set('region', params.region);
    if (params.status && params.status !== 'All') qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/branches${suffix}`);
  },
  createBranch: (payload) =>
    request('/branches', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateBranch: (branchId, payload) =>
    request(`/branches/${branchId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  compareBranches: (ids = []) => {
    const suffix = ids.length ? `?ids=${ids.join(',')}` : '';
    return request(`/branches/compare${suffix}`);
  },
  simulateBranchLoad: (branchId, payload) =>
    request(`/branches/${branchId}/simulate-load`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getTrafficPredictions: (branchId = null) => {
    const suffix = branchId ? `?branch_id=${branchId}` : '';
    return request(`/traffic/predictions${suffix}`);
  },
  getQueues: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    if (params.status && params.status !== 'All') qs.set('status', params.status);
    if (params.service_type && params.service_type !== 'All') {
      qs.set('service_type', params.service_type);
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/queues${suffix}`);
  },
  createQueueTicket: (payload) =>
    request('/queues', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateQueueTicket: (ticketId, payload) =>
    request(`/queues/${ticketId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getStaffingRecommendations: () => request('/staffing/recommendations'),
  applyStaffingRecommendation: (recId) =>
    request(`/staffing/recommendations/${recId}/apply`, { method: 'POST' }),
  dismissStaffingRecommendation: (recId) =>
    request(`/staffing/recommendations/${recId}/dismiss`, { method: 'POST' }),
  actOnAiRecommendation: (recId, action) =>
    request(`/recommendations/${recId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),
  getFeedback: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    if (params.sentiment && params.sentiment !== 'All') {
      qs.set('sentiment', params.sentiment);
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/feedback${suffix}`);
  },
  submitFeedback: (payload) =>
    request('/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  resetSimulation: () => request('/simulation/reset', { method: 'POST' }),
};
