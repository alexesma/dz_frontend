import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Collapse,
    DatePicker,
    Input,
    InputNumber,
    message,
    Modal,
    Select,
    Tag,
    Table,
    Tooltip,
    Typography,
} from 'antd';
import dayjs from 'dayjs';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
    createManualSupplierOrder,
    getOrderAttention,
    getSupplierOrders,
    sendSupplierOrders,
    sendScheduledSupplierOrders,
} from '../api/customerOrders';
import { getAutopartLookupByOem } from '../api/autoparts';
import { getAllProviders } from '../api/providers';
import './CustomerSupplierOrdersPage.css';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

const ATTENTION_SECTIONS = [
    ['supplier_orders_failed', 'Заказы поставщикам с ошибкой отправки', 'error'],
    ['supplier_orders_unsent', 'Заказы поставщикам не ушли больше суток', 'warning'],
    ['supplier_orders_no_response', 'Поставщик не ответил больше суток', 'warning'],
    ['supplier_price_changed', 'Закупочная цена выросла более чем на 2%', 'warning'],
    ['supplier_price_decreased', 'Закупочная цена снизилась более чем на 2%', 'success'],
    ['customer_replies_failed', 'Ответ клиенту не отправлен', 'error'],
    ['providers_on_stub', 'Заказы отправлены на заглушку за 14 дней', 'info'],
];

const attentionLine = (key, item) => {
    if (key === 'providers_on_stub') {
        return `${item.provider_name}: заказов за 14 дней — ${item.orders}`;
    }
    if (key === 'supplier_price_changed' || key === 'supplier_price_decreased') {
        const loss = item.above_customer_price ? ' — выше цены клиента!' : '';
        return `№${item.supplier_order_id} ${item.provider_name} ${item.oem}: `
            + `${item.ordered_price} → ${item.response_price} (${item.change_pct}%)${loss}`;
    }
    if (key === 'customer_replies_failed') {
        return `Заказ клиента ${item.order_number || item.id}${item.error ? ` — ${item.error}` : ''}`;
    }
    const age = item.age_hours != null ? `, ${item.age_hours} ч` : '';
    return `№${item.id} ${item.provider_name}${age}${item.error ? ` — ${item.error}` : ''}`;
};

const ATTENTION_GUIDANCE = {
    supplier_orders_failed: 'Откройте заказ, проверьте адрес и причину сбоя. Проверьте актуальность заказа перед повторной отправкой.',
    supplier_orders_unsent: 'Откройте заказ и проверьте время плановой отправки и актуальность позиций.',
    supplier_orders_no_response: 'Проверьте входящие документы поставщика и оставшиеся неподтверждённые позиции. Уже полученное полностью не учитывается.',
    supplier_price_changed: 'Сверьте новую закупочную цену. В первую очередь проверьте позиции, где закупка дороже продажи.',
    supplier_price_decreased: 'Справочная информация об изменении закупочной цены.',
    customer_replies_failed: 'Откройте заказ клиента, проверьте причину отправки и актуальность ответа.',
    providers_on_stub: 'Проверьте настройку заглушки в карточке поставщика. Заказ, уже отправленный на заглушку, требует отдельного решения перед повторной отправкой.',
};

const attentionPath = (key, item) => {
    if (key === 'providers_on_stub') return `/providers/${item.provider_id}/edit`;
    if (key === 'customer_replies_failed') return `/customer-orders/${item.id}`;
    return `/customer-orders/suppliers/${item.supplier_order_id || item.id}`;
};

const OrderAttentionBlock = ({ revision }) => {
    const [data, setData] = useState(null);
    const [failed, setFailed] = useState(false);
    const [refresh, setRefresh] = useState(0);
    useEffect(() => {
        let cancelled = false;
        setFailed(false);
        getOrderAttention()
            .then((response) => { if (!cancelled) setData(response.data); })
            .catch(() => { if (!cancelled) setFailed(true); });
        return () => { cancelled = true; };
    }, [revision, refresh]);
    if (failed) return <Alert type="warning" message="Не удалось обновить список проблем" action={<Button size="small" onClick={() => setRefresh(n => n + 1)}>Повторить</Button>} />;
    if (!data) return null;
    const sections = ATTENTION_SECTIONS.filter(([key]) => (data[key]?.count || 0) > 0);
    if (!sections.length) return <Alert type="success" showIcon message="Заказы не требуют внимания" style={{ marginBottom: 12 }} />;
    return <Card size="small" title="Контроль заказов" style={{ marginBottom: 12 }} extra={<Button size="small" onClick={() => setRefresh(n => n + 1)}>Обновить</Button>}>
        <Collapse size="small" items={sections.map(([key, title, type]) => ({
            key,
            label: <><Tag color={{ error: 'red', warning: 'orange', info: 'blue', success: 'green' }[type]}>{data[key].count}</Tag>{title}</>,
            children: <><Text type="secondary">{ATTENTION_GUIDANCE[key]}</Text>
                <div style={{ marginTop: 8 }}>
                    {data[key].items.map((item, index) => <div key={`${key}-${index}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                        <Text ellipsis={{ tooltip: attentionLine(key, item) }}>{attentionLine(key, item)}</Text>
                        <Link to={attentionPath(key, item)} style={{ flexShrink: 0 }}>Открыть</Link>
                    </div>)}
                    {data[key].count > data[key].items.length && <Text type="secondary">Показано {data[key].items.length} из {data[key].count}. Остальные доступны в общем списке заказов.</Text>}
                </div></>,
        }))} />
    </Card>;
};

const DEFAULT_FILTERS = {
    providerId: null,
    status: null,
    dateRange: null,
    totalSumMin: null,
    totalSumMax: null,
    rejectedSumMin: null,
    rejectedSumMax: null,
};

const filtersFromSearch = (searchParams) => ({
    providerId: searchParams.get('provider_id')
        ? Number(searchParams.get('provider_id')) : null,
    status: searchParams.get('status') || null,
    dateRange: searchParams.get('date_from') && searchParams.get('date_to')
        ? [searchParams.get('date_from'), searchParams.get('date_to')]
        : null,
    totalSumMin: searchParams.get('total_sum_min') !== null
        ? Number(searchParams.get('total_sum_min')) : null,
    totalSumMax: searchParams.get('total_sum_max') !== null
        ? Number(searchParams.get('total_sum_max')) : null,
    rejectedSumMin: searchParams.get('rejected_sum_min') !== null
        ? Number(searchParams.get('rejected_sum_min')) : null,
    rejectedSumMax: searchParams.get('rejected_sum_max') !== null
        ? Number(searchParams.get('rejected_sum_max')) : null,
});

const SUPPLIER_ORDER_STATUS_META = {
    NEW: { color: 'default', label: 'Новый' },
    SCHEDULED: { color: 'blue', label: 'Запланирован' },
    SENT: { color: 'green', label: 'Отправлен' },
    ERROR: { color: 'red', label: 'Ошибка' },
};

const CustomerSupplierOrdersPage = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();
    const initialFilters = useMemo(() => filtersFromSearch(searchParams), []); // eslint-disable-line react-hooks/exhaustive-deps
    const [orders, setOrders] = useState([]);
    const [providers, setProviders] = useState([]);
    const [loading, setLoading] = useState(false);
    const [sendingSelected, setSendingSelected] = useState(false);
    const [attentionRevision, setAttentionRevision] = useState(0);
    const [sendingScheduled, setSendingScheduled] = useState(false);
    const [selectedRowKeys, setSelectedRowKeys] = useState([]);
    const [filters, setFilters] = useState(initialFilters);
    const [appliedFilters, setAppliedFilters] = useState(initialFilters);
    const [currentPage, setCurrentPage] = useState(() => (
        Math.max(Number(searchParams.get('page') || 1), 1)
    ));
    const [createOpen, setCreateOpen] = useState(false);
    const [creating, setCreating] = useState(false);
    const [formState, setFormState] = useState({
        providerId: null,
        items: [{ oem: '', brand: '', name: '', quantity: 1, lookupResults: [] }],
    });

    const providerMap = useMemo(() => {
        const map = {};
        providers.forEach((provider) => {
            map[provider.id] = provider.name;
        });
        return map;
    }, [providers]);

    const fetchOrders = useCallback(async (filtersState) => {
        const activeFilters = filtersState || DEFAULT_FILTERS;
        setLoading(true);
        try {
            const params = {};
            if (activeFilters.providerId) {
                params.provider_id = activeFilters.providerId;
            }
            if (activeFilters.status) {
                params.status = activeFilters.status;
            }
            if (activeFilters.dateRange?.length === 2) {
                params.date_from = activeFilters.dateRange[0];
                params.date_to = activeFilters.dateRange[1];
            }
            if (activeFilters.totalSumMin !== null) {
                params.total_sum_min = activeFilters.totalSumMin;
            }
            if (activeFilters.totalSumMax !== null) {
                params.total_sum_max = activeFilters.totalSumMax;
            }
            if (activeFilters.rejectedSumMin !== null) {
                params.rejected_sum_min = activeFilters.rejectedSumMin;
            }
            if (activeFilters.rejectedSumMax !== null) {
                params.rejected_sum_max = activeFilters.rejectedSumMax;
            }
            const ordersResp = await getSupplierOrders(params);
            setOrders(ordersResp.data || []);
        } catch {
            message.error('Не удалось загрузить заказы поставщикам');
        } finally {
            setLoading(false);
        }
    }, []);

    const fetchProviders = useCallback(async () => {
        try {
            const items = await getAllProviders({
                has_pricelist_config: true,
                sort_by: 'name',
                sort_dir: 'asc',
            });
            setProviders(items || []);
        } catch {
            message.error('Не удалось загрузить поставщиков с прайсами');
        }
    }, []);

    useEffect(() => {
        fetchOrders(appliedFilters);
    }, [appliedFilters, fetchOrders]);

    useEffect(() => {
        fetchProviders();
    }, [fetchProviders]);

    const writeListState = useCallback((nextFilters, page = 1) => {
        const params = new URLSearchParams();
        if (nextFilters.providerId) params.set('provider_id', nextFilters.providerId);
        if (nextFilters.status) params.set('status', nextFilters.status);
        if (nextFilters.dateRange?.length === 2) {
            params.set('date_from', nextFilters.dateRange[0]);
            params.set('date_to', nextFilters.dateRange[1]);
        }
        if (nextFilters.totalSumMin !== null) params.set('total_sum_min', nextFilters.totalSumMin);
        if (nextFilters.totalSumMax !== null) params.set('total_sum_max', nextFilters.totalSumMax);
        if (nextFilters.rejectedSumMin !== null) params.set('rejected_sum_min', nextFilters.rejectedSumMin);
        if (nextFilters.rejectedSumMax !== null) params.set('rejected_sum_max', nextFilters.rejectedSumMax);
        if (page > 1) params.set('page', page);
        setSearchParams(params, { replace: true });
    }, [setSearchParams]);

    const applyFilters = () => {
        setCurrentPage(1);
        setAppliedFilters(filters);
        writeListState(filters, 1);
    };

    const dataSource = useMemo(() => {
        return (orders || []).map((order) => ({
            key: order.id,
            ...order,
        }));
    }, [orders]);

    const formatMoney = (value) => {
        if (value === null || value === undefined) return '—';
        const num = Number(value);
        if (Number.isNaN(num)) return '—';
        return num.toFixed(2);
    };

    const formatDateTime = (value) => {
        if (!value) return '—';
        return dayjs(value).format('DD.MM.YYYY HH:mm');
    };

    const columns = [
        {
            title: 'Заказ',
            key: 'order',
            width: '15%',
            render: (_, record) => (
                <div className="supplier-orders-cell">
                    <Text strong>#{record.id}</Text>
                    <Text type="secondary">{formatDateTime(record.created_at)}</Text>
                </div>
            ),
        },
        {
            title: 'Поставщик / прайс',
            key: 'provider',
            width: '25%',
            render: (_, record) => {
                const names = record.provider_config_names?.length
                    ? record.provider_config_names
                    : (record.provider_config_name ? [record.provider_config_name] : []);
                const priceNames = names.length
                    ? names.join(', ')
                    : (record.provider_config_id
                        ? `Прайс #${record.provider_config_id}`
                        : 'Общий заказ');
                const providerName = providerMap[record.provider_id] || record.provider_id;
                return (
                    <div className="supplier-orders-cell">
                        <Text strong ellipsis={{ tooltip: providerName }}>{providerName}</Text>
                        <Text type="secondary" ellipsis={{ tooltip: priceNames }}>
                            {priceNames}
                        </Text>
                    </div>
                );
            },
        },
        {
            title: 'Сумма / статус',
            key: 'summary',
            width: '18%',
            render: (_, record) => {
                const meta = SUPPLIER_ORDER_STATUS_META[record.status];
                return (
                    <div className="supplier-orders-cell">
                        <Text strong>{formatMoney(record.total_sum)} ₽</Text>
                        <span>{meta
                            ? <Tag color={meta.color}>{meta.label}</Tag>
                            : (record.status || '—')}</span>
                    </div>
                );
            },
        },
        {
            title: 'Ответ поставщика',
            key: 'response',
            width: '19%',
            render: (_, record) => {
                const rejected = Number(record.rejected_pct);
                const formatSum = (amount) => Number(amount || 0).toLocaleString(
                    'ru-RU', { maximumFractionDigits: 2 }
                );
                const rejectedColor = rejected >= 50
                    ? '#cf1322' : rejected >= 20 ? '#d46b08' : '#595959';
                return (
                    <div className="supplier-orders-cell">
                        <Tooltip title={
                            <div>
                                <div>Написал поставщик: {formatSum(record.rejected_by_supplier_sum)}</div>
                                <div>Ввёл менеджер: {formatSum(record.rejected_by_manager_sum)}</div>
                                <div>Не вошло в документы за 24 часа: {formatSum(record.rejected_by_document_timeout_sum)}</div>
                                {Number(record.rejected_by_other_sum || 0) > 0 && (
                                    <div>Без уточнённого источника: {formatSum(record.rejected_by_other_sum)}</div>
                                )}
                            </div>
                        }>
                            <span style={{ color: rejectedColor, fontWeight: 600, cursor: 'help' }}>
                                Отказ: {Number.isFinite(rejected) ? `${rejected.toFixed(1)}%` : '—'}
                            </span>
                        </Tooltip>
                        <Text type="secondary">
                            Ждём {record.awaiting_count || 0} · просрочено {record.overdue_count || 0}
                        </Text>
                    </div>
                );
            },
        },
        {
            title: 'Отправка',
            key: 'delivery',
            width: '23%',
            render: (_, record) => {
                let age = 'Отправка завершена';
                if (['NEW', 'SCHEDULED', 'ERROR'].includes(record.status)) {
                    const hours = Math.max(0, dayjs().diff(dayjs(record.created_at), 'hour'));
                    age = hours >= 24
                        ? `Ожидает ${Math.floor(hours / 24)} д ${hours % 24} ч`
                        : `Ожидает ${hours} ч`;
                }
                return (
                    <div className="supplier-orders-cell">
                        <Text>{age}</Text>
                        {record.sent_to_stub && (
                            <Text type="warning">Ушёл на заглушку, поставщик не видел</Text>
                        )}
                        {record.last_send_error ? (
                            <Text type="danger" ellipsis={{ tooltip: record.last_send_error }}>
                                {record.last_send_error}
                            </Text>
                        ) : <Text type="secondary">Ошибок нет</Text>}
                    </div>
                );
            },
        },
    ];

    const handleSendSelected = async () => {
        if (!selectedRowKeys.length) {
            message.warning('Выберите заказы');
            return;
        }
        const orderIds = Array.from(
            new Set(
                selectedRowKeys
                    .map((key) => {
                        if (typeof key === 'number') {
                            return key;
                        }
                        if (typeof key === 'string' && /^\d+$/.test(key)) {
                            return Number(key);
                        }
                        return Number.NaN;
                    })
                    .filter((value) => !Number.isNaN(value))
            )
        );
        if (!orderIds.length) {
            message.error(
                'Не удалось определить ID выбранных заказов. Обновите список и выберите заново.'
            );
            return;
        }
        setSendingSelected(true);
        try {
            const { data } = await sendSupplierOrders(orderIds);
            const sent = Number(data?.sent || 0);
            const failed = Number(data?.failed || 0);
            if (failed > 0) {
                message.warning(
                    `Отправка завершена: отправлено ${sent}, ошибок ${failed}`
                );
            } else {
                message.success(`Отправлено ${sent} заказов`);
            }
            setSelectedRowKeys([]);
            await fetchOrders(appliedFilters);
            setAttentionRevision(n => n + 1);
        } catch (err) {
            const detail = err?.response?.data?.detail;
            message.error(
                detail
                    || 'Ошибка отправки заказов'
            );
        } finally {
            setSendingSelected(false);
        }
    };

    const handleSendScheduled = async () => {
        setSendingScheduled(true);
        try {
            const { data } = await sendScheduledSupplierOrders();
            const sent = Number(data?.sent || 0);
            const failed = Number(data?.failed || 0);
            if (failed > 0) {
                message.warning(
                    `Плановая отправка: отправлено ${sent}, ошибок ${failed}`
                );
            } else {
                message.success(`Плановая отправка: отправлено ${sent}`);
            }
            await fetchOrders(appliedFilters);
            setAttentionRevision(n => n + 1);
        } catch (err) {
            const detail = err?.response?.data?.detail;
            message.error(
                detail
                    || 'Ошибка отправки запланированных заказов'
            );
        } finally {
            setSendingScheduled(false);
        }
    };

    const selectedOrdersCount = selectedRowKeys.length;

    const setItemFields = (index, fields) => {
        setFormState((prev) => {
            const items = prev.items.map((item, idx) => (
                idx === index ? { ...item, ...fields } : item
            ));
            return { ...prev, items };
        });
    };

    const updateItem = (index, field, value) => {
        if (field === 'oem') {
            setItemFields(index, {
                oem: value,
                brand: '',
                name: '',
                lookupResults: [],
            });
            return;
        }
        setItemFields(index, { [field]: value });
    };

    const applyLookupResults = (index, oemValue, results) => {
        setFormState((prev) => {
            const items = prev.items.map((item, idx) => {
                if (idx !== index) return item;
                if (item.oem.trim() !== oemValue) return item;
                if (!results.length) {
                    return { ...item, lookupResults: [] };
                }
                if (results.length === 1) {
                    const match = results[0];
                    return {
                        ...item,
                        brand: match.brand || '',
                        name: match.name || '',
                        lookupResults: [],
                    };
                }
                const existing =
                    item.brand &&
                    results.find((row) => row.brand === item.brand);
                return {
                    ...item,
                    brand: existing ? item.brand : '',
                    name: existing ? existing.name || '' : '',
                    lookupResults: results,
                };
            });
            return { ...prev, items };
        });
    };

    const handleOemBlur = async (index, rawValue) => {
        const normalized = rawValue?.trim();
        if (!normalized) {
            setItemFields(index, { lookupResults: [] });
            return;
        }
        try {
            const response = await getAutopartLookupByOem(normalized);
            const results = response?.data || [];
            applyLookupResults(index, normalized, results);
        } catch {
            message.error('Не удалось найти позиции по OEM');
        }
    };

    const handleBrandSelect = (index, brandValue) => {
        setFormState((prev) => {
            const items = prev.items.map((item, idx) => {
                if (idx !== index) return item;
                const match = (item.lookupResults || []).find(
                    (row) => row.brand === brandValue
                );
                return {
                    ...item,
                    brand: brandValue || '',
                    name: match?.name || '',
                };
            });
            return { ...prev, items };
        });
    };

    const addItemRow = () => {
        setFormState((prev) => ({
            ...prev,
            items: [
                ...prev.items,
                { oem: '', brand: '', name: '', quantity: 1, lookupResults: [] },
            ],
        }));
    };

    const removeItemRow = (index) => {
        setFormState((prev) => ({
            ...prev,
            items: prev.items.filter((_, idx) => idx !== index),
        }));
    };

    const handleCreateOrder = async () => {
        if (!formState.providerId) {
            message.warning('Выберите поставщика');
            return;
        }
        const cleanedItems = formState.items
            .map((item) => ({
                oem: item.oem.trim(),
                brand: item.brand.trim(),
                quantity: Number(item.quantity),
            }))
            .filter((item) => item.oem && item.brand && item.quantity > 0);
        if (!cleanedItems.length) {
            message.warning('Добавьте позиции');
            return;
        }
        setCreating(true);
        try {
            await createManualSupplierOrder({
                provider_id: formState.providerId,
                items: cleanedItems,
            });
            message.success('Заказ поставщику создан');
            setCreateOpen(false);
            setFormState({
                providerId: null,
                items: [{ oem: '', brand: '', name: '', quantity: 1, lookupResults: [] }],
            });
            fetchOrders(appliedFilters);
        } catch (err) {
            const detail =
                err?.response?.data?.detail ||
                'Не удалось создать заказ поставщику';
            message.error(detail);
        } finally {
            setCreating(false);
        }
    };

    return (
        <Card>
            <Title level={3}>Заказы поставщикам (из заказов клиентов)</Title>
            <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
                Партии собираются до ближайшей отсечки. Общее время задаётся в «Администрирование → Настройки»,
                индивидуальное — в карточке поставщика; индивидуальное имеет приоритет.
                Отказ учитывается только после явного ответа или отметки менеджера.
            </Text>
            <OrderAttentionBlock revision={attentionRevision} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                <Select
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    style={{ minWidth: 220 }}
                    placeholder="Поставщик"
                    value={filters.providerId}
                    onChange={(value) => setFilters((prev) => ({
                        ...prev, providerId: value || null,
                    }))}
                    options={(providers || []).map((provider) => ({
                        value: provider.id,
                        label: provider.name,
                    }))}
                />
                <Select
                    allowClear
                    style={{ minWidth: 180 }}
                    placeholder="Статус"
                    value={filters.status}
                    onChange={(value) => setFilters((prev) => ({
                        ...prev, status: value || null,
                    }))}
                    options={Object.entries(SUPPLIER_ORDER_STATUS_META).map(([value, meta]) => ({
                        value,
                        label: meta.label,
                    }))}
                />
                <RangePicker
                    value={
                        filters.dateRange
                            ? [
                                dayjs(filters.dateRange[0]),
                                dayjs(filters.dateRange[1]),
                            ]
                            : null
                    }
                    onChange={(values) => {
                        if (!values || values.length !== 2) {
                            setFilters((prev) => ({ ...prev, dateRange: null }));
                            return;
                        }
                        setFilters((prev) => ({
                            ...prev,
                            dateRange: [
                                values[0].format('YYYY-MM-DD'),
                                values[1].format('YYYY-MM-DD'),
                            ],
                        }));
                    }}
                    placeholder={['Дата от', 'Дата до']}
                />
                <InputNumber
                    placeholder="Сумма от"
                    min={0}
                    value={filters.totalSumMin}
                    onChange={(value) =>
                        setFilters((prev) => ({ ...prev, totalSumMin: value }))
                    }
                />
                <InputNumber
                    placeholder="Сумма до"
                    min={0}
                    value={filters.totalSumMax}
                    onChange={(value) =>
                        setFilters((prev) => ({ ...prev, totalSumMax: value }))
                    }
                />
                <InputNumber
                    placeholder="Отказ сумма от"
                    min={0}
                    value={filters.rejectedSumMin}
                    onChange={(value) =>
                        setFilters((prev) => ({ ...prev, rejectedSumMin: value }))
                    }
                />
                <InputNumber
                    placeholder="Отказ сумма до"
                    min={0}
                    value={filters.rejectedSumMax}
                    onChange={(value) =>
                        setFilters((prev) => ({ ...prev, rejectedSumMax: value }))
                    }
                />
                <Button
                    type="primary"
                    onClick={applyFilters}
                >
                    Применить
                </Button>
                <Button
                    onClick={() => {
                        const reset = { ...DEFAULT_FILTERS };
                        setFilters(reset);
                        setAppliedFilters(reset);
                        setCurrentPage(1);
                        writeListState(reset, 1);
                    }}
                >
                    Сбросить
                </Button>
            </div>
            <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
                <Button
                    type="primary"
                    onClick={handleSendSelected}
                    disabled={!selectedOrdersCount}
                    loading={sendingSelected}
                >
                    Отправить выбранные{selectedOrdersCount ? ` (${selectedOrdersCount})` : ''}
                </Button>
                <Button onClick={handleSendScheduled} loading={sendingScheduled}>
                    Отправить по расписанию
                </Button>
                <Button type="primary" onClick={() => setCreateOpen(true)}>
                    Создать заказ поставщику
                </Button>
            </div>
            <Table
                className="supplier-orders-table"
                loading={loading}
                dataSource={dataSource}
                columns={columns}
                tableLayout="fixed"
                rowSelection={{
                    selectedRowKeys,
                    onChange: (keys) => {
                        setSelectedRowKeys(
                            (keys || []).filter((key) => key !== null && key !== undefined)
                        );
                    },
                }}
                onRow={(record) => ({
                    onClick: (event) => {
                        if (
                            event.target.closest('button') ||
                            event.target.closest('input') ||
                            event.target.closest('.ant-select') ||
                            event.target.closest('.ant-checkbox-wrapper') ||
                            event.target.closest('.ant-checkbox') ||
                            event.target.closest('label')
                        ) {
                            return;
                        }
                        const returnTo = `${location.pathname}${location.search}`;
                        navigate(`/customer-orders/suppliers/${record.id}?returnTo=${encodeURIComponent(returnTo)}`);
                    },
                })}
                pagination={{
                    pageSize: 20,
                    current: currentPage,
                    onChange: (page) => {
                        setCurrentPage(page);
                        writeListState(appliedFilters, page);
                    },
                }}
            />
            <Modal
                title="Новый заказ поставщику"
                open={createOpen}
                onCancel={() => setCreateOpen(false)}
                onOk={handleCreateOrder}
                okText="Создать"
                cancelText="Отмена"
                confirmLoading={creating}
                width={900}
            >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                    <Select
                        allowClear
                        style={{ minWidth: 240 }}
                        placeholder="Поставщик"
                        value={formState.providerId}
                        onChange={(value) =>
                            setFormState((prev) => ({ ...prev, providerId: value || null }))
                        }
                        options={(providers || []).map((provider) => ({
                            value: provider.id,
                            label: provider.name,
                        }))}
                    />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {formState.items.map((item, index) => (
                        <div key={index} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <Input
                                placeholder="OEM"
                                value={item.oem}
                                onChange={(event) => updateItem(index, 'oem', event.target.value)}
                                onBlur={(event) => handleOemBlur(index, event.target.value)}
                                style={{ width: 160 }}
                            />
                            {item.lookupResults && item.lookupResults.length > 1 ? (
                                <Select
                                    allowClear
                                    placeholder="Бренд"
                                    value={item.brand || undefined}
                                    onChange={(value) => handleBrandSelect(index, value)}
                                    style={{ width: 220 }}
                                    options={item.lookupResults.map((row) => ({
                                        value: row.brand,
                                        label: row.name
                                            ? `${row.brand} — ${row.name}`
                                            : row.brand,
                                    }))}
                                />
                            ) : (
                                <Input
                                    placeholder="Бренд"
                                    value={item.brand}
                                    onChange={(event) => updateItem(index, 'brand', event.target.value)}
                                    style={{ width: 160 }}
                                />
                            )}
                            <Input
                                placeholder="Название"
                                value={item.name}
                                onChange={(event) => updateItem(index, 'name', event.target.value)}
                                style={{ width: 240 }}
                            />
                            <InputNumber
                                min={1}
                                placeholder="Кол-во"
                                value={item.quantity}
                                onChange={(value) => updateItem(index, 'quantity', value)}
                            />
                            <Button
                                danger
                                onClick={() => removeItemRow(index)}
                                disabled={formState.items.length === 1}
                            >
                                Удалить
                            </Button>
                        </div>
                    ))}
                </div>
                <div style={{ marginTop: 12 }}>
                    <Button onClick={addItemRow}>Добавить позицию</Button>
                </div>
            </Modal>
        </Card>
    );
};

export default CustomerSupplierOrdersPage;
