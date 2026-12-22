import api from '../api';

export const getYandexStatus = () => api.get('/yandex/status');
export const saveYandexKey = (key) => api.put('/yandex/key', { key }, { timeout: 90000 });
export const saveYandexSettings = (data) => api.put('/yandex/settings', data);
export const syncYandex = () => api.post('/yandex/sync', null, { timeout: 300000 });
export const getYandexOrders = (params) => api.get('/yandex/orders', { params });
export const changeYandexOrder = (id, action) =>
    api.post(`/yandex/orders/${id}/${action}`, null, { timeout: 90000 });
export const linkYandexOffer = (data) => api.put('/yandex/offers', data);
export const getYandexLabels = (id) =>
    api.get(`/yandex/orders/${id}/labels`, { responseType: 'blob', timeout: 90000 });
export const getYandexShipments = (campaign, params) =>
    api.get(`/yandex/shipments/${campaign}`, { params, timeout: 90000 });
export const confirmYandexShipment = (campaign, id) =>
    api.post(`/yandex/shipments/${campaign}/${id}/confirm`, null, { timeout: 90000 });
export const getYandexAct = (campaign, id) =>
    api.get(`/yandex/shipments/${campaign}/${id}/act`, { responseType: 'blob', timeout: 90000 });
export const loadYandexOffers = () => api.post('/yandex/offers/load', null, { timeout: 300000 });
export const getYandexOffers = (params) => api.get('/yandex/offers', { params, timeout: 120000 });
export const getYandexStockSources = () => api.get('/yandex/stock-sources');
export const saveYandexStockSettings = (data) => api.put('/yandex/stock-settings', data);
export const sendYandexStocks = () => api.post('/yandex/stocks/send', null, { timeout: 600000 });
export const sendYandexPrices = (items) => api.post('/yandex/prices', { items }, { timeout: 120000 });
export const getYandexMoney = (params) => api.get('/yandex/money', { params, timeout: 300000 });
export const getYandexReturns = (params) => api.get('/yandex/returns', { params, timeout: 300000 });
export const orderYandexReport = (data) => api.post('/yandex/reports', data, { timeout: 90000 });
export const getYandexReport = (id) => api.get(`/yandex/reports/${id}`, { timeout: 90000 });
export const getYandexBatch = () => api.get('/yandex/batch', { timeout: 120000 });
export const scanYandexBatch = (data) => api.post('/yandex/batch/scan', data, { timeout: 90000 });
export const runYandexBatch = () => api.post('/yandex/batch/print', null, { timeout: 600000 });
export const getYandexRuns = () => api.get('/yandex/batch/runs');
export const getYandexRun = (id) => api.get(`/yandex/batch/runs/${id}`);
export const reportYandexNotFound = (id) =>
    api.post(`/yandex/batch/orders/${id}/not-found`, null, { timeout: 90000 });
export const confirmYandexOrder = (id) =>
    api.post(`/yandex/batch/orders/${id}/confirm`, null, { timeout: 90000 });
