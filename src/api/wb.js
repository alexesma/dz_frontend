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
export const getWbOffers = (params) => api.get('/wb/offers', { params, timeout: 90000 });
export const loadWbOffers = () => api.post('/wb/offers/load', null, { timeout: 300000 });
export const getWbStockSources = () => api.get('/wb/stock-sources');
export const getWbStockWarehouses = () => api.get('/wb/stock-warehouses', { timeout: 90000 });
export const saveWbStockSettings = (data) => api.put('/wb/stock-settings', data);
export const sendWbStocks = () => api.post('/wb/stocks/send', null, { timeout: 300000 });
export const sendWbPrices = (items) => api.post('/wb/prices', { items }, { timeout: 90000 });
export const getWbPriceTask = (id) => api.get(`/wb/prices/status/${id}`, { timeout: 90000 });
export const getWbReturns = (archive) => api.get('/wb/returns', { params: { archive }, timeout: 90000 });
export const answerWbReturn = (data) => api.post('/wb/returns/answer', data, { timeout: 90000 });
export const getWbReviews = (params) => api.get('/wb/reviews', { params, timeout: 90000 });
export const answerWbReview = (data) => api.post('/wb/reviews/answer', data, { timeout: 90000 });
export const getWbBalance = () => api.get('/wb/balance', { timeout: 90000 });
export const getWbMoney = (params) => api.get('/wb/money', { params, timeout: 120000 });
