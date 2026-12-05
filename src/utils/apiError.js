// Понятное описание ошибки запроса: что не удалось, почему и какой запрос.
const STATUS_HINTS = {
    401: 'сессия истекла, войдите заново',
    403: 'нет прав на это действие',
    404: 'на сервере нет такого метода или записи (возможно, сервер ещё не обновлён)',
    409: 'конфликт состояния документа',
    413: 'файл слишком большой',
    422: 'сервер не принял данные',
    429: 'слишком много запросов, повторите позже',
    502: 'сервер временно недоступен',
    503: 'сервер временно недоступен',
    504: 'сервер не успел ответить',
};

const detailText = (detail) => {
    if (!detail) return '';
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
        return detail
            .map((item) => {
                const field = Array.isArray(item?.loc) ? item.loc.filter((p) => p !== 'body' && p !== 'query').join('.') : '';
                const text = item?.msg || (typeof item === 'string' ? item : '');
                return field ? `${field}: ${text}` : text;
            })
            .filter(Boolean)
            .join('; ');
    }
    if (typeof detail === 'object') return detail.message || detail.detail || JSON.stringify(detail);
    return String(detail);
};

export const describeApiError = (error, fallback = 'Не удалось выполнить запрос') => {
    const config = error?.config;
    const request = config
        ? `${String(config.method || 'get').toUpperCase()} ${String(config.url || '').split('?')[0]}`
        : '';
    const response = error?.response;
    let reason;
    if (response) {
        const data = response.data;
        reason = detailText(data?.detail) || (typeof data === 'string' && data.length < 200 ? data : '');
        if (!reason || reason === 'Not Found') reason = STATUS_HINTS[response.status] || reason;
        if (!reason) reason = `сервер вернул ошибку ${response.status}`;
        return `${fallback}: ${reason} [${request ? `${request} → ` : ''}${response.status}]`;
    }
    if (error?.code === 'ECONNABORTED') {
        const seconds = config?.timeout ? Math.round(config.timeout / 1000) : null;
        reason = `сервер не ответил${seconds ? ` за ${seconds} с` : ''}, возможно перегружен, повторите позже`;
    } else if (error?.code === 'ERR_NETWORK' || error?.request) {
        reason = 'нет связи с сервером';
    } else {
        reason = error?.message || 'неизвестная ошибка';
    }
    return `${fallback}: ${reason}${request ? ` [${request}]` : ''}`;
};
