import api from '../api';

// Ответ-ошибка при responseType 'blob' приходит Blob'ом: разбираем его, чтобы показать причину.
const blobErrors = (request) => request.catch(async (error) => {
    if (error.response?.data instanceof Blob) {
        try {
            error.response.data = JSON.parse(await error.response.data.text());
        } catch {
            // оставляем как есть
        }
    }
    throw error;
});

export const getOzonStatus = () => api.get('/ozon/status');
export const checkOzonAccess = () => api.post('/ozon/check');
export const getOzonRecords = (dataset, params) => api.get(`/ozon/records/${dataset}`, { params });
export const syncOzonRecords = (dataset, period) =>
    api.post(`/ozon/sync/${dataset}`, period, { timeout: 180000 });
export const getOzonFinance = (day) => api.get(`/ozon/finance/${day}`);
export const changeOzonStock = (data) => api.post('/ozon/stock', data);

export const autoMapOzonOffers = (data = {}) => api.post('/ozon/offers-auto-map', data);
export const getOzonSetup = (q) => api.get('/ozon/setup', { params: { q } });
export const mapOzonOffer = (offer, data) => api.put(`/ozon/offers/${encodeURIComponent(offer)}`, data);
export const ozonPostingAction = (number, action, data) =>
    api.post(`/ozon/fbs/${encodeURIComponent(number)}/${action}`, data, { timeout: 115000 });
export const getOzonLabel = (number, boxId) => blobErrors(
    api.get(`/ozon/fbs/${encodeURIComponent(number)}/label`, {
        responseType: 'blob', params: { box_id: boxId },
    }),
);
export const createOzonReturn = (number) =>
    api.post(`/ozon/returns/${encodeURIComponent(number)}/draft`);
export const matchOzonPayout = (period, index, data) =>
    api.post(`/ozon/payout/${encodeURIComponent(period)}/${index}/match`, data);

export const getOzonPayoutCandidates = (period, index, payerInn) =>
    api.get(`/ozon/payout/${encodeURIComponent(period)}/${index}/candidates`, {
        params: { payer_inn: payerInn },
    });

export const getOzonCarriageDocument = (key) => blobErrors(
    api.get(`/ozon/carriages/${encodeURIComponent(key)}/document`, { responseType: 'blob' }),
);

export const findOzonTypes = (q) => api.get('/ozon/catalog/types', { params: { q } });
export const getOzonAttributes = (categoryId, typeId) =>
    api.get('/ozon/catalog/attributes', { params: { category_id: categoryId, type_id: typeId } });
export const getOzonAttributeValues = (categoryId, typeId, attributeId, q) =>
    api.get('/ozon/catalog/values', {
        params: { category_id: categoryId, type_id: typeId, attribute_id: attributeId, q },
    });
export const getOzonProductDraft = (autopartId) => api.get(`/ozon/products/draft/${autopartId}`);
export const createOzonProduct = (data) => api.post('/ozon/products/create', data);
export const getOzonImportStatus = (taskId) => api.get(`/ozon/products/import/${taskId}`);

export const getOzonOfferSuggestions = (offerId) =>
    api.get('/ozon/offer-suggestions', { params: { offer_id: offerId } });

export const createOzonOfferCard = (data) => api.post('/ozon/offer-cards', data, { timeout: 60000 });
export const saveOzonKit = (autopartId, data) => api.put(`/ozon/kits/${autopartId}`, data);

export const getOzonLegalEntity = () => api.get('/ozon/legal-entity');
export const saveOzonLegalEntity = (data) => api.put('/ozon/legal-entity', data);

export const getOzonPrices = (offerIds) =>
    api.get('/ozon/prices', { params: { offer_ids: offerIds }, paramsSerializer: { indexes: null } });
export const setOzonPrice = (data) => api.post('/ozon/prices', data);
export const getOzonCancelReasons = () => api.get('/ozon/cancel-reasons');
export const cancelOzonPosting = (number, data) =>
    api.post(`/ozon/fbs/${encodeURIComponent(number)}/cancel`, data, { timeout: 60000 });
export const getOzonTransactions = (params) =>
    api.get('/ozon/reports/transactions', { params, timeout: 60000 });
export const getOzonRealization = (params) =>
    api.get('/ozon/reports/realization', { params, timeout: 60000 });
export const getOzonTurnover = () => api.get('/ozon/reports/turnover', { timeout: 60000 });

export const archiveOzonProduct = (offer, archive) =>
    api.post(`/ozon/products/${encodeURIComponent(offer)}/archive`, { archive });
export const sendOzonPhotos = (offer) =>
    api.post(`/ozon/photos/${encodeURIComponent(offer)}`, null, { timeout: 60000 });
export const getOzonSupplies = () => api.get('/ozon/supplies', { timeout: 60000 });
export const getOzonActions = () => api.get('/ozon/actions', { timeout: 60000 });
export const getOzonActionProducts = (id, candidates) =>
    api.get(`/ozon/actions/${id}/products`, { params: { candidates }, timeout: 60000 });
export const activateOzonAction = (id, data) => api.post(`/ozon/actions/${id}/activate`, data);
export const deactivateOzonAction = (id, data) => api.post(`/ozon/actions/${id}/deactivate`, data);

export const getOzonContentRating = () => api.get('/ozon/content-rating', { timeout: 60000 });
export const updateOzonContent = (offer, data) =>
    api.post(`/ozon/content/${encodeURIComponent(offer)}`, data);
export const generateOzonBarcode = (offer) =>
    api.post(`/ozon/barcodes/${encodeURIComponent(offer)}`);
export const getOzonSellerRating = () => api.get('/ozon/seller-rating', { timeout: 60000 });
export const getOzonDeliveryMethods = () => api.get('/ozon/delivery-methods', { timeout: 60000 });
export const getOzonLabels = (numbers) => blobErrors(
    api.get('/ozon/labels', {
        responseType: 'blob', params: { numbers }, paramsSerializer: { indexes: null },
    }),
);

export const createOzonReport = (data) => api.post('/ozon/reports/create', data, { timeout: 60000 });
export const getOzonReportFiles = () => api.get('/ozon/reports/files', { timeout: 60000 });
export const getOzonRfbsReturns = () => api.get('/ozon/rfbs-returns', { timeout: 60000 });
export const ozonRfbsAction = (id, action, data) =>
    api.post(`/ozon/rfbs-returns/${id}/${action}`, data);

export const getOzonPremium = (section) => api.get(`/ozon/${section}`, { timeout: 60000 });
export const getOzonChatHistory = (id) =>
    api.get(`/ozon/chats/${encodeURIComponent(id)}/history`, { timeout: 60000 });
export const sendOzonText = (section, id, data) =>
    api.post(`/ozon/${section}/${encodeURIComponent(id)}/${section === 'chats' ? 'send' : 'answer'}`, data);
export const openOzonArbitration = (numbers) => api.post('/ozon/arbitration', { numbers });

export const getOzonRaw = (section, params) =>
    api.get(`/ozon/${section}`, { params, timeout: 60000 });
export const decideOzon = (section, id, decision, data) =>
    api.post(`/ozon/${section}/${id}/${decision}`, data);

export const getOzonKit = (autopartId) => api.get(`/ozon/kits/${autopartId}`);
export const deleteOzonKit = (autopartId) => api.delete(`/ozon/kits/${autopartId}`);
