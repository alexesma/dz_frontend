import { useEffect, useState } from 'react';
import {
    Alert, Button, Card, DatePicker, Form, Image, Input, InputNumber, Modal,
    Select, Space, Statistic, Table, Tabs, Tag, Typography, message,
} from 'antd';
import dayjs from 'dayjs';
import OzonKitDialog from './OzonKitDialog';
import OzonReports from './OzonReports';
import OzonLegalEntityDialog from './OzonLegalEntityDialog';
import OzonProductCard from './OzonProductCard';
import OzonProductCreate from './OzonProductCreate';
import OzonPayout from './OzonPayout';
import { OzonWorkflowActions, OzonWorkflowDialog } from './OzonWorkflow';
import {
    autoMapOzonOffers, changeOzonStock, checkOzonAccess, clearChangedOzonPayout, getOzonFinance, getOzonLabels, getOzonRecords, getOzonStatus, openOzonPdf, syncOzonRecords,
} from '../api/ozon';

const PAGE_SIZE = 25;
const TABS = [
    { key: 'fbs', label: 'Заказы FBS' },
    { key: 'carriages', label: 'Перевозки FBS' },
    { key: 'fbo', label: 'Заказы FBO' },
    { key: 'returns', label: 'Возвраты' },
    { key: 'products', label: 'Товары и остатки' },
    { key: 'warehouses', label: 'Склады' },
    { key: 'finance', label: 'Начисления' },
    { key: 'cash-flow', label: 'Движение денег' },
    { key: 'stock', label: 'Журнал остатков' },
    { key: 'reports', label: 'Отчёты Ozon' },
];
const STATUS = {
    awaiting_packaging: 'Ожидает сборки',
    awaiting_deliver: 'Ожидает отгрузки',
    delivering: 'В доставке',
    delivered: 'Доставлен',
    cancelled: 'Отменён',
    pending: 'Ожидает подтверждения',
    blocked: 'Запрос не отправлен',
    unconfirmed: 'Изменение не подтверждено',
    updated: 'Остаток обновлён',
    creating: 'Создание запрошено',
    created: 'Создан черновик',
    approving: 'Подтверждение запрошено',
    submitted: 'Подтверждение отправлено',
};
const formatTime = (value) => value && dayjs(value).format('DD.MM.YYYY HH:mm');
const issue = (error) => {
    if (typeof error.response?.data?.detail === 'string') return error.response.data.detail;
    const status = error.response?.status;
    return status
        ? `Сервер ответил ошибкой ${status}. Повторите позже или сократите период.`
        : 'Не удалось выполнить запрос. Проверьте соединение и повторите.';
};

function PostingProducts({ products, offers, onPhotos, onOpen }) {
    return <div className="ozon-lines">
        {(products || []).map((product, index) => {
            const mapped = offers?.[product.offer_id];
            const price = product.price == null ? null : formatMoney(product.price)
                + (typeof product.price !== 'object' && product.currency_code ? ` ${product.currency_code}` : '');
            return <div key={`${product.offer_id}-${index}`} className="ozon-product">
                <div className="ozon-line">
                    <a onClick={() => onOpen(product.offer_id)} title="Открыть карточку товара"><b>{product.offer_id}</b></a>
                    {mapped && <Tag color="blue" style={{ marginLeft: 6, marginInlineEnd: 0 }}>{mapped.brand} {mapped.oem}</Tag>}
                </div>
                <div className="ozon-line ozon-muted" title={product.name}>
                    <a onClick={() => onOpen(product.offer_id)}>{product.name}</a> · {product.quantity} шт.{price && ` · ${price}`}
                    {product.images?.length > 0 && <>{' · '}<a onClick={() => onPhotos(product.images)}>Фото ({product.images.length})</a></>}
                </div>
            </div>;
        })}
    </div>;
}

function Moment({ value }) {
    if (!value) return '—';
    const moment = dayjs(value);
    return <span className="ozon-lines">
        <span className="ozon-line">{moment.format('DD.MM.YYYY')}</span>
        <span className="ozon-line ozon-muted">{moment.format('HH:mm')}</span>
    </span>;
}

const amount = (value) => {
    if (value == null || value === '') return '—';
    const number = Number(value);
    return Number.isFinite(number)
        ? number.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : String(value);
};
const WIDTHS = {
    'Отправление': 150, 'Заказ': 120, 'Статус': 140, 'Создано': 100, 'Отгрузка': 100, 'Обновлено': 100,
    'DragonZap': 210, 'Автообработка': 120, 'Перевозка Ozon': 120, 'Отправлений': 100,
    'Дата и метод доставки': 220, 'Количество': 90, 'Остатки в Ozon': 190,
    'Склад': 110, 'Номер': 120, 'Период с': 100, 'Период по': 100, 'Валюта': 70,
};

function formatMoney(value) {
    if (value == null) return '—';
    if (typeof value !== 'object') return String(value);
    return [value.amount, value.currency_code || value.currency].filter((part) => part != null).join(' ');
}

const SALE_LABEL = 'Стоимость товара';
const toNumber = (value) => {
    const raw = value != null && typeof value === 'object' ? value.amount : value;
    const number = Number(raw);
    return Number.isFinite(number) ? number : 0;
};
const rub = (value) => `${value.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽`;

// Группируем начисления дня по продаже: сколько продали, сколько ушло на расходы, что получим.
function groupEntries(entries) {
    const groups = new Map();
    entries.forEach((entry) => {
        const posting = entry.posting_number;
        const key = posting || (entry.sku != null ? `sku:${entry.sku}` : 'other');
        if (!groups.has(key)) {
            groups.set(key, {
                key, posting: posting || null, sku: posting ? null : entry.sku ?? null, sale: 0, expense: 0, items: [],
                title: posting ? posting : (entry.sku != null ? `SKU ${entry.sku} (без отправления)` : 'Прочие расходы'),
            });
        }
        const group = groups.get(key);
        const amount = toNumber(entry.amount);
        if (entry.label === SALE_LABEL) group.sale += amount; else group.expense += amount;
        group.items.push({ ...entry, number: amount });
    });
    return [...groups.values()].map((group) => ({ ...group, net: group.sale + group.expense }));
}

function FinanceEntries({ day, syncedAt }) {
    const [entries, setEntries] = useState([]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        let active = true;
        setLoading(true);
        setError('');
        getOzonFinance(day).then(({ data }) => {
            if (active) setEntries(data.items);
        }).catch((err) => {
            if (active) setError(issue(err));
        }).finally(() => {
            if (active) setLoading(false);
        });
        return () => { active = false; };
    }, [day, syncedAt]);
    if (error) return <Alert showIcon type="error" message={error} />;
    const groups = groupEntries(entries);
    const sale = groups.reduce((sum, group) => sum + group.sale, 0);
    const expense = groups.reduce((sum, group) => sum + group.expense, 0);
    return <>
        <Space size="large" wrap style={{ marginBottom: 8 }}>
            <Statistic title="Продано" value={rub(sale)} />
            <Statistic title="Расходы" value={rub(expense)} />
            <Statistic title="Итого по начислениям" value={rub(sale + expense)} />
        </Space>
        <Table
            loading={loading}
            size="small"
            rowKey="key"
            tableLayout="fixed"
            dataSource={groups}
            pagination={{ pageSize: 10, hideOnSinglePage: true }}
            columns={[
                { title: 'Продажа', dataIndex: 'title', ellipsis: true,
                    render: (value, row) => row.sku != null && row.posting ? `${value} · SKU ${row.sku}` : value },
                { title: 'Продано', dataIndex: 'sale', width: 150, align: 'right', render: rub },
                { title: 'Расходы на продажу', dataIndex: 'expense', width: 190, align: 'right', render: rub },
                { title: 'Итого', dataIndex: 'net', width: 150, align: 'right',
                    render: (value) => <b style={{ color: value < 0 ? '#cf1322' : undefined }}>{rub(value)}</b> },
            ]}
            expandable={{
                expandedRowRender: (group) => <Table size="small" pagination={false} rowKey={(item, index) => index}
                    dataSource={group.items} showHeader={false}
                    columns={[
                        { dataIndex: 'label' },
                        { dataIndex: 'number', width: 150, align: 'right', render: rub },
                    ]} />,
            }}
        />
    </>;
}

function StockDialog({ offer, onClose, onSaved }) {
    const [warehouseQuery, setWarehouseQuery] = useState('');
    const [warehouses, setWarehouses] = useState([]);
    const [saving, setSaving] = useState(false);
    const [form] = Form.useForm();

    useEffect(() => {
        let active = true;
        getOzonRecords('warehouses', { q: warehouseQuery, limit: 100 }).then(({ data }) => {
            if (active) setWarehouses(data.items.filter(({ data: item }) => !item.is_archived));
        }).catch((error) => {
            if (active) message.error(issue(error));
        });
        return () => { active = false; };
    }, [warehouseQuery]);

    async function save(values) {
        setSaving(true);
        try {
            await changeOzonStock({ ...values, offer_id: offer });
            message.success('Ozon подтвердил обновление остатка.');
            onSaved();
        } catch (error) {
            message.error(issue(error));
        } finally {
            setSaving(false);
        }
    }

    return <Modal
        open
        title={`Установить остаток Ozon · ${offer}`}
        okText="Установить остаток"
        cancelText="Отмена"
        confirmLoading={saving}
        closable={!saving}
        maskClosable={!saving}
        onCancel={saving ? undefined : onClose}
        onOk={() => form.submit()}
    >
        <Alert type="warning" showIcon message="Вы устанавливаете новое количество для продажи. Ноль снимет остаток с продажи на выбранном складе." />
        <Form form={form} layout="vertical" onFinish={save} style={{ marginTop: 16 }}>
            <Form.Item name="warehouse_id" label="Склад Ozon" rules={[{ required: true }]}>
                <Select
                    showSearch
                    filterOption={false}
                    onSearch={setWarehouseQuery}
                    placeholder="Выберите склад"
                    notFoundContent="Загрузите склады на вкладке «Склады»"
                    options={warehouses.map(({ id, data }) => ({ value: id, label: `${data.name || 'Склад'} · ${id}` }))}
                />
            </Form.Item>
            <Form.Item name="stock" label="Доступно к продаже" rules={[
                { required: true, type: 'integer', min: 0, max: 2147483647 },
            ]}>
                <InputNumber min={0} max={2147483647} precision={0} />
            </Form.Item>
        </Form>
    </Modal>;
}

function columnsFor(dataset, canWrite, setOffer, offers, onPhotos, openCard, openOffer) {
    const id = { title: 'Номер', dataIndex: 'id' };
    const status = { title: 'Статус', dataIndex: 'status', render: (value) => value ? <Tag>{STATUS[value] || value}</Tag> : '—' };
    const synced = { title: 'Обновлено', dataIndex: 'synced_at', render: (value) => <Moment value={value} /> };
    if (dataset === 'fbs' || dataset === 'fbo') return [
        { ...id, title: 'Отправление' },
        { title: 'Заказ', dataIndex: ['data', 'order_number'] },
        status,
        { title: 'Товары', render: (_, { data }) => <PostingProducts
            products={data.products} offers={offers} onPhotos={onPhotos} onOpen={openOffer} /> },
        { title: 'Создано', render: (_, { data }) => <Moment value={data.in_process_at || data.created_at} /> },
        { title: 'Отгрузка', dataIndex: ['data', 'shipment_date'], render: (value) => <Moment value={value} /> },
        synced,
    ];
    if (dataset === 'carriages') return [
        { ...id, title: 'Дата и метод доставки' },
        { title: 'Перевозка Ozon', dataIndex: ['data', 'carriage_id'] },
        { title: 'Отправлений', render: (_, { data }) => data.postings?.length || 0 },
        status, synced,
    ];
    if (dataset === 'returns') return [
        id, { title: 'Отправление', dataIndex: ['data', 'posting_number'] },
        { title: 'Товар', render: (_, { data }) => data.product?.name || data.product?.offer_id },
        { title: 'Количество', dataIndex: ['data', 'product', 'quantity'] },
        status,
        { title: 'Причина', dataIndex: ['data', 'return_reason_name'] },
        { title: 'Статус изменён', dataIndex: ['data', 'status_changed_at'], render: formatTime },
        synced,
    ];
    if (dataset === 'products') return [
        { title: 'Товар', render: (_, row) => <span className="ozon-lines">
            <Button type="link" className="ozon-line" style={{ padding: 0, height: 'auto' }}
                onClick={() => openCard(row)}><b>{row.id}</b></Button>
            {row.workflow
                ? <span className="ozon-line" title={row.workflow.name}>
                    <Tag color="blue" style={{ marginInlineEnd: 4 }}>{row.workflow.brand}</Tag>
                    {row.workflow.oem} · {row.workflow.name}
                </span>
                : <span className="ozon-line"><Tag color="orange">Не сопоставлено</Tag></span>}
        </span> },
        { title: 'Остатки в Ozon', render: (_, { data }) => <span className="ozon-lines">
            {(data.stocks || []).map((stock, index) => <span key={index} className="ozon-line">
                {stock.type || stock.source || 'Схема'}: {stock.present ?? '—'} / резерв {stock.reserved ?? '—'}
            </span>)}
        </span> },
        synced,
        ...(canWrite ? [{ key: 'change', render: (_, row) => (
            <Button size="small" onClick={() => setOffer(row.id)}>Установить остаток</Button>
        ) }] : []),
    ];
    if (dataset === 'warehouses') return [
        id, { title: 'Склад Ozon', dataIndex: ['data', 'name'] }, status, synced,
    ];
    if (dataset === 'cash-flow') return [
        { title: 'Период с', dataIndex: ['data', 'date_from'], render: (value) => value && dayjs(value).format('DD.MM.YYYY') },
        { title: 'Период по', dataIndex: ['data', 'date_to'], render: (value) => value && dayjs(value).format('DD.MM.YYYY') },
        { title: 'Валюта', dataIndex: ['data', 'currency_code'] },
        { title: 'Заказы', dataIndex: ['data', 'orders_amount'], align: 'right', render: amount },
        { title: 'Возвраты', dataIndex: ['data', 'returns_amount'], align: 'right', render: amount },
        { title: 'Комиссия', dataIndex: ['data', 'commission_amount'], align: 'right', render: amount },
        { title: 'Логистика', dataIndex: ['data', 'item_delivery_and_return_amount'], align: 'right', render: amount },
        { title: 'Услуги', dataIndex: ['data', 'services_amount'], align: 'right', render: amount },
        { title: 'Выплаты', align: 'right', render: (_, { data }) => data.payments?.length
            ? data.payments.map((entry) => `${amount(entry.payment)} ${entry.currency_code || ''}`).join(', ')
            : '—' },
        { title: 'Конечный баланс', dataIndex: ['data', 'end_balance_amount'], align: 'right', render: amount },
        synced,
    ];
    if (dataset === 'finance') return [
        { ...id, title: 'Дата начислений' },
        { title: 'Записей', dataIndex: ['data', 'count'] },
        synced,
    ];
    return [
        { title: 'Артикул', dataIndex: ['data', 'offer_id'] },
        { title: 'Склад', dataIndex: ['data', 'warehouse_id'] },
        { title: 'Количество', dataIndex: ['data', 'stock'] },
        { title: 'Пользователь', dataIndex: ['data', 'user_id'] }, status, synced,
    ];
}

export default function OzonSellerPage() {
    const [configuration, setConfiguration] = useState(null);
    const [error, setError] = useState('');
    const [dataset, setDataset] = useState('fbs');
    const [period, setPeriod] = useState(null);
    const [q, setQ] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [page, setPage] = useState(1);
    const [revision, setRevision] = useState(0);
    const [result, setResult] = useState({ items: [], total: 0 });
    const [loading, setLoading] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [checking, setChecking] = useState(false);
    const [offer, setOffer] = useState(null);
    const [photos, setPhotos] = useState([]);
    const [mapping, setMapping] = useState(false);
    const [creating, setCreating] = useState(false);
    const [card, setCard] = useState(null);
    const [selected, setSelected] = useState([]);
    const [printing, setPrinting] = useState(false);
    const [entityOpen, setEntityOpen] = useState(false);
    const [workflowSelection, setWorkflowSelection] = useState(null);
    const refresh = () => setRevision((value) => value + 1);
    const configured = configuration?.configured;

    useEffect(() => {
        getOzonStatus().then(({ data }) => setConfiguration(data)).catch((err) => setError(issue(err)));
    }, []);

    useEffect(() => {
        if (!configured || dataset === 'reports') return;
        let active = true;
        setLoading(true);
        setError('');
        getOzonRecords(dataset, { q, status: statusFilter, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })
            .then(({ data }) => { if (active) setResult(data); })
            .catch((err) => { if (active) setError(issue(err)); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [configured, dataset, q, statusFilter, page, revision]);

    async function check() {
        setChecking(true);
        try {
            const { data } = await checkOzonAccess();
            const expires = formatTime(data.expires_at);
            message.success(expires ? `Подключено. Ключ действует до ${expires}.` : 'Ozon подтвердил подключение.');
        } catch (err) {
            message.error(issue(err));
        } finally {
            setChecking(false);
        }
    }

    async function sync() {
        setSyncing(true);
        try {
            const dates = period ? {
                date_from: period[0].format('YYYY-MM-DD'), date_to: period[1].format('YYYY-MM-DD'),
            } : {};
            const { data } = await syncOzonRecords(dataset, dates);
            const offers = data.offers;
            message.success(`Загружено записей: ${data.count}.${offers
                ? ` Сопоставлено с номенклатурой: ${offers.mapped}, не найдено: ${offers.unmatched.length}.`
                : ''}`);
            setPage(1);
            setRevision((value) => value + 1);
        } catch (err) {
            message.error(issue(err));
        } finally {
            setSyncing(false);
        }
    }

    async function openOffer(offerId) {
        try {
            const { data } = await getOzonRecords('products', { q: offerId, exact: true, limit: 1 });
            const row = data.items.find((item) => item.id === offerId);
            if (row) setCard(row);
            else message.info('Товара нет в загруженных товарах Ozon. Загрузите товары на вкладке «Товары и остатки».');
        } catch (err) {
            message.error(issue(err));
        }
    }

    const eligibleLabels = result.items.filter((row) => row.status === 'awaiting_deliver' && !row.workflow?.split);
    const labelNumbers = eligibleLabels.filter((row) => selected.includes(row.id)).map((row) => row.id);

    async function printLabels() {
        setPrinting(true);
        try {
            await openOzonPdf(getOzonLabels(labelNumbers), 'ozon-labels.pdf');
        } catch (err) {
            message.error(typeof err.response?.data?.detail === 'string'
                ? err.response.data.detail : 'Не удалось получить этикетки.');
        } finally {
            setPrinting(false);
        }
    }

    async function autoMap() {
        setMapping(true);
        try {
            const { data } = await autoMapOzonOffers();
            const rest = data.unmatched.length;
            message.success(`Сопоставлено: ${data.mapped}.${rest ? ` Не найдено: ${rest}.` : ''}`);
            if (rest) Modal.info({
                title: 'Не удалось сопоставить автоматически',
                content: <div style={{ maxHeight: 320, overflow: 'auto' }}>{data.unmatched.join(', ')}</div>,
            });
            refresh();
        } catch (err) {
            message.error(issue(err));
        } finally {
            setMapping(false);
        }
    }

    function changeTab(key) {
        setDataset(key);
        setResult({ items: [], total: 0 });
        setPage(1);
        setQ('');
        setStatusFilter('');
        setPeriod(null);
        setSelected([]);
        setLoading(false);
        setError('');
    }

    const order = dataset === 'fbs' || dataset === 'fbo';
    const dated = order || ['returns', 'finance', 'cash-flow'].includes(dataset);
    const actions = ['fbs', 'returns', 'products', 'carriages'].includes(dataset) ? [{
        key: 'workflow', title: 'DragonZap', render: (_, row) => <OzonWorkflowActions
            dataset={dataset} row={row} configuration={configuration} edit={setWorkflowSelection} refresh={refresh} />,
    }] : [];
    if ((dataset === 'carriages' || (configuration?.auto_fbs_requested && ['fbs', 'returns'].includes(dataset)))) {
        actions.push({
            title: 'Автообработка',
            key: 'automation',
            render: (_, row) => row.workflow_checked_at ? (
                <Space direction="vertical" size={0}>
                    <Typography.Text type={row.workflow_error ? 'warning' : 'secondary'}>
                        {row.workflow_error || 'Проверено'}
                    </Typography.Text>
                    <Typography.Text type="secondary">{formatTime(row.workflow_checked_at)}</Typography.Text>
                </Space>
            ) : '—',
        });
    }
    function clearPayout(period, index, transactionId) {
        Modal.confirm({
            title: 'Снять устаревшую связь с банковским поступлением?',
            content: 'После этого выплату можно сверить повторно. Если выписка уже загружалась в 1С, проверьте её там.',
            okText: 'Снять связь',
            cancelText: 'Отмена',
            onOk: async () => {
                try {
                    await clearChangedOzonPayout(period, index, transactionId);
                    refresh();
                } catch (err) {
                    message.error(issue(err));
                }
            },
        });
    }

    let expandable;
    if (dataset === 'cash-flow') expandable = {
        rowExpandable: (row) => row.data.payments?.length > 0 || Object.keys(row.workflow || {}).length > 0,
        expandedRowRender: (row) => <Space direction="vertical">
            <Button onClick={() => setWorkflowSelection({ type: 'payout-plan', row })}>Сверить выплаты периода</Button>
            {(row.data.payments || []).map((payment, index) => {
                const match = row.workflow?.[index];
                return <Space key={index}>
                    <span>{formatMoney({ amount: payment.payment, currency: payment.currency_code })}</span>
                    {match ? <Tag color={match.changed ? 'orange' : 'green'}>
                        {match.changed ? 'Строка отчёта изменилась' : 'Сверено'} · операция #{match.transaction_id}
                    </Tag> : <Button onClick={() => setWorkflowSelection({ type: 'payout', row, index })}>
                        Сверить с выпиской
                    </Button>}
                    {match?.changed && <Button onClick={() => clearPayout(row.id, index, match.transaction_id)}>
                        Снять связь
                    </Button>}
                </Space>;
            })}
            {Object.entries(row.workflow || {}).filter(([index]) => index >= (row.data.payments?.length || 0))
                .map(([index, match]) => <Space key={index}>
                    <Tag color="orange">Строка исчезла из отчёта · операция #{match.transaction_id}</Tag>
                    <Button onClick={() => clearPayout(row.id, index, match.transaction_id)}>Снять связь</Button>
                </Space>)}
        </Space>,
    };
    if (dataset === 'finance') expandable = {
        expandedRowRender: ({ id, synced_at }) => <FinanceEntries day={id} syncedAt={synced_at} />,
        rowExpandable: ({ data }) => data.count > 0,
    };

    return <Card
        title="Ozon Seller"
        loading={!configuration && !error}
        extra={configured && <Space>
            <Button onClick={() => setEntityOpen(true)}>Юрлицо Ozon</Button>
            <Button loading={checking} onClick={check}>Проверить подключение</Button>
        </Space>}
    >
        {error && <Alert showIcon type="error" message={error} style={{ marginBottom: 16 }} />}
        {configuration && !configured && <Alert showIcon type="info" message="Подключите Ozon Seller"
            description="Укажите OZON_CLIENT_ID и OZON_API_KEY в настройках сервера. После перезапуска здесь появится проверка подключения." />}
        {configured && <>
            {configuration.auto_sync && <Typography.Text type="secondary">
                Заказы и возвраты настроены на загрузку каждые 15 минут за последние 7 дней.
            </Typography.Text>}
            {configuration.auto_fbs_requested && <Alert showIcon
                style={{ marginTop: 12 }}
                type={configuration.auto_fbs_ready ? 'info' : 'warning'}
                message={configuration.auto_fbs_ready
                    ? 'Автообработка FBS настроена. После физической комплектации закройте коробку.'
                    : 'Для автообработки FBS включите автоимпорт и укажите контрагента и оба склада на сервере.'}
            />}
            <Tabs activeKey={dataset} onChange={changeTab} items={TABS.map((tab) => ({
                ...tab, disabled: syncing && tab.key !== dataset,
            }))} />
            {dataset === 'reports' ? <OzonReports writesEnabled={configuration.product_writes} fboWritesEnabled={configuration.fbo_writes} /> : <>
            <Space wrap style={{ marginBottom: 16 }}>
                {dated && <DatePicker.RangePicker
                    value={period}
                    onChange={setPeriod}
                    disabledDate={(value) => value.isAfter(dayjs(), 'day')}
                    placeholder={dataset === 'finance' ? ['Сегодня', 'Сегодня'] : ['Последние 7 дней', 'По сегодня']}
                />}
                {!['stock', 'carriages'].includes(dataset) && <Button type="primary" loading={syncing} onClick={sync}>Загрузить из Ozon</Button>}
                <Input.Search key={dataset} placeholder={dataset === 'products' ? 'Артикул Ozon'
                        : dataset === 'warehouses' ? 'Номер или название склада' : 'Номер записи'}
                    allowClear onSearch={(value) => { setQ(value.trim()); setPage(1); setSelected([]); }} />
                {order && <Select allowClear placeholder="Статус" value={statusFilter || undefined}
                    style={{ minWidth: 170 }}
                    options={Object.entries(STATUS).slice(0, 5).map(([value, label]) => ({ value, label }))}
                    onChange={(value) => { setStatusFilter(value || ''); setPage(1); setSelected([]); }} />}
                {dataset === 'fbs' && <Button loading={printing} disabled={loading || !labelNumbers.length || labelNumbers.length > 20}
                    title="До 20 собранных отправлений. Этикетки разделённых отправлений доступны по коробкам."
                    onClick={printLabels}>Этикетки выбранных ({labelNumbers.length})</Button>}
                {dataset === 'products' && configuration.product_writes && <Button onClick={() => setCreating(true)}>Создать товар в Ozon</Button>}
                {dataset === 'products' && <Button loading={mapping} onClick={autoMap}>Сопоставить автоматически</Button>}
                {['stock', 'carriages'].includes(dataset) && <Button onClick={() => setRevision((value) => value + 1)}>Обновить</Button>}
            </Space>
            {dataset === 'stock' && <Typography.Paragraph type="secondary">
                Здесь только наши изменения остатков в Ozon (ручные и автоматические), из Ozon он не загружается.
                Пока остатки не отправлялись, журнал пуст. Текущие остатки Ozon смотрите на вкладке «Товары и остатки».
            </Typography.Paragraph>}
            {dataset === 'finance' && <Typography.Paragraph type="secondary">
                Начисления Ozon за день по московскому времени. Разверните дату, чтобы посмотреть операции.
            </Typography.Paragraph>}
            <Table
                rowKey="id"
                loading={loading}
                dataSource={result.items}
                className="ozon-table"
                size="small"
                tableLayout="fixed"
                columns={[...columnsFor(dataset, configuration.stock_writes, setOffer, result.offers, setPhotos, setCard, openOffer), ...actions]
                    .map((column) => ({ width: WIDTHS[column.title], ...column }))}
                expandable={expandable}
                rowSelection={dataset === 'fbs' ? {
                    selectedRowKeys: labelNumbers,
                    onChange: setSelected,
                    getCheckboxProps: (row) => ({
                        disabled: loading || row.status !== 'awaiting_deliver' || Boolean(row.workflow?.split),
                    }),
                } : undefined}
                pagination={{
                    current: page, total: result.total, pageSize: PAGE_SIZE,
                    showSizeChanger: false, onChange: (value) => { setPage(value); setSelected([]); },
                }}
            />
            </>}
        </>}
        {workflowSelection?.type === 'kit' && <OzonKitDialog
            row={workflowSelection.row} onClose={() => setWorkflowSelection(null)} refresh={refresh} />}
        {workflowSelection?.type === 'payout-plan' && <OzonPayout
            row={workflowSelection.row} onClose={() => setWorkflowSelection(null)} refresh={refresh} />}
        {workflowSelection && !['kit', 'payout-plan'].includes(workflowSelection.type) && <OzonWorkflowDialog
            selection={workflowSelection} onClose={() => setWorkflowSelection(null)} refresh={refresh} />}
        <Image.PreviewGroup
            items={photos}
            preview={{ visible: photos.length > 0, onVisibleChange: (visible) => { if (!visible) setPhotos([]); } }}
        />
        {entityOpen && <OzonLegalEntityDialog onClose={() => setEntityOpen(false)} />}
        {card && <OzonProductCard row={card} writesEnabled={configuration?.product_writes}
            onClose={() => setCard(null)} />}
        {creating && <OzonProductCreate writesEnabled={configuration?.product_writes}
            onClose={() => setCreating(false)} />}
        {offer && <StockDialog offer={offer} onClose={() => setOffer(null)}
            onSaved={() => { setOffer(null); changeTab('stock'); }} />}
    </Card>;
}
