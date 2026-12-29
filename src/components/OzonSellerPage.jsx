import { useEffect, useState } from 'react';
import {
    Alert, Button, Card, DatePicker, Descriptions, Drawer, Form, Grid, Image, Input, InputNumber, Modal, Popover,
    Segmented, Select, Space, Table, Tabs, Tag, Tooltip, Typography, Upload, message,
} from 'antd';
import {
    CalendarOutlined, CheckCircleOutlined, ClockCircleOutlined, CloseCircleOutlined, InboxOutlined,
    InfoCircleOutlined, PictureOutlined, PrinterOutlined, RightOutlined, SendOutlined, TruckOutlined, WarningOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import OzonBulkPrices from './OzonBulkPrices';
import OzonKitDialog from './OzonKitDialog';
import OzonLabelPreview from './OzonLabelPreview';
import OzonOrderMoney from './OzonOrderMoney';
import OzonReports from './OzonReports';
import OzonAutoPrices from './OzonAutoPrices';
import OzonStockSettings from './OzonStockSettings';
import OzonLegalEntityDialog from './OzonLegalEntityDialog';
import OzonProductCard from './OzonProductCard';
import OzonProductCreate from './OzonProductCreate';
import OzonPayout from './OzonPayout';
import OzonPostingMoney from './OzonPostingMoney';
import OzonWarehouseDrawer, { WarehouseMile, WarehouseScheme, WarehouseStatus } from './OzonWarehouseDrawer';
import { OzonWorkflowActions, OzonWorkflowDialog } from './OzonWorkflow';
import {
    autoMapOzonOffers, changeOzonStock, checkOzonAccess, clearChangedOzonPayout, getOzonFinance, getOzonLabel, getOzonLabels, getOzonPhotos, getOzonRecords, getOzonStatus, importCurrentOzonPrices, syncOzonRecords,
    getOzonPricesExcel, importOzonPricesExcel,
} from '../api/ozon';

const PAGE_SIZE = 25;
const TABS = [
    { key: 'fbs', label: 'Заказы FBS' },
    { key: 'carriages', label: 'Перевозки FBS' },
    { key: 'fbo', label: 'Заказы FBO' },
    { key: 'returns', label: 'Возвраты' },
    { key: 'products', label: 'Товары и остатки' },
    { key: 'warehouses', label: 'Склады' },
    { key: 'order-money', label: 'Деньги по заказам' },
    { key: 'finance', label: 'Начисления' },
    { key: 'cash-flow', label: 'Движение денег' },
    { key: 'stock', label: 'Журнал остатков' },
    { key: 'reports', label: 'Отчёты Ozon' },
];
const STATUS = {
    awaiting_packaging: ['Ожидает сборки', 'gold', InboxOutlined],
    awaiting_deliver: ['Ожидает отгрузки', 'blue', SendOutlined],
    awaiting_registration: ['Ожидает регистрации', 'gold', ClockCircleOutlined],
    acceptance_in_progress: ['Приёмка Ozon', 'cyan', InboxOutlined],
    arbitration: ['Арбитраж', 'orange', WarningOutlined],
    client_arbitration: ['Спор покупателя', 'orange', WarningOutlined],
    delivering: ['В доставке', 'cyan', TruckOutlined],
    delivered: ['Доставлен', 'green', CheckCircleOutlined],
    cancelled: ['Отменён', 'red', CloseCircleOutlined],
    not_accepted: ['Не принят', 'red', CloseCircleOutlined],
    pending: ['Ожидает подтверждения', 'gold', ClockCircleOutlined],
    blocked: ['Запрос не отправлен', 'red', CloseCircleOutlined],
    unconfirmed: ['Изменение не подтверждено', 'orange', WarningOutlined],
    updated: ['Остаток обновлён', 'green', CheckCircleOutlined],
    creating: ['Создание запрошено', 'blue', ClockCircleOutlined],
    created: ['Создан черновик', 'blue', InboxOutlined],
    approving: ['Подтверждение запрошено', 'cyan', ClockCircleOutlined],
    submitted: ['Подтверждение отправлено', 'green', CheckCircleOutlined],
};
const ORDER_DATES = [
    { value: 'created', label: 'Создано' },
    { value: 'shipment', label: 'Отгрузка' },
];
const updatedDate = { value: 'updated', label: 'Обновлено' };
const changedDate = { value: 'status_changed', label: 'Статус изменён' };

const CANCELLATION_LABELS = {
    клиент: 'Отказ клиента', покупатель: 'Отказ клиента', client: 'Отказ клиента', customer: 'Отказ клиента',
    продавец: 'Наш отказ', seller: 'Наш отказ',
    ozon: 'Отменён Ozon', озон: 'Отменён Ozon',
    система: 'Отменён системой', system: 'Отменён системой',
    'служба доставки': 'Отменён доставкой', delivery: 'Отменён доставкой',
};

function StatusBadge({ value, cancellation }) {
    if (!value) return '—';
    const [label, color, Icon] = STATUS[value] || [value, 'default', InfoCircleOutlined];
    const initiator = cancellation?.cancellation_initiator?.toLowerCase();
    const text = value === 'cancelled' ? CANCELLATION_LABELS[initiator] || label : label;
    const hint = value === 'cancelled' ? [text, cancellation?.cancel_reason].filter(Boolean).join(' · ') : text;
    return <Tag className="ozon-status" color={color} icon={<Icon />} title={hint}>{text}</Tag>;
}

const STOCK_SCHEMES = [
    { key: 'fbo', label: 'FBO', color: 'purple', warehouse: 'склады Ozon' },
    { key: 'fbs', label: 'FBS', color: 'cyan', warehouse: 'склады продавца' },
];
const STOCK_OPTIONS = [
    { value: 'in_stock', label: 'Есть в наличии' },
    { value: 'out_of_stock', label: 'Нет в наличии' },
    { value: 'unknown', label: 'Нет данных' },
];
const STOCK_RESERVE_HINT = 'Резерв Ozon — количество, уже зарезервированное площадкой.';

function StockBalance({ totals, scheme, showScheme = false }) {
    return <span className="ozon-stock-balance">
        <Tag color={scheme.color} title={`${scheme.label} · ${scheme.warehouse} · ${totals ? 'Доступно к продаже' : 'Нет данных'}`}>
            {showScheme && `${scheme.label} · `}{totals ? `${totals.available} шт.` : '—'}
        </Tag>
        {totals && <span className="ozon-muted" title={STOCK_RESERVE_HINT}>
            всего {totals.present} · резерв {totals.reserved}
        </span>}
    </span>;
}

function PhotoButton({ onClick, count }) {
    return <Button type="text" size="small" className="ozon-photo-button" icon={<PictureOutlined />}
        aria-label="Фото товара" title={count ? `Фото товара (${count})` : 'Фото товара'}
        onClick={onClick} />;
}

function PostingProducts({ products, offers, onPhotos, onOpen, showAll = false, limit = 2, onShowAll }) {
    const items = products || [];
    return <div className="ozon-lines">
        {(showAll ? items : items.slice(0, limit)).map((product, index) => {
            const mapped = offers?.[product.offer_id];
            const title = product.name || product.offer_id || String(product.sku || '');
            const price = product.price == null ? null : [
                formatMoney(product.price), typeof product.price !== 'object' && product.currency_code,
            ].filter(Boolean).join(' ');
            const open = () => onOpen(product.offer_id);
            return <div key={`${product.offer_id}-${index}`} className="ozon-product">
                <div className="ozon-product-main">
                    <Tooltip title={title}>
                        <Button type="link" className="ozon-product-title" disabled={!product.offer_id} onClick={open}>
                            {title}
                        </Button>
                    </Tooltip>
                    {product.quantity != null && <span className="ozon-muted">{product.quantity} шт.</span>}
                    {(product.offer_id || product.images?.length > 0) && <PhotoButton count={product.images?.length}
                        onClick={() => onPhotos(product.offer_id, product.images)} />}
                </div>
                <span className="ozon-line ozon-muted" title={[product.offer_id, mapped?.brand, mapped?.oem].filter(Boolean).join(' · ')}>
                    {[product.offer_id, mapped && `${mapped.brand} ${mapped.oem}`,
                        price].filter(Boolean).join(' · ')}
                </span>
            </div>;
        })}
        {!showAll && items.length > limit && <Button size="small" type="link" className="ozon-more-products"
            onClick={() => onShowAll(items)}>Все товары ({items.length})</Button>}
    </div>;
}

const formatTime = (value) => value && dayjs(value).format('DD.MM.YYYY HH:mm');
const issue = (error) => {
    if (typeof error.response?.data?.detail === 'string') return error.response.data.detail;
    const status = error.response?.status;
    return status
        ? `Сервер ответил ошибкой ${status}. Повторите позже или сократите период.`
        : 'Не удалось выполнить запрос. Проверьте соединение и повторите.';
};

const moscowDateTime = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow', dateStyle: 'short', timeStyle: 'short',
});

function Moment({ value, title }) {
    const moment = dayjs(value);
    if (!value || !moment.isValid()) return '—';
    const [date, time] = moscowDateTime.format(moment.toDate()).split(', ');
    return <span className="ozon-lines" title={title}>
        <span className="ozon-line">{date}</span>
        <span className="ozon-line ozon-muted">{time}</span>
    </span>;
}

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

function financeMoney(value, currency) {
    if (value == null || value === '') return '—';
    const number = Number(value);
    return Number.isFinite(number)
        ? `${number.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency === 'RUB' ? '₽' : currency || ''}`.trim()
        : String(value);
}

function groupedAccruals(entries, byLabel) {
    const groups = new Map();
    entries.forEach((entry) => {
        const money = entry.amount;
        if (money == null) return;
        const currency = money?.currency_code || money?.currency || 'RUB';
        const number = Number(money?.amount ?? money);
        if (!Number.isFinite(number)) return;
        const label = byLabel ? entry.label : entry.posting_number ||
            (entry.sku != null ? `SKU ${entry.sku}` : 'Общие операции');
        const key = `${label}:${currency}`;
        if (!groups.has(key)) groups.set(key, { key, label, currency, net: 0, items: [] });
        const group = groups.get(key);
        group.net += number;
        group.items.push({ ...entry, number });
    });
    return [...groups.values()];
}

const SUMMARY_FIELDS = [
    ['credits', 'Начислено'], ['debits', 'Удержано'], ['net', 'Итого операций'],
];

function AccrualAmounts({ totals, field }) {
    return totals?.length > 0
        ? totals.map((row) => <span className="ozon-line" key={row.currency}>{financeMoney(row[field], row.currency)}</span>)
        : '—';
}

function FinanceEntries({ day, syncedAt }) {
    const [report, setReport] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [byLabel, setByLabel] = useState(true);
    useEffect(() => {
        let active = true;
        setLoading(true);
        setError('');
        getOzonFinance(day).then(({ data }) => {
            if (active) setReport(data);
        }).catch((err) => {
            if (active) setError(issue(err));
        }).finally(() => {
            if (active) setLoading(false);
        });
        return () => { active = false; };
    }, [day, syncedAt]);
    if (error) return <Alert showIcon type="error" message={error} />;
    return <>
        <div className="ozon-finance-metrics">
            {SUMMARY_FIELDS.map(([field, label]) => <div key={field}>
                <span>{label}</span>
                <strong><AccrualAmounts totals={report?.totals} field={field} /></strong>
            </div>)}
        </div>
        <Segmented style={{ marginBottom: 8 }} value={byLabel ? 'type' : 'posting'}
            options={[{ value: 'type', label: 'По операциям' }, { value: 'posting', label: 'По отправлениям' }]}
            onChange={(value) => setByLabel(value === 'type')} />
        <Table loading={loading} size="small" rowKey="key" tableLayout="fixed"
            dataSource={groupedAccruals(report?.items || [], byLabel)}
            locale={{ emptyText: 'Операций нет' }}
            pagination={{ pageSize: 10, hideOnSinglePage: true }}
            columns={[
                { title: byLabel ? 'Операция' : 'Отправление / товар', dataIndex: 'label',
                    render: (label) => <span className="ozon-readable-text" title={label}>{label}</span> },
                { title: 'Итого', dataIndex: 'net', width: 138, align: 'right',
                    render: (value, row) => <strong>{financeMoney(value, row.currency)}</strong> },
            ]}
            expandable={{
                expandedRowRender: (group) => <div className="ozon-finance-breakdown">
                    {group.items.map((item, index) => <div key={index}>
                        <span>{byLabel ? item.posting_number || (item.sku ? `SKU ${item.sku}` : 'Общая операция') : item.label}</span>
                        <strong>{financeMoney(item.number, group.currency)}</strong>
                    </div>)}
                </div>,
            }} />
    </>;
}

const PERIOD_BREAKDOWN = [
    ['orders_amount', 'Заказы'], ['returns_amount', 'Возвраты'],
    ['commission_amount', 'Комиссия'], ['item_delivery_and_return_amount', 'Логистика'],
    ['services_amount', 'Услуги'],
];

function periodTitle(data) {
    return [data.date_from, data.date_to].filter(Boolean).map((value) => dayjs(value).format('DD.MM.YYYY')).join(' – ') || '—';
}

function PayoutTotal({ row }) {
    const totals = new Map();
    for (const payment of row.data.payments || []) {
        const currency = payment.currency_code || row.data.currency_code;
        const value = Math.abs(Number(payment.payment));
        if (Number.isFinite(value)) totals.set(currency, (totals.get(currency) || 0) + value);
    }
    const count = row.data.payments?.length || 0;
    const matched = (row.data.payments || []).filter((_, index) => row.workflow?.[index] && !row.workflow[index].changed).length;
    return <span className="ozon-lines">
        {totals.size ? [...totals].map(([currency, value]) => <strong key={currency || 'unknown'}>{financeMoney(value, currency)}</strong>) : '—'}
        {count > 0 && <span className="ozon-muted">Сверено {matched} из {count}</span>}
    </span>;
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
        title={`Ручной остаток Ozon · ${offer}`}
        okText="Передать в Ozon"
        cancelText="Отмена"
        confirmLoading={saving}
        closable={!saving}
        maskClosable={!saving}
        onCancel={saving ? undefined : onClose}
        onOk={() => form.submit()}
    >
        <Alert type="warning" showIcon message="Новое доступное к продаже количество на выбранном складе продавца."
            description="Ноль снимет товар с продажи на этом складе. Автообмен может заменить ручное значение." />
        <Form form={form} layout="vertical" onFinish={save} style={{ marginTop: 16 }}>
            <Form.Item name="warehouse_id" label="Склад Ozon" rules={[{ required: true }]}>
                <Select
                    showSearch
                    filterOption={false}
                    onSearch={setWarehouseQuery}
                    placeholder="Выберите склад"
                    notFoundContent="Загрузите склады на вкладке «Склады»"
                    options={warehouses.map(({ id, data }) => ({ value: id, label: `${data.name || 'Склад'} · ${data.is_rfbs ? 'rFBS' : 'FBS'} · ${id}` }))}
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

function columnsFor(dataset, canWrite, setOffer, offers, onPhotos, openCard, openOffer, onShowAll, compact, mobile) {
    const id = { title: 'Номер', dataIndex: 'id' };
    const status = { title: 'Статус', dataIndex: 'status', key: 'status', sorter: true, render: (value, row) => <StatusBadge value={value} cancellation={row.data.cancellation} /> };
    const synced = { title: 'Обновлено', dataIndex: 'synced_at', key: 'updated', sorter: true, render: (value) => <Moment value={value} /> };
    if (dataset === 'fbs' || dataset === 'fbo') {
        const products = (data) => <PostingProducts products={data.products} offers={offers}
            onPhotos={onPhotos} onOpen={openOffer} onShowAll={onShowAll} limit={mobile ? 1 : 2} />;
        const summary = (row) => <>
            <div className="ozon-lines">
                <strong className="ozon-line ozon-order-id" title={row.id}>{row.id}</strong>
                {!mobile && row.data.order_number && <span className="ozon-line ozon-muted" title={String(row.data.order_number)}>
                    Заказ {row.data.order_number}
                </span>}
                {compact && <StatusBadge value={row.status} cancellation={row.data.cancellation} />}
                {row.workflow?.not_found && <span><Tag color="red">Не нашли</Tag></span>}
                {row.workflow_error && <span className="ozon-line ozon-order-warning" title={row.workflow_error}>
                    <WarningOutlined /> Требует внимания
                </span>}
            </div>
            {mobile && <div className="ozon-mobile-products">{products(row.data)}</div>}
        </>;
        if (mobile) return [{ title: 'Отправление и товары', render: (_, row) => summary(row) }];
        return [
            { ...id, title: 'Отправление', width: compact ? 184 : 154, render: (_, row) => summary(row) },
            ...(!compact ? [{ ...status, width: 168 }] : []),
            { title: 'Товары', render: (_, row) => products(row.data) },
            ...(!compact ? [
                { title: 'Создано', key: 'created', sorter: true, width: 104,
                    render: (_, { data }) => <Moment value={data.created_at || data.in_process_at} /> },
                { title: 'Отгрузка', dataIndex: ['data', 'shipment_date'], key: 'shipment', sorter: true, width: 104,
                    render: (value) => <Moment value={value} /> },
            ] : []),
        ];
    }
    if (dataset === 'carriages') return [
        { ...id, title: 'Дата и метод доставки' },
        { title: 'Перевозка Ozon', dataIndex: ['data', 'carriage_id'] },
        { title: 'Отправлений', render: (_, { data }) => data.postings?.length || 0 },
        status, synced,
    ];
    if (dataset === 'returns') {
        const reason = ({ return_reason_name: value }) => <span className="ozon-readable-text" title={value}>{value || '—'}</span>;
        const returnStatus = (row) => <div className="ozon-lines ozon-return-status">
            <StatusBadge value={row.status} />
            {row.workflow_error && <span className="ozon-order-warning" title={row.workflow_error}>
                <WarningOutlined /> Требует внимания
            </span>}
            {!row.workflow_error && row.workflow_checked_at && <span className="ozon-muted">Проверено</span>}
        </div>;
        const returnProduct = (row) => {
            const { data } = row;
            const title = data.product?.name || data.product?.offer_id || 'Товар без названия';
            return <div className="ozon-lines">
                <strong className="ozon-readable-text" title={title}>{title}</strong>
                <span className="ozon-line ozon-muted" title={[row.id, data.posting_number].filter(Boolean).join(' · ')}>
                    {[data.product?.quantity != null && `${data.product.quantity} шт.`,
                        data.product?.offer_id, `Возврат ${row.id}`].filter(Boolean).join(' · ')}
                </span>
                {mobile && <>{returnStatus(row)}{reason(data)}</>}
            </div>;
        };
        return [
            { title: mobile ? 'Возврат' : 'Товар и возврат', render: (_, row) => returnProduct(row) },
            ...(!mobile ? [
                { ...status, width: compact ? 146 : 195, render: (_, row) => returnStatus(row) },
                { title: 'Причина', width: compact ? '30%' : '31%', render: (_, { data }) => reason(data) },
            ] : []),
        ];
    }
    if (dataset === 'products') return [
        { title: 'Товар', render: (_, row) => <span className="ozon-lines">
            <span className="ozon-product-main">
                <Button type="link" className="ozon-product-title" title={row.id}
                    onClick={() => openCard(row)}><b>{row.id}</b></Button>
                <PhotoButton onClick={() => onPhotos(row.id)} />
            </span>
            {!row.workflow && row.data.name && <span className="ozon-line" title={row.data.name}>{row.data.name}</span>}
            {row.workflow
                ? <span className="ozon-line" title={row.workflow.name}>
                    <Tag color="blue" style={{ marginInlineEnd: 4 }}>{row.workflow.brand}</Tag>
                    {row.workflow.oem} · {row.workflow.name}
                </span>
                : <span className="ozon-line"><Tag color="orange">Не сопоставлено</Tag></span>}
            {mobile && <span className="ozon-stock-mobile">
                {STOCK_SCHEMES.map((scheme) => <StockBalance key={scheme.key} scheme={scheme}
                    totals={row.data.stock_by_scheme?.[scheme.key]} showScheme />)}
            </span>}
        </span> },
        ...(!mobile ? STOCK_SCHEMES.map((scheme) => ({
            title: <Tooltip title={`Доступно к продаже · ${scheme.warehouse}`}>{scheme.label}</Tooltip>,
            key: `stock_${scheme.key}`,
            width: compact ? 118 : 142,
            sorter: true,
            render: (_, { data }) => <StockBalance scheme={scheme} totals={data.stock_by_scheme?.[scheme.key]} />,
        })) : []),
        ...(!compact ? [synced] : []),
        ...(canWrite && !compact ? [{ key: 'change', width: 134, render: (_, row) => (
            <Button size="small" onClick={() => setOffer(row.id)}>Задать остаток</Button>
        ) }] : []),
    ];
    if (dataset === 'warehouses') return [
        { title: 'Склад Ozon', render: (_, row) => <div className="ozon-lines">
            <strong className="ozon-readable-text">{row.data.name || '—'}</strong>
            <span className="ozon-line ozon-muted" title={row.id}>ID {row.id}</span>
            {row.data.address_info?.address && <span className="ozon-readable-text" title={row.data.address_info.address}>
                {row.data.address_info.address}
            </span>}
            {mobile && <div><WarehouseScheme data={row.data} /><WarehouseStatus row={row} /></div>}
        </div> },
        ...(!mobile ? [
            { title: 'Схема', width: 120, render: (_, { data }) => <WarehouseScheme data={data} /> },
            { title: 'Статус', width: 138, render: (_, row) => <WarehouseStatus row={row} /> },
        ] : []),
        ...(!compact ? [
            { title: 'Передача заказов', width: 217, render: (_, { data }) => <WarehouseMile data={data} /> },
            synced,
        ] : []),
    ];
    if (dataset === 'cash-flow') return [
        { title: 'Период отчёта', render: (_, { data }) => <div className="ozon-lines">
            <strong className="ozon-readable-text">{periodTitle(data)}</strong>
            {mobile && <span className="ozon-muted">Остаток к выплате: {financeMoney(data.end_balance_amount, data.currency_code)}</span>}
        </div> },
        ...(!compact ? [{
            title: 'Начальный баланс', width: 176, align: 'right',
            render: (_, { data }) => financeMoney(data.begin_balance_amount, data.currency_code),
        }] : []),
        { title: 'Перечислено вам', width: mobile ? '42%' : 195, align: 'right', render: (_, row) => <PayoutTotal row={row} /> },
        ...(!mobile ? [{
            title: 'Конечный баланс', width: 174, align: 'right',
            render: (_, { data }) => financeMoney(data.end_balance_amount, data.currency_code),
        }] : []),
    ];
    if (dataset === 'finance') return [
        { ...id, title: 'Дата начислений', render: (value, { data }) => <div className="ozon-lines">
            <strong>{dayjs(value).format('DD.MM.YYYY')}</strong>
            <span className="ozon-muted">{data.count} операций</span>
            {mobile && <span className="ozon-line ozon-muted">
                Начислено: <AccrualAmounts totals={data.totals} field="credits" />
                Удержано: <AccrualAmounts totals={data.totals} field="debits" />
            </span>}
        </div> },
        ...SUMMARY_FIELDS.filter(([field]) => !mobile || field === 'net').map(([field, label]) => ({
            title: label, width: mobile ? '42%' : 170, align: 'right',
            render: (_, { data }) => <AccrualAmounts totals={data.totals} field={field} />,
        })),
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
    const [stockFilters, setStockFilters] = useState({});
    const [dateField, setDateField] = useState(null);
    const [filterPeriod, setFilterPeriod] = useState(null);
    const [sorting, setSorting] = useState(null);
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
    const [selectedOffers, setSelectedOffers] = useState([]);
    const [bulkPricesOpen, setBulkPricesOpen] = useState(false);
    const [stockSettingsOpen, setStockSettingsOpen] = useState(false);
    const [excelBusy, setExcelBusy] = useState(false);
    const [labels, setLabels] = useState(null);
    const [allProducts, setAllProducts] = useState(null);
    const [entityOpen, setEntityOpen] = useState(false);
    const [posting, setPosting] = useState(null);
    const [syncPeriodOpen, setSyncPeriodOpen] = useState(false);
    const [searchText, setSearchText] = useState('');
    const screens = Grid.useBreakpoint();
    const compact = !screens.xl;
    const mobile = !screens.sm;
    const [workflowSelection, setWorkflowSelection] = useState(null);
    const refresh = () => setRevision((value) => value + 1);
    const configured = configuration?.configured;
    const order = dataset === 'fbs' || dataset === 'fbo';
    const dateOptions = order ? [...ORDER_DATES, updatedDate]
        : dataset === 'returns' ? [changedDate, updatedDate] : [updatedDate];
    const filterField = dateField || dateOptions[0].value;
    const activeSort = sorting?.field || (order ? 'created' : undefined);
    const sortDirection = sorting?.direction || 'desc';
    const inspected = posting && (result.items.find((row) => row.id === posting.id) || posting);

    useEffect(() => {
        getOzonStatus().then(({ data }) => setConfiguration(data)).catch((err) => setError(issue(err)));
    }, []);

    useEffect(() => {
        if (!configured || ['reports', 'order-money'].includes(dataset)) return;
        let active = true;
        setLoading(true);
        setError('');
        getOzonRecords(dataset, {
            q, status: statusFilter, sort: activeSort, direction: sortDirection,
            ...(dataset === 'products' ? stockFilters : {}),
            date_field: filterPeriod ? filterField : undefined,
            date_from: filterPeriod?.[0]?.format('YYYY-MM-DD'),
            date_to: filterPeriod?.[1]?.format('YYYY-MM-DD'),
            limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE,
        })
            .then(({ data }) => { if (active) setResult(data); })
            .catch((err) => { if (active) setError(issue(err)); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [configured, dataset, q, statusFilter, page, revision, filterPeriod, filterField, activeSort, sortDirection, stockFilters]);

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
        setSyncPeriodOpen(false);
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
            setCard(row || { id: offerId, data: {}, workflow: result.offers?.[offerId] });
        } catch (err) {
            message.error(issue(err));
        }
    }

    const eligibleLabels = result.items.filter((row) => row.status === 'awaiting_deliver' && !row.workflow?.split);
    const labelNumbers = eligibleLabels.filter((row) => selected.includes(row.id)).map((row) => row.id);

    function openLabels(number, box) {
        const name = box?.posting_number || number;
        setLabels({
            title: `Этикетка · ${name}`,
            filename: `ozon-${name}.pdf`,
            load: () => getOzonLabel(number, box?.id),
        });
    }

    async function openPhotos(offerId, cached) {
        try {
            const images = cached?.length ? cached : (await getOzonPhotos(offerId)).data.items;
            if (images.length) setPhotos(images);
            else message.info('У товара Ozon пока нет фотографий.');
        } catch (err) {
            message.error(issue(err));
        }
    }

    function resetPage() {
        setPage(1);
        setSelected([]);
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
        setSearchText('');
        setPosting(null);
        setSyncPeriodOpen(false);
        setStatusFilter('');
        setStockFilters({});
        setDateField(null);
        setFilterPeriod(null);
        setSorting(null);
        setPeriod(null);
        setSelected([]);
        setSelectedOffers([]);
        setLoading(false);
        setError('');
    }

    const dated = order || ['returns', 'finance', 'cash-flow'].includes(dataset);
    const actions = order ? [{
        key: 'details', title: '', width: compact ? 76 : 134, align: 'right',
        render: (_, row) => <Space size={4} className="ozon-order-actions">
            {dataset === 'fbs' && row.status === 'awaiting_deliver' && !row.workflow?.split && <Tooltip title="Этикетка">
                <Button aria-label="Этикетка" icon={<PrinterOutlined />} size="small"
                    onClick={() => openLabels(row.id)} />
            </Tooltip>}
            <Tooltip title="Открыть отправление">
                <Button aria-label="Открыть отправление" icon={<RightOutlined />} size="small"
                    onClick={() => setPosting(row)}>{compact ? null : 'Детали'}</Button>
            </Tooltip>
        </Space>,
    }] : ['returns', 'warehouses'].includes(dataset) ? [{
        key: 'details', title: '', width: compact ? 46 : 98, align: 'right',
        render: (_, row) => <Tooltip title={dataset === 'returns' ? 'Открыть возврат' : 'Открыть склад'}>
            <Button aria-label={dataset === 'returns' ? 'Открыть возврат' : 'Открыть склад'}
                icon={<RightOutlined />} size="small" onClick={() => setPosting(row)}>{compact ? null : 'Детали'}</Button>
        </Tooltip>,
    }] : ['products', 'carriages'].includes(dataset) ? [{
        key: 'workflow', title: 'DragonZap', width: dataset === 'products' && compact ? (mobile ? 132 : 170) : undefined,
        render: (_, row) => <>
            <OzonWorkflowActions dataset={dataset} row={row} configuration={configuration}
                edit={setWorkflowSelection} refresh={refresh} openLabels={openLabels} />
            {dataset === 'products' && compact && configuration.stock_writes && (
                <Button size="small" onClick={() => setOffer(row.id)}>Задать остаток</Button>
            )}
        </>,
    }] : [];
    if (dataset === 'carriages') {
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
        expandedRowRender: (row) => <Space direction="vertical" style={{ width: '100%' }} size="middle">
            <div className="ozon-finance-breakdown">
                {PERIOD_BREAKDOWN.map(([field, label]) => <div key={field}>
                    <span>{label}</span><strong>{financeMoney(row.data[field], row.data.currency_code)}</strong>
                </div>)}
            </div>
            {(row.data.payments?.length > 0 || Object.keys(row.workflow || {}).length > 0) && (
                <Button onClick={() => setWorkflowSelection({ type: 'payout-plan', row })}>Сверить выплаты периода</Button>
            )}
            {(row.data.payments || []).map((payment, index) => {
                const match = row.workflow?.[index];
                return <Space key={index}>
                    <span>Перечислено вам: {financeMoney(Math.abs(Number(payment.payment)), payment.currency_code || row.data.currency_code)}</span>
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

    async function downloadPrices() {
        setExcelBusy(true);
        try {
            const { data } = await getOzonPricesExcel();
            const url = URL.createObjectURL(data);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'ozon-products.xlsx';
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (error) {
            message.error(issue(error));
        } finally {
            setExcelBusy(false);
        }
    }

    async function uploadPrices(file) {
        setExcelBusy(true);
        try {
            const { data } = await importOzonPricesExcel(file);
            message.success(`Сохранено цен Ozon: ${data.updated}, без изменений: ${data.unchanged}`);
            refresh();
        } catch (error) {
            message.error(issue(error));
        } finally {
            setExcelBusy(false);
        }
        return Upload.LIST_IGNORE;
    }

    return <Card
        className="ozon-seller-page"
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
            <Tabs activeKey={dataset} tabBarGutter={20} onChange={changeTab} items={TABS.map((tab) => ({
                ...tab, disabled: syncing && tab.key !== dataset,
            }))} />
            {dataset === 'order-money' ? <OzonOrderMoney /> : dataset === 'reports' ? <OzonReports writesEnabled={configuration.product_writes} fboWritesEnabled={configuration.fbo_writes} /> : <>
            <div className="ozon-toolbar">
                <Input.Search className="ozon-search" placeholder={dataset === 'products' ? 'Артикул Ozon'
                        : dataset === 'warehouses' ? 'Номер или название склада'
                        : order ? 'Номер отправления' : 'Номер записи'}
                    value={searchText} onChange={(event) => setSearchText(event.target.value)}
                    allowClear onSearch={(value) => { setQ(value.trim()); resetPage(); }} />
                <Space wrap className="ozon-toolbar-actions">
                    {dataset === 'fbs' && labelNumbers.length > 0 && <Button icon={<PrinterOutlined />}
                        disabled={loading || labelNumbers.length > 20}
                        title="До 20 собранных отправлений"
                        onClick={() => setLabels({
                            title: `Этикетки Ozon (${labelNumbers.length})`, filename: 'ozon-labels.pdf',
                            load: () => getOzonLabels(labelNumbers),
                        })}>Этикетки выбранных ({labelNumbers.length})</Button>}
                    {dataset === 'products' && configuration.product_writes && <Button onClick={() => setCreating(true)}>Создать товар в Ozon</Button>}
                    {dataset === 'products' && <>
                        <Button disabled={excelBusy} onClick={downloadPrices}>Скачать Excel</Button>
                        <Upload accept=".xlsx" showUploadList={false} disabled={excelBusy}
                            beforeUpload={uploadPrices}>
                            <Button disabled={excelBusy}>Загрузить цены из Excel</Button>
                        </Upload>
                    </>}
                    {dataset === 'products' && <Button disabled={!selectedOffers.length || selectedOffers.length > 100}
                        title="Выберите до 100 товаров" onClick={() => setBulkPricesOpen(true)}>
                        Обновить цены ({selectedOffers.length})
                    </Button>}
                    {dataset === 'products' && <Button onClick={() => Modal.confirm({
                        title: 'Загрузить действующие цены Ozon?',
                        content: 'Цены сохранятся в DragonZap для Ozon. Уже заполненные поля сохранят свои значения.',
                        okText: 'Загрузить', cancelText: 'Отмена',
                        onOk: async () => {
                            try {
                                const { data } = await importCurrentOzonPrices();
                                message.success(`Загружено цен: ${data.imported}, недоступно: ${data.unavailable}`);
                                refresh();
                            } catch (error) {
                                message.error(issue(error));
                            }
                        },
                    })}>Загрузить цены из Ozon</Button>}
                    {dataset === 'products' && <OzonAutoPrices />}
                    {['products', 'stock'].includes(dataset) && <Button onClick={() => setStockSettingsOpen(true)}>
                        Автообновление остатков
                    </Button>}
                    {dataset === 'products' && <Button loading={mapping} onClick={autoMap}>Сопоставить автоматически</Button>}
                    {['stock', 'carriages'].includes(dataset)
                        ? <Button onClick={refresh}>Обновить</Button>
                        : <Space.Compact>
                            <Button type="primary" loading={syncing} onClick={sync}>Загрузить из Ozon</Button>
                            {dated && <Popover title="Период загрузки из Ozon" trigger="click" placement="bottomRight"
                                open={syncPeriodOpen} onOpenChange={setSyncPeriodOpen} content={<DatePicker.RangePicker
                                    value={period} onChange={setPeriod} format="DD.MM.YYYY"
                                    getPopupContainer={(trigger) => trigger.parentElement}
                                    disabledDate={(value) => value.isAfter(dayjs(), 'day')}
                                    placeholder={['Загрузка с', 'Загрузка по']} />}>
                                <Button type={period ? 'primary' : 'default'} icon={<CalendarOutlined />}
                                    aria-label="Период загрузки из Ozon"
                                    title={period ? period.map((day) => day.format('DD.MM.YYYY')).join(' – ') : 'Период загрузки из Ozon'} />
                            </Popover>}
                        </Space.Compact>}
                </Space>
            </div>
            <div className="ozon-filters">
                {dateOptions.length > 1 && <Select aria-label="Фильтровать по дате"
                    value={filterField} options={dateOptions}
                    popupMatchSelectWidth={false} onChange={(value) => { setDateField(value); resetPage(); }} />}
                <DatePicker.RangePicker aria-label="Период фильтра" value={filterPeriod}
                    placeholder={['Дата с', 'Дата по']} format="DD.MM.YYYY"
                    onChange={(value) => { setFilterPeriod(value); resetPage(); }} />
                {(order || result.statuses?.length > 0) && <Select allowClear showSearch optionFilterProp="label"
                    className="ozon-status-filter" aria-label="Статус" placeholder="Все статусы"
                    value={statusFilter || undefined}
                    options={(result.statuses || []).map((value) => ({ value, label: STATUS[value]?.[0] || value }))}
                    optionRender={(option) => <StatusBadge value={option.value} />}
                    onChange={(value) => { setStatusFilter(value || ''); resetPage(); }} />}
                {order && compact && <Select aria-label="Сортировка" className="ozon-sort-filter"
                    value={`${activeSort}:${sortDirection}`}
                    options={[
                        { value: 'created:desc', label: 'Сначала новые' },
                        { value: 'created:asc', label: 'Сначала старые' },
                        { value: 'shipment:asc', label: 'Ранняя отгрузка' },
                        { value: 'shipment:desc', label: 'Поздняя отгрузка' },
                        { value: 'status:asc', label: 'По статусу ↑' },
                        { value: 'status:desc', label: 'По статусу ↓' },
                    ]}
                    onChange={(value) => { const [field, direction] = value.split(':'); setSorting({ field, direction }); resetPage(); }} />}
                {dataset === 'returns' && <Select allowClear aria-label="Сортировка возвратов"
                    className="ozon-sort-filter" placeholder="Сортировка"
                    value={activeSort ? `${activeSort}:${sortDirection}` : undefined}
                    options={[
                        { value: 'status_changed:desc', label: 'Последние изменения' },
                        { value: 'status_changed:asc', label: 'Ранние изменения' },
                        { value: 'status:asc', label: 'По статусу ↑' },
                        { value: 'status:desc', label: 'По статусу ↓' },
                    ]}
                    onChange={(value) => {
                        const [field, direction] = (value || '').split(':');
                        setSorting(value ? { field, direction } : null);
                        resetPage();
                    }} />}
                {dataset === 'products' && STOCK_SCHEMES.map((scheme) => <Select key={scheme.key}
                    aria-label={`Наличие ${scheme.label}`} placeholder={`Наличие ${scheme.label}`}
                    className="ozon-status-filter" allowClear value={stockFilters[`stock_${scheme.key}`]}
                    options={STOCK_OPTIONS} onChange={(value) => {
                        setStockFilters((previous) => ({ ...previous, [`stock_${scheme.key}`]: value }));
                        resetPage();
                    }} />)}
                {dataset === 'products' && mobile && <Select allowClear aria-label="Сортировка остатков"
                    placeholder="Сортировка остатков" className="ozon-sort-filter"
                    value={activeSort?.startsWith('stock_') ? `${activeSort}:${sortDirection}` : undefined}
                    options={STOCK_SCHEMES.flatMap((scheme) => [
                        { value: `stock_${scheme.key}:asc`, label: `${scheme.label} · по возрастанию` },
                        { value: `stock_${scheme.key}:desc`, label: `${scheme.label} · по убыванию` },
                    ])} onChange={(value) => {
                        const [field, direction] = (value || '').split(':');
                        setSorting(value ? { field, direction } : null);
                        resetPage();
                    }} />}
                {(q || filterPeriod || statusFilter || Object.values(stockFilters).some(Boolean)) && <Button type="link" onClick={() => {
                    setSearchText(''); setQ(''); setStatusFilter(''); setFilterPeriod(null); setStockFilters({}); resetPage();
                }}>Сбросить</Button>}
            </div>
            {dataset === 'stock' && <Typography.Paragraph type="secondary">
                Журнал ручных изменений остатков. Автоматическую публикацию и текущие остатки Ozon
                смотрите на вкладке «Товары и остатки».
            </Typography.Paragraph>}
            {dataset === 'warehouses' && <Typography.Paragraph type="secondary">
                Склады продавца FBS и rFBS. В «Деталях» доступны адрес, расписание и настройки передачи заказов.
            </Typography.Paragraph>}
            {(dataset === 'finance' || dataset === 'cash-flow') && <div className="ozon-finance-info">
                <div>
                    <strong>{dataset === 'finance' ? 'Из чего складывается результат' : 'Сколько Ozon указал к выплате'}</strong>
                    <div className="ozon-muted">{dataset === 'finance'
                        ? 'Операции по дням по московскому времени. Раскройте день, чтобы увидеть виды начислений и отправления.'
                        : 'Отчёт по расчётным периодам. Раскройте период, чтобы увидеть комиссии, логистику, выплаты и сверку с банком.'}</div>
                </div>
                <Button type="link" disabled={syncing} onClick={() => changeTab(dataset === 'finance' ? 'cash-flow' : 'finance')}>
                    {dataset === 'finance' ? 'К выплатам' : 'К начислениям'}
                </Button>
            </div>}
            <Table
                rowKey="id"
                loading={loading}
                dataSource={result.items}
                className={order || dataset === 'returns' ? 'ozon-table ozon-orders-table' : 'ozon-table'}
                size="small"
                locale={{ emptyText: 'Записей нет' }}
                tableLayout="fixed"
                sortDirections={['descend', 'ascend', 'descend']}
                columns={[...columnsFor(dataset, configuration.stock_writes, setOffer, result.offers,
                    openPhotos, setCard, openOffer, setAllProducts, compact, mobile), ...actions]
                    .map((column) => ({
                        ...column, width: column.width ?? WIDTHS[column.title],
                        sortOrder: column.sorter && column.key === activeSort
                            ? (sortDirection === 'asc' ? 'ascend' : 'descend') : null,
                    }))}
                onChange={(_, __, sorter, extra) => {
                    if (extra.action === 'sort') {
                        setSorting(sorter.order ? {
                            field: sorter.columnKey,
                            direction: sorter.order === 'ascend' ? 'asc' : 'desc',
                        } : null);
                        resetPage();
                    }
                }}
                expandable={expandable}
                rowSelection={dataset === 'fbs' ? {
                    columnWidth: 36,
                    selectedRowKeys: labelNumbers,
                    onChange: setSelected,
                    getCheckboxProps: (row) => ({
                        disabled: loading || row.status !== 'awaiting_deliver' || Boolean(row.workflow?.split),
                    }),
                } : dataset === 'products' ? {
                    columnWidth: 36, preserveSelectedRowKeys: true,
                    selectedRowKeys: selectedOffers, onChange: setSelectedOffers,
                } : undefined}
                pagination={{
                    current: page, total: result.total, pageSize: PAGE_SIZE,
                    showSizeChanger: false, onChange: (value) => { setPage(value); setSelected([]); },
                }}
            />
            </>}
        </>}
        {inspected && dataset === 'warehouses' && <OzonWarehouseDrawer row={inspected}
            canEdit={configuration.warehouse_writes} onClose={() => setPosting(null)} onUpdated={sync} />}
        {inspected && dataset === 'returns' && <Drawer open className="ozon-order-drawer"
            width="min(620px, 100vw)" title={`Возврат ${inspected.id}`} onClose={() => setPosting(null)}>
            <Descriptions column={1} size="small" bordered className="ozon-order-details">
                <Descriptions.Item label="Товар">{inspected.data.product?.name || '—'}</Descriptions.Item>
                <Descriptions.Item label="Артикул">{inspected.data.product?.offer_id || '—'}</Descriptions.Item>
                <Descriptions.Item label="Количество">{inspected.data.product?.quantity ?? '—'}</Descriptions.Item>
                <Descriptions.Item label="Отправление">{inspected.data.posting_number || '—'}</Descriptions.Item>
                <Descriptions.Item label="Статус"><StatusBadge value={inspected.status} /></Descriptions.Item>
                <Descriptions.Item label="Причина">{inspected.data.return_reason_name || '—'}</Descriptions.Item>
                <Descriptions.Item label="Статус изменён"><Moment value={inspected.data.status_changed_at} /></Descriptions.Item>
                <Descriptions.Item label="Обновлено"><Moment value={inspected.synced_at} /></Descriptions.Item>
                {inspected.workflow_checked_at && <Descriptions.Item label="Автообработка">
                    <Moment value={inspected.workflow_checked_at} />
                </Descriptions.Item>}
            </Descriptions>
            {inspected.workflow_error && <Alert showIcon type="warning" message="Автообработка требует внимания"
                description={inspected.workflow_error} />}
            <div className="ozon-order-drawer-section">
                <OzonWorkflowActions dataset={dataset} row={inspected} configuration={configuration}
                    edit={setWorkflowSelection} refresh={refresh} openLabels={openLabels} />
            </div>
        </Drawer>}
        {inspected && order && <Drawer open className="ozon-order-drawer" width="min(620px, 100vw)"
            title={`Отправление ${inspected.id}`} onClose={() => setPosting(null)}>
            <Descriptions column={2} size="small" className="ozon-order-details">
                <Descriptions.Item label="Статус"><StatusBadge value={inspected.status}
                    cancellation={inspected.data.cancellation} /></Descriptions.Item>
                <Descriptions.Item label="Заказ">{inspected.data.order_number || '—'}</Descriptions.Item>
                <Descriptions.Item label="Создано"><Moment value={inspected.data.created_at || inspected.data.in_process_at} /></Descriptions.Item>
                <Descriptions.Item label="Отгрузка"><Moment value={inspected.data.shipment_date} /></Descriptions.Item>
                <Descriptions.Item label="Обновлено"><Moment value={inspected.synced_at} /></Descriptions.Item>
                {inspected.status === 'cancelled' && inspected.data.cancellation?.cancel_reason && (
                    <Descriptions.Item label="Причина отмены" span={2}>
                        {inspected.data.cancellation.cancel_reason}
                    </Descriptions.Item>
                )}
            </Descriptions>
            {inspected.workflow_error && <Alert showIcon type="warning" message={inspected.workflow_error} />}
            <div className="ozon-order-drawer-section">
                <Typography.Title level={5}>Товары</Typography.Title>
                <PostingProducts products={inspected.data.products} offers={result.offers} showAll
                    onPhotos={openPhotos} onOpen={openOffer} />
            </div>
            {dataset === 'fbs' && <OzonPostingMoney key={inspected.id} number={inspected.id} />}
            {dataset === 'fbs' && <div className="ozon-order-drawer-section">
                <Typography.Title level={5}>Действия по отправлению</Typography.Title>
                <OzonWorkflowActions dataset={dataset} row={inspected} configuration={configuration}
                    edit={setWorkflowSelection} refresh={refresh} openLabels={openLabels} />
            </div>}
        </Drawer>}
        {workflowSelection?.type === 'kit' && <OzonKitDialog
            row={workflowSelection.row} onClose={() => setWorkflowSelection(null)} refresh={refresh} />}
        {workflowSelection?.type === 'payout-plan' && <OzonPayout
            row={workflowSelection.row} onClose={() => setWorkflowSelection(null)} refresh={refresh} />}
        {workflowSelection && !['kit', 'payout-plan'].includes(workflowSelection.type) && <OzonWorkflowDialog
            selection={workflowSelection} onClose={() => setWorkflowSelection(null)} refresh={refresh} />}
        {labels && <OzonLabelPreview selection={labels} onClose={() => setLabels(null)} />}
        {bulkPricesOpen && <OzonBulkPrices offers={selectedOffers} writesEnabled={configuration.product_writes}
            onClose={() => setBulkPricesOpen(false)} />}
        {stockSettingsOpen && <OzonStockSettings selectedOffers={selectedOffers}
            onClose={() => setStockSettingsOpen(false)} />}
        {allProducts && <Modal open title="Товары отправления" width={720} footer={null} onCancel={() => setAllProducts(null)}>
            <PostingProducts products={allProducts} offers={result.offers} showAll onPhotos={openPhotos}
                onOpen={(id) => { setAllProducts(null); openOffer(id); }} />
        </Modal>}
        {photos.length > 0 && <Image.PreviewGroup items={photos}
            preview={{ visible: true, onVisibleChange: (visible) => { if (!visible) setPhotos([]); } }} />}
        {entityOpen && <OzonLegalEntityDialog onClose={() => setEntityOpen(false)} />}
        {card && <OzonProductCard row={card} writesEnabled={configuration?.product_writes}
            onPhotos={openPhotos} onLocalSaved={refresh} onMap={() => {
                setWorkflowSelection({ type: 'map', row: card });
                setCard(null);
            }} onClose={() => setCard(null)} />}
        {creating && <OzonProductCreate writesEnabled={configuration?.product_writes}
            onClose={() => setCreating(false)} />}
        {offer && <StockDialog offer={offer} onClose={() => setOffer(null)}
            onSaved={() => { setOffer(null); changeTab('stock'); }} />}
    </Card>;
}
