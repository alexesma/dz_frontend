import api from '../api';

export const getZzapStatus = () => api.get('/zzap/status');
export const saveZzapKey = (key) => api.put('/zzap/key', { key }, { timeout: 90000 });
export const saveZzapSettings = (data) => api.put('/zzap/settings', data);
export const syncZzap = (days) => api.post('/zzap/sync', null, { params: { days }, timeout: 300000 });
export const getZzapOrders = (params) => api.get('/zzap/orders', { params });
export const getZzapStatuses = () => api.get('/zzap/statuses', { timeout: 90000 });
export const takeZzapOrder = (code) => api.post(`/zzap/orders/${code}/take`);
export const releaseZzapOrder = (code) => api.post(`/zzap/orders/${code}/release`);
export const changeZzapStatus = (code, data) =>
    api.post(`/zzap/orders/${code}/status`, data, { timeout: 90000 });
export const linkZzapOffer = (code, autopartId) =>
    api.put(`/zzap/orders/${code}/offer`, { autopart_id: autopartId });
