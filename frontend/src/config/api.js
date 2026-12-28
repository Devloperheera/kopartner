// Centralized API base — all requests go through the webpack dev proxy
// craco.config.js forwards /api → backend (localhost:8001)
export const API_BASE = '/api/v1';

export default API_BASE;
