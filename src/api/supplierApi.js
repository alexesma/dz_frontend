import api from '../api';

const root = '/services/suppliers';
const slow = { timeout: 120000 };

export const SUPPLIER_APIS = {
    froza: {
        title: 'Froza', secret: 'Пароль',
        hint: 'Логин и пароль вашего кабинета на froza.ru.',
    },
    all4car: {
        title: 'All4car', secret: 'Код доступа',
        hint: 'Ваш логин на all4car.ru и код доступа к веб-сервисам. Код выдаёт поставщик: '
            + 'office@all4car.ru, тема «WEB сервис». Сервис All4car работает без шифрования (http).',
    },
    forum_auto: {
        title: 'Forum-Auto', secret: 'Пароль API',
        hint: 'Логин и пароль от веб-сервиса Форум-Авто: их выдают при подключении к API.',
        names: ['forumauto', 'форумавто'],
        note: ' Корзины на сайте Форум-Авто нет: заказ создаётся сразу. В списке ниже только '
            + 'действующие заказы, выданные и отменённые сервис не отдаёт.',
    },
    ivers: {
        title: 'Ivers', secret: 'Пароль',
        hint: 'Код клиента и пароль от кабинета order.ivers.ru.',
        names: ['ivers', 'иверс'],
        note: ' Заказ оформляется сразу, с оплатой и получением по умолчанию из кабинета Иверса. '
            + 'Другие позиции вашей корзины на сайте не затрагиваются.',
    },
};

export const getSupplierApiStatus = (service) => api.get(`${root}/${service}/status`);
export const saveSupplierApiCredentials = (service, login, password) => (
    api.put(`${root}/${service}/credentials`, { login, password }, slow));
export const saveSupplierApiProvider = (service, provider_id) => (
    api.put(`${root}/${service}/settings`, { provider_id }));
export const getSupplierApiProviders = () => api.get(`${root}/providers`);
export const getSupplierApiSearch = (service, oem) => (
    api.get(`${root}/${service}/search`, { params: { oem }, ...slow }));
export const getSupplierApiOrders = (service, days) => (
    api.get(`${root}/${service}/orders`, { params: { days }, ...slow }));
