import api from '../api.js';

export const getAutopartOffers = (oem, partial = false) =>
    api.get('/autoparts/offers/', { params: { oem, partial } });

// Наличие в нашем прайсе по списку OEM (для сайтовых, непроверенных кроссов)
export const getOwnStockByOems = (oems) =>
    api.post('/autoparts/own-stock/by-oems/', { oems });

export const getAutopartLookupByOem = (oem, limit = 50) =>
    api.get('/autoparts/lookup/', { params: { oem, limit } });

export const searchAutopartsByOem = (q, limit = 50) =>
    api.get('/autoparts/search/', { params: { q, limit } });

export const getDragonzapOffers = (oem, makeName, withoutCross = true) =>
    api.get('/order/get_offers_by_oem_and_make_name', {
        params: { oem, make_name: makeName, without_cross: withoutCross },
        timeout: 300000,
    });

export const getDragonzapBrands = (oem) =>
    api.get('/order/get_brands_by_oem', {
        params: { oem },
        timeout: 120000,
    });

export const sendDragonzapOrder = (items, customerId, orderComment = null) =>
    api.post('/order/send_api', items, {
        params: { customer_id: customerId, order_comment: orderComment },
    });

export const clearDragonzapBasket = () =>
    api.post('/order/dragonzap/basket/clear');

// ── Nomenclature catalog ─────────────────────────────────────────────────────

export const getCatalog = (params = {}) =>
    api.get('/autoparts/catalog/', { params });

// Наличие позиции и её аналогов: у нас и у поставщиков, одним запросом.
// Прежде, чтобы понять, есть ли замена, приходилось открывать карточку
// каждого аналога по очереди.
export const getAutopartAvailability = (autopartId) =>
    api.get(`/autoparts/${autopartId}/availability/`);

export const getAutopartDetail = (id) =>
    api.get(`/autoparts/${id}/detail/`);

// Сводка спроса: наши заказы + движение остатка у поставщиков.
// Считается ночной задачей — тут только чтение готовой строки.
export const getAutopartTurnoverSummary = (autopartId) =>
    api.get(`/autoparts/${autopartId}/turnover-summary/`);

export const getTurnoverReport = (params = {}) =>
    api.get('/autoparts/turnover-report/', { params });

export const refreshTurnoverReport = () =>
    api.post('/autoparts/turnover-report/refresh/');

export const updateAutopart = (id, data) =>
    api.patch(`/autoparts/${id}/update/`, data);

export const createAutopartCatalog = (data) =>
    api.post('/autoparts/', data);

export const uploadAutopartPhoto = (id, file) => {
    const data = new FormData();
    data.append('file', file);
    return api.post(`/autoparts/${id}/photos/`, data);
};

export const replaceAutopartPhoto = (id, photoId, file) => {
    const data = new FormData();
    data.append('file', file);
    return api.put(`/autoparts/${id}/photos/${photoId}`, data);
};

export const deleteAutopartPhoto = (id, photoId) =>
    api.delete(`/autoparts/${id}/photos/${photoId}`);

// Cross-numbers
export const getAutopartCrosses = (id) =>
    api.get(`/autoparts/${id}/crosses/`);

export const addAutopartCross = (id, data) =>
    api.post(`/autoparts/${id}/crosses/`, data);

export const deleteAutopartCross = (crossId) =>
    api.delete(`/autoparts/crosses/${crossId}`);

export const getAutopartInvalidCrosses = (id) =>
    api.get(`/autoparts/${id}/invalid-crosses/`);

export const addAutopartInvalidCross = (id, data) =>
    api.post(`/autoparts/${id}/invalid-crosses/`, data);

// Storage locations list
export const getStorageLocations = () =>
    api.get('/autoparts/storage-locations/');

// Categories (global list)
export const getCategories = () =>
    api.get('/categories/');

// ── Честный знак ─────────────────────────────────────────────────────────────

export const getHonestSignCategories = () =>
    api.get('/honest-sign-categories/');

export const createHonestSignCategory = (data) =>
    api.post('/honest-sign-categories/', data);

export const updateHonestSignCategory = (categoryId, data) =>
    api.patch(`/honest-sign-categories/${categoryId}/`, data);

export const deleteHonestSignCategory = (categoryId) =>
    api.delete(`/honest-sign-categories/${categoryId}/`);

export const assignHonestSignCategories = (autopartId, categoryIds) =>
    api.post(`/autoparts/${autopartId}/honest-sign-categories/`, categoryIds);

// ── Применимость ─────────────────────────────────────────────────────────────

export const getApplicabilityNodes = (parentId = null) =>
    api.get('/applicability-nodes/', { params: parentId !== null ? { parent_id: parentId } : {} });

export const getAllApplicabilityNodes = () =>
    api.get('/applicability-nodes/all/');

export const createApplicabilityNode = (data) =>
    api.post('/applicability-nodes/', data);

export const assignApplicabilityNodes = (autopartId, nodeIds) =>
    api.post(`/autoparts/${autopartId}/applicability-nodes/`, nodeIds);

// Фото и названия каталога по парам (бренд, артикул) — для ярлычков «фото детали»
export const lookupPartPhotos = (items, site = false) =>
    api.post('/autoparts/photos/lookup/', { items, site }, { timeout: 60000 });

// Флаги «топ-рекомендация» / «рыночная возможность» пачкой — значок виден без наведения
export const getTurnoverFlags = (ids) =>
    api.post('/autoparts/turnover-flags/', { ids });

// Удаление позиции: сначала проверка, что на неё нет документов и остатков
export const checkAutopartDelete = (id) =>
    api.get(`/autoparts/${id}/delete-check/`);

export const deleteAutopart = (id) =>
    api.delete(`/autoparts/${id}/`);

// Есть ли у нас карточки для пар «бренд + артикул» из предложений сайта.
export const checkSiteOffersPresence = (items) =>
    api.post('/autoparts/site-offers/presence', { items });
