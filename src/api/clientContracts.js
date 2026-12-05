import api from '../api';

export const getClientContracts = (params = {}) =>
    api.get('/client-contracts/', { params });

export const createClientContract = (payload) =>
    api.post('/client-contracts/', payload);

export const updateClientContract = (contractId, payload) =>
    api.patch(`/client-contracts/${contractId}`, payload);

export const deleteClientContract = (contractId) =>
    api.delete(`/client-contracts/${contractId}`);
