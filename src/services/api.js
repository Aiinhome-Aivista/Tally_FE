import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || '/api';

// Shared axios instance for all backend API calls
const apiClient = axios.create({
  baseURL: API_URL,
});

export const api = {
  // Config & Connection endpoints
  getConfigs: () => apiClient.get('/config'),
  saveConfig: (payload) => apiClient.post('/config', payload),
  deleteConfig: (identifier) => apiClient.delete(`/config/${encodeURIComponent(identifier)}`),
  toggleScheduler: (connName, payload) =>
    apiClient.post(`/config/${encodeURIComponent(connName)}/toggle-scheduler`, payload),

  // Tally test & sync endpoints
  testTallyConnection: (payload) => apiClient.post('/sync/test', payload),
  runSync: (connectionName) => apiClient.post('/sync/run', { connection_name: connectionName }),
  getLiveSyncStatus: () => apiClient.get('/sync/live-status'),

  // Logs endpoints
  getLogs: (connectionName, limit = 20, skip = 0) => {
    const params = new URLSearchParams({ limit: String(limit), skip: String(skip) });
    if (connectionName) params.set('connection_name', connectionName);
    return apiClient.get(`/logs?${params.toString()}`);
  },

  // Target database config & validation endpoints
  getDbConfig: () => apiClient.get('/mysql/config'),
  saveDbConfig: (payload) => apiClient.post('/mysql/config', payload),
  validateDbConfig: (payload) => apiClient.post('/mysql/validate', payload),
};

export default apiClient;
