import api from '../api';

export const listTrips = (params = {}) => api.get('/trips', { params });
export const getTrip = (id) => api.get(`/trips/${id}`);
export const createTrip = (data) => api.post('/trips', data);
export const addTripShipments = (id, shipmentIds) =>
    api.post(`/trips/${id}/shipments`, { shipment_ids: shipmentIds });
export const scanTripPackage = (id, barcode) =>
    api.post(`/trips/${id}/scan`, { barcode });
export const closeTripLoading = (id, note) =>
    api.post(`/trips/${id}/close-loading`, { note: note || null });
export const departTrip = (id) => api.post(`/trips/${id}/depart`);
export const handOverTripPackages = (id, data) =>
    api.post(`/trips/${id}/hand-over`, data);
export const changeTripTransport = (id, data) =>
    api.put(`/trips/${id}/transport`, data);
export const getTripEtrnPrefill = (id, customerId) =>
    api.get(`/trips/${id}/etrn-prefill/${customerId}`);
export const createTripEtrn = (id, weights = {}) =>
    api.post(`/trips/${id}/etrn`, { weights });
export const reissueTripEtrn = (waybillId) =>
    api.post(`/trips/etrn/${waybillId}/reissue`);
