import api from '../api';

export const getWbStatus = () => api.get('/wb/status');
export const saveWbKey = (key) => api.put('/wb/key', { key }, { timeout: 90000 });
export const saveWbSettings = (data) => api.put('/wb/settings', data);
export const syncWb = () => api.post('/wb/sync', null, { timeout: 300000 });
export const getWbOrders = (params) => api.get('/wb/orders', { params });
export const linkWbOffer = (data) => api.put('/wb/offers', data);
export const getWbStickers = (ids) => api.post('/wb/stickers', { order_ids: ids }, { timeout: 120000 });
export const getWbSupplies = () => api.get('/wb/supplies', { timeout: 120000 });
export const getWbPoints = (id, params) => api.get(`/wb/supplies/${id}/points`, { params, timeout: 90000 });
export const saveWbShipping = (id, data) => api.put(`/wb/supplies/${id}/shipping`, data, { timeout: 90000 });
export const deliverWbSupply = (id) => api.post(`/wb/supplies/${id}/deliver`, null, { timeout: 90000 });
export const getWbSupplyBarcode = (id) => api.get(`/wb/supplies/${id}/barcode`);
export const getWbBatch = () => api.get('/wb/batch', { timeout: 120000 });
export const scanWbBatch = (data) => api.post('/wb/batch/scan', data, { timeout: 90000 });
export const runWbBatch = () => api.post('/wb/batch/print', null, { timeout: 600000 });
export const getWbRuns = () => api.get('/wb/batch/runs');
export const getWbRun = (id) => api.get(`/wb/batch/runs/${id}`);
export const reportWbNotFound = (id) =>
    api.post(`/wb/batch/orders/${id}/not-found`, null, { timeout: 90000 });
export const confirmWbOrder = (id) =>
    api.post(`/wb/batch/orders/${id}/confirm`, null, { timeout: 90000 });
