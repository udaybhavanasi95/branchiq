const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export class ApiError extends Error {
  constructor(message, status, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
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
    const data = contentType.includes('application/json')
      ? await response.json()
      : { error: await response.text() };

    if (!response.ok) {
      const message =
        data?.error || data?.detail || `Request failed with status ${response.status}`;
      throw new ApiError(message, response.status, data?.details || null);
    }

    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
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
