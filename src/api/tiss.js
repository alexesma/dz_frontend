import api from '../api';

const root = '/services/tiss';
const slow = { timeout: 120000 };

export const getTissStatus = () => api.get(`${root}/status`);
export const saveTissKey = (api_key) => api.put(`${root}/key`, { api_key }, slow);
export const saveTissSettings = (data) => api.put(`${root}/settings`, data);
export const getTissProviders = () => api.get(`${root}/providers`);
export const getTissSearch = (oem) => api.get(`${root}/search`, { params: { oem }, ...slow });
export const getTissReferences = () => api.get(`${root}/references`, slow);
export const getTissProducts = (code) => api.get(`${root}/products`, { params: { code }, ...slow });
export const searchTissOffers = (data) => api.post(`${root}/offers`, data, slow);
export const createTissOrder = (data) => api.post(`${root}/orders`, data, slow);
export const getTissOrders = (days) => api.get(`${root}/orders`, { params: { days }, ...slow });
