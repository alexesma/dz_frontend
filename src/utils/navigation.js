// Единый список разделов: из него строятся и боковое меню, и поиск по нему.
// Новую страницу достаточно добавить сюда.
//
// roles  — кому показывать (по умолчанию всем вошедшим);
// hidden — в меню нет, но находится поиском;
// parent — какой пункт меню подсветить для скрытой страницы.

const ADMIN = ['admin'];

const page = (path, title, keywords = '', extra = {}) => ({ path, title, keywords, ...extra });
const adminPage = (path, title, keywords, extra = {}) => page(path, title, keywords, {
    roles: ADMIN,
    ...extra,
});

export const PINNED_PAGES = [
    page('/', 'Главная', 'dashboard дашборд сводка показатели статистика', { icon: 'home' }),
    page(
        '/autoparts/offers',
        'Поиск по артикулу',
        'прайсы по артикулу oem номер детали запчасть предложения цены остатки поставщики',
        { icon: 'search' }
    ),
    page('/inbox', 'Входящие письма', 'почта email вложения прайсы заказы', { icon: 'mail' }),
];

export const SECTIONS = [
    {
        key: 'sales',
        title: 'Продажи',
        icon: 'sales',
        items: [
            page('/customer-orders', 'Заказы клиентов', 'продажи покупатели parts soft сайт dragonzap'),
            page('/customer-orders/stock', 'Сборка заказов', 'комплектация заказов клиентов резерв наличие выдача отгрузка'),
            page('/warehouse/shipments', 'Отгрузки', 'накладные на отгрузку реализация выдача отправка клиенту'),
            page('/trips', 'Рейсы', 'доставка погрузка коробки водитель машина этрн перевозка'),
            page('/warehouse/returns', 'Возвраты', 'возврат клиент поставщик'),
            page('/reclamations', 'Рекламации', 'претензия брак', { roles: ['admin', 'reclamation'] }),
            page('/customers', 'Клиенты', 'покупатели контрагенты опт розница инн реквизиты объединение'),
            adminPage('/admin/customer-pricelists', 'Прайсы клиентов', 'прайс-лист рассылка фильтры наценка публикация'),
            adminPage('/admin/order-windows', 'Окна заказов', 'расписание время оптовые клиенты'),
            page('/customer-orders/stock/scan', 'Сборка сканером', 'скан штрихкод комплектация', {
                hidden: true, parent: '/customer-orders/stock',
            }),
            page('/customer-orders/stock/ozon', 'Сборка Ozon', 'озон скан лист этикетки', {
                hidden: true, parent: '/customer-orders/stock',
            }),
            adminPage('/customer-orders/stock/yandex', 'Сборка Яндекс', 'яндекс маркет скан лист этикетки', {
                hidden: true, parent: '/yandex',
            }),
            adminPage('/customer-orders/stock/wb', 'Сборка WB', 'wildberries вб скан лист стикеры маркировка', {
                hidden: true, parent: '/wildberries',
            }),
            page('/warehouse/shipments/shortages', 'Нехватка по отгрузкам', 'дефицит не хватает', {
                hidden: true, parent: '/warehouse/shipments',
            }),
            page('/customers/create', 'Новый клиент', 'создать добавить покупателя', {
                hidden: true, parent: '/customers',
            }),
        ],
    },
    {
        key: 'purchases',
        title: 'Закупки',
        icon: 'purchases',
        items: [
            page('/restock', 'Формирование заказов', 'пополнение закупка предложение поставщик'),
            page('/orders', 'Заказы поставщикам', 'закупка отправка заказ'),
            page('/customer-orders/suppliers', 'Под заказы клиентов', 'клиентские заказы поставщикам распределение закупка'),
            page('/customer-orders/receipts', 'Поступления', 'поступления от поставщиков приемка приход накладная поставка'),
            page('/orders/tracking', 'Отслеживание заказов', 'трек доставка статус'),
            page('/orders/inventory-control', 'Контроль запасов', 'остатки дефицит склад пополнение'),
            page('/providers', 'Поставщики', 'контрагенты прайсы закупки инн реквизиты объединение'),
            page('/substitutions', 'Подмены', 'замена клиент поставщик'),
            {
                key: 'autopurchase',
                title: 'Автозаказ',
                items: [
                    page('/orders/autopurchase', 'Автозаказ', 'автоматическая закупка обработка'),
                    page('/orders/autopurchase-top', 'Топ для автозаказа', 'рейтинг продажи закупка'),
                    page('/orders/exceptions', 'Исключения', 'очередь исключений ошибки автозаказ проверка'),
                ],
            },
            page('/providers/create', 'Новый поставщик', 'создать добавить', {
                hidden: true, parent: '/providers',
            }),
            page('/substitutions/create', 'Новая подмена', 'создать добавить замену', {
                hidden: true, parent: '/substitutions',
            }),
        ],
    },
    {
        key: 'goods',
        title: 'Товары',
        icon: 'goods',
        items: [
            page('/autoparts/nomenclature', 'Номенклатура', 'товар карточка артикул oem фото описание parts soft'),
            page('/autoparts/price-history', 'История цен', 'график цен динамика прайс аналитика'),
            page('/autoparts/turnover', 'Оборачиваемость', 'оборачиваемость и цена оборот топ продажи остаток закупка'),
            page('/watchlist', 'Отслеживаемые позиции', 'наблюдение мониторинг артикул'),
            page('/autoparts/crosses', 'Кроссы', 'аналоги замены соответствия артикул'),
            page('/autoparts/certificates', 'Сертификаты', 'еас декларация соответствие фгис документ'),
            page('/autoparts/regulatory', 'Реквизиты прайса', 'тн вэд окпд честный знак сертификат маркировка масло'),
            page('/autoparts/labels', 'Этикетки', 'печать этикеток штрихкод наклейка barcode'),
        ],
    },
    {
        key: 'warehouse',
        title: 'Склад',
        icon: 'warehouse',
        items: [
            page('/warehouse/overview', 'Остатки', 'остатки на складе обзор наличие запасы количество'),
            page('/warehouse/movements', 'Движения товаров', 'история приход расход перемещение'),
            page('/warehouse/storage', 'Ячейки', 'склады и ячейки места хранения адрес стеллаж'),
            page('/warehouse/inventory', 'Инвентаризация', 'пересчет остатки ревизия'),
            page('/warehouse/transfer', 'Перемещение', 'между складами ячейками перенос'),
            page('/warehouse/stock-documents', 'Списание и оприходование', 'приход расход корректировка'),
            page('/warehouse/reserves', 'Резервы', 'бронь заказ наличие'),
            page('/warehouse/lots', 'Партии и ГТД', 'таможня декларация страна происхождения'),
            page('/warehouse/gtd-report', 'Отчёт по ГТД', 'декларация таможня страна происхождения партии'),
            page('/warehouse/marking', 'Маркировка', 'честный знак киз код data matrix гис мт масло'),
            {
                key: 'scanner',
                title: 'Сканер',
                items: [
                    page('/warehouse/receiving-scan', 'Приёмка сканером', 'штрихкод поступление размещение'),
                    page('/warehouse/inventory-scan', 'Инвентаризация сканером', 'штрихкод пересчет'),
                ],
            },
            {
                key: 'production',
                title: 'Выпуск DragonZap',
                items: [
                    page('/warehouse/production-groups', 'Группы выпуска', 'dragonzap производство комплект сборка'),
                    page('/warehouse/production-waves', 'Волны выпуска', 'dragonzap производство план'),
                ],
            },
        ],
    },
    {
        key: 'documents',
        title: 'Документы',
        icon: 'documents',
        items: [
            page('/documents/incoming', 'Входящие документы', 'упд накладная эдо получение'),
            page('/documents/outgoing', 'Реализации и черновики', 'исходящие упд накладная эдо отправка'),
            page('/documents/corrections', 'КСФ поставщиков', 'корректировка укд поставщик'),
            page('/documents/shipment-corrections', 'Корректировки реализаций', 'укд клиент'),
            adminPage('/documents/diadoc', 'Диадок', 'эдо контур упд'),
            adminPage('/documents/1c', 'Обмен с 1С', 'интеграция выгрузка загрузка синхронизация унф 1c'),
            page('/documents/1c/workspace', 'Рабочее место 1С', 'унф веб клиент бухгалтерия 1c'),
        ],
    },
    {
        key: 'money',
        title: 'Деньги',
        icon: 'money',
        items: [
            page('/finance', 'Финансы', 'счета оплаты долги задолженность банк выписки расходы депозиты прибыль'),
            adminPage('/finance/barter', 'Взаиморасчёты Автек', 'бартер сверка взаимозачет'),
            page('/warehouse/profit-report', 'Валовая прибыль', 'маржа рентабельность отчет'),
            page('/orders/customer-order-period-report', 'Отчёт по заказам', 'период аналитика продажи клиенты'),
        ],
    },
    {
        key: 'markets',
        title: 'Площадки',
        icon: 'markets',
        items: [
            adminPage('/ozon', 'Ozon', 'ozon seller озон маркетплейс остатки возвраты начисления'),
            adminPage('/yandex', 'Яндекс Маркет', 'yandex маркетплейс заказы fbs dbs ярлыки отгрузки'),
            adminPage('/wildberries', 'Wildberries', 'вайлдберриз wb вб маркетплейс заказы стикеры поставки'),
            adminPage('/zzap', 'ZZap', 'ззап розница заказы'),
            adminPage('/emex', 'Emex', 'emex supplier эмекс заказы прайс инвойсы'),
            adminPage('/api-services', 'API поставщиков', 'api сервисы tiss тисс froza фроза all4car forum-auto форум авто ivers иверс интеграции'),
        ],
    },
    {
        key: 'settings',
        title: 'Настройки',
        icon: 'settings',
        items: [
            adminPage('/admin/users', 'Пользователи', 'сотрудники роли доступ админ'),
            adminPage('/admin/settings', 'Общие настройки', 'параметры система интеграции админ'),
            adminPage('/admin/monitor', 'Мониторинг', 'задания ошибки журнал здоровье relay'),
            adminPage('/admin/email-accounts', 'Почты', 'email smtp imap relay аккаунты ящики'),
            adminPage('/admin/email-log', 'Журнал писем', 'письма отправка ошибки повтор почта'),
            adminPage('/admin/printers', 'Принтеры', 'печать windows relay сотрудники'),
            adminPage('/admin/print-forms', 'Печатные формы', 'этикетки шаблоны макеты'),
            adminPage('/admin/price-control', 'Контроль цен', 'прайс отклонения скачки проверка'),
            adminPage('/admin/partssoft-prices', 'Прайсы Parts-Soft', 'партс софт прайс поставщик соответствие'),
            adminPage('/admin/brands', 'Бренды', 'марки производители синонимы'),
            adminPage('/admin/countries', 'Страны', 'справочник оксм код страны происхождения'),
            adminPage('/admin/honest-sign-categories', 'Категории ЧЗ', 'честный знак товарные группы маркировка'),
            adminPage('/admin/order-status-mappings', 'Статусы заказов', 'сопоставление состояния parts soft'),
        ],
    },
    {
        key: 'service',
        title: 'Служебное',
        icon: 'service',
        items: [
            page('/autoparts/invalid-crosses', 'Неверные кроссы', 'ошибочные аналоги исключения'),
            page('/warehouse/scanner-test', 'Проверка сканера', 'настройка раскладка штрихкод'),
            adminPage('/warehouse/scan-log', 'Журнал сканов', 'сканер история штрихкод'),
            page('/process-architecture', 'Карта процессов', 'схема интеграции архитектура обмен'),
        ],
    },
];

const allowed = (item, role) => !item.roles || item.roles.includes(role);

// Разделы, доступные роли: без чужих пунктов и без опустевших групп.
export const sectionsForRole = (role) => {
    const filterItems = (items) => items.reduce((result, item) => {
        if (item.items) {
            const nested = filterItems(item.items);
            if (nested.length) result.push({ ...item, items: nested });
        } else if (allowed(item, role)) {
            result.push(item);
        }
        return result;
    }, []);
    return SECTIONS
        .map((section) => ({ ...section, items: filterItems(section.items) }))
        .filter((section) => section.items.some((item) => !item.hidden));
};

// Все доступные страницы плоским списком, с названием раздела.
export const pagesForRole = (role) => {
    const flatten = (items, section, sectionKey) => items.flatMap((item) => (
        item.items
            ? flatten(item.items, section, sectionKey)
            : [{ ...item, section, sectionKey }]
    ));
    return [
        ...PINNED_PAGES.filter((item) => allowed(item, role))
            .map((item) => ({ ...item, section: '', sectionKey: null })),
        ...sectionsForRole(role)
            .flatMap((section) => flatten(section.items, section.title, section.key)),
    ];
};

// Какой пункт подсветить: самый длинный путь, с которого начинается адрес.
export const activePage = (pages, pathname) => {
    const normalized = pathname.startsWith('/provider-configs') ? '/providers' : pathname;
    const match = pages
        .filter((item) => (item.path === '/'
            ? normalized === '/'
            : normalized === item.path || normalized.startsWith(`${item.path}/`)))
        .sort((a, b) => b.path.length - a.path.length)[0];
    if (!match?.parent) return match || null;
    return pages.find((item) => item.path === match.parent) || match;
};
