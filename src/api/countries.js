import api from '../api';

let cache = null;

/** Справочник стран ОКСМ (активные); кэш на сессию, сбрасывается при правках. */
export const getCountries = async () => {
    if (!cache) {
        cache = api.get('/countries/').then(({ data }) => (data || []).filter((c) => c.is_active)).catch((err) => {
            cache = null;
            throw err;
        });
    }
    return cache;
};

/** Полный список (с неактивными) для страницы справочника. */
export const getAllCountries = () => api.get('/countries/');

export const createCountry = (payload) => {
    cache = null;
    return api.post('/countries/', payload);
};

export const updateCountry = (id, payload) => {
    cache = null;
    return api.patch(`/countries/${id}`, payload);
};

export const deleteCountry = (id) => {
    cache = null;
    return api.delete(`/countries/${id}`);
};
