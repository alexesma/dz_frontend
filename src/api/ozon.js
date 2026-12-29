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
export const getOzonStockConfig = () => api.get('/ozon/stock/config');
export const getOzonStockSources = () => api.get('/ozon/stock/sources');
export const setOzonStockConfig = (data) => api.put('/ozon/stock/config', data);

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
export const getOzonBatch = () => api.get('/customer-orders/assembly/ozon-batch');
// data: { code } со сканера или { autopart_id } по кнопке «Собрано».
export const scanOzonBatch = (data) =>
    api.post('/customer-orders/assembly/ozon-batch/scan', data);
export const getOzonBatchLabel = (number) => blobErrors(
    api.get(`/customer-orders/assembly/ozon-batch/${encodeURIComponent(number)}/label`, {
        responseType: 'blob',
    }),
);
export const runOzonBatch = () =>
    api.post('/customer-orders/assembly/ozon-batch/run', null, { timeout: 600000 });
export const getOzonRuns = () => api.get('/customer-orders/assembly/ozon-batch/runs');
export const getOzonRun = (id) => api.get(`/customer-orders/assembly/ozon-batch/runs/${id}`);
export const reportOzonNotFound = (number, data) => api.post(
    `/customer-orders/assembly/ozon-batch/${encodeURIComponent(number)}/not-found`,
    data, { timeout: 60000 },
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
export const getOzonPostingMoney = (number) => api.get(`/ozon/fbs/${encodeURIComponent(number)}/money`);
export const getOzonOrderMoney = (params) => api.get('/ozon/money/orders', { params });
export const getOzonStockDonor = (autopartId) => api.get('/ozon/stock-donor', { params: { autopart_id: autopartId } });
export const saveLocalOzonPrice = (data) => api.put('/ozon/prices/local', data);
export const getOzonAutoPrices = () => api.get('/ozon/prices/auto');
export const setOzonAutoPrices = (data) => api.put('/ozon/prices/auto', data);
export const runOzonAutoPrices = () => api.post('/ozon/prices/auto/run', null, { timeout: 180000 });
export const importCurrentOzonPrices = () => api.post('/ozon/prices/import-current', null, { timeout: 60000 });
export const getOzonPricesExcel = () => blobErrors(
    api.get('/ozon/prices/excel', { responseType: 'blob', timeout: 60000 }),
);
export const importOzonPricesExcel = (file) => {
    const data = new FormData();
    data.append('file', file);
    return api.post('/ozon/prices/excel', data, { timeout: 60000 });
};
export const getOzonPriceSources = () => api.get('/ozon/prices/sources');
export const previewOzonPrices = (data) => api.post('/ozon/prices/preview', data, { timeout: 60000 });
export const publishOzonPrices = (data) => api.post('/ozon/prices/publish', data, { timeout: 60000 });
export const getOzonCancelReasons = () => api.get('/ozon/cancel-reasons');
export const cancelOzonPosting = (number, data) =>
    api.post(`/ozon/fbs/${encodeURIComponent(number)}/cancel`, data, { timeout: 60000 });
export const getOzonRealization = (params) =>
    api.get('/ozon/reports/realization', { params, timeout: 60000 });
export const getOzonTurnover = (offset) =>
    api.get('/ozon/reports/turnover', { params: { offset }, timeout: 60000 });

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
export const getOzonDeliveryMethods = (params) => api.get('/ozon/delivery-methods', { params, timeout: 60000 });
export const getOzonLabels = (numbers) => blobErrors(
    api.get('/ozon/labels', {
        responseType: 'blob', params: { numbers }, paramsSerializer: { indexes: null },
    }),
);

export const createOzonReport = (data) => api.post('/ozon/reports/create', data, { timeout: 60000 });
export const getOzonReportFiles = () => api.get('/ozon/reports/files', { timeout: 60000 });
export const getOzonRfbsReturns = (params) => api.get('/ozon/rfbs-returns', { params, timeout: 60000 });
export const getOzonRfbsReturn = (id) => api.get(`/ozon/rfbs-returns/${encodeURIComponent(id)}`);
export const ozonRfbsAction = (id, data) =>
    api.post(`/ozon/rfbs-returns/${encodeURIComponent(id)}/action`, data);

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

export const getOzonFbo = (path, params) => api.get(`/ozon/fbo/${path}`, { params, timeout: 60000 });
export const postOzonFbo = (path, data) => api.post(`/ozon/fbo/${path}`, data, { timeout: 60000 });

export const getOzonPayoutAccounts = () => api.get('/ozon/payout/bank-accounts');
export const previewOzonPayoutPlan = (period, data) =>
    api.post(`/ozon/payout/${encodeURIComponent(period)}/plan`, data);
export const applyOzonPayoutPlan = (period, data) =>
    api.post(`/ozon/payout/${encodeURIComponent(period)}/apply`, data);
export const downloadOzonPayouts = (period, bankAccountId) => blobErrors(
    api.get(`/ozon/payout/${encodeURIComponent(period)}/bank-export`, {
        responseType: 'blob', params: { bank_account_id: bankAccountId },
    }),
);

export const listOzonRealizationNumbers = (params) =>
    api.get('/ozon/reports/realization/numbers', { params, timeout: 60000 });
export const requestOzonRealizationFile = (data) =>
    api.post('/ozon/reports/realization/files', data, { timeout: 60000 });
export const getOzonReportFile = (code) =>
    api.get(`/ozon/reports/files/${encodeURIComponent(code)}`, { timeout: 60000 });

export const clearChangedOzonPayout = (period, index, transactionId) =>
    api.delete(`/ozon/payout/${encodeURIComponent(period)}/${index}/match`, {
        params: { transaction_id: transactionId },
    });

export const getOzonPhotos = (offer) => api.get(`/ozon/photos/${encodeURIComponent(offer)}`);


export const renameOzonWarehouse = (id, name) =>
    api.post(`/ozon/warehouses/${encodeURIComponent(id)}/rename`, { name }, { timeout: 60000 });
export const getOzonWarehouseOperation = (operationId) =>
    api.get('/ozon/warehouses/operation-status', { params: { operation_id: operationId } });
