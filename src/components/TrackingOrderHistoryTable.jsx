import React, { useCallback, useMemo, useState } from 'react';
import {
    Button,
    InputNumber,
    Modal,
    Select,
    Table,
    Tag,
    Tooltip,
    Typography,
    message,
} from 'antd';
import { RedoOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { createOrderStatusMapping } from '../api/orderStatusMappings';
import { updateTrackingOrderItem } from '../api/orderTracking';

const SOURCE_LABELS = {
    supplier: { color: 'green', label: 'Прайс' },
    site: { color: 'blue', label: 'Сайт' },
};

const { Text } = Typography;

const STATUS_COLORS = {
    NEW: 'default',
    SCHEDULED: 'default',
    SENT: 'blue',
    ERROR: 'red',
    ORDERED: 'blue',
    PROCESSING: 'gold',
    CONFIRMED: 'cyan',
    ARRIVED: 'green',
    SHIPPED: 'green',
    REFUSAL: 'red',
    REMOVED: 'default',
    TRANSIT: 'orange',
    ACCEPTED: 'lime',
    RETURNED: 'orange',
    FAILED: 'red',
    DELIVERED: 'green',
    CANCELLED: 'red',
};

const STATUS_LABELS = {
    NEW: 'Новый',
    SCHEDULED: 'Запланирован',
    SENT: 'Отправлен',
    ERROR: 'Ошибка',
    ORDERED: 'В заказе',
    PROCESSING: 'Обрабатывается',
    CONFIRMED: 'Подтвержден',
    ARRIVED: 'Прибыл',
    SHIPPED: 'Выдан',
    REFUSAL: 'Отказ',
    REMOVED: 'Снят',
    TRANSIT: 'В пути',
    ACCEPTED: 'Принят',
    RETURNED: 'Возврат',
    FAILED: 'Ошибка',
    DELIVERED: 'Получено',
    CANCELLED: 'Отменен',
};

const STATUS_OPTIONS_BY_SOURCE = {
    supplier: ['NEW', 'SCHEDULED', 'SENT', 'ERROR', 'REMOVED'],
    site: [
        'ORDERED',
        'PROCESSING',
        'CONFIRMED',
        'TRANSIT',
        'ACCEPTED',
        'ARRIVED',
        'SHIPPED',
        'REFUSAL',
        'RETURNED',
        'REMOVED',
        'ERROR',
    ],
};

const formatDateTime = (value) => {
    if (!value) {
        return '—';
    }
    return dayjs(value).format('DD.MM.YY HH:mm');
};

const formatMoney = (value) => {
    if (value === null || value === undefined) {
        return '—';
    }
    const number = Number(value);
    if (Number.isNaN(number)) {
        return '—';
    }
    return number.toFixed(2);
};

const formatLeadTime = (record) => {
    if (record.actual_lead_days !== null && record.actual_lead_days !== undefined) {
        return `Факт ${record.actual_lead_days} дн`;
    }
    if (
        record.min_delivery_day !== null &&
        record.min_delivery_day !== undefined &&
        record.max_delivery_day !== null &&
        record.max_delivery_day !== undefined
    ) {
        return `${record.min_delivery_day}-${record.max_delivery_day} дн`;
    }
    if (record.min_delivery_day !== null && record.min_delivery_day !== undefined) {
        return `от ${record.min_delivery_day} дн`;
    }
    if (record.max_delivery_day !== null && record.max_delivery_day !== undefined) {
        return `до ${record.max_delivery_day} дн`;
    }
    return '—';
};

const formatLeadTimeCompact = (record) => {
    if (record.actual_lead_days !== null && record.actual_lead_days !== undefined) {
        return `${record.actual_lead_days} д`;
    }
    if (
        record.min_delivery_day !== null &&
        record.min_delivery_day !== undefined &&
        record.max_delivery_day !== null &&
        record.max_delivery_day !== undefined
    ) {
        return `${record.min_delivery_day}-${record.max_delivery_day} д`;
    }
    if (record.min_delivery_day !== null && record.min_delivery_day !== undefined) {
        return `от ${record.min_delivery_day} д`;
    }
    if (record.max_delivery_day !== null && record.max_delivery_day !== undefined) {
        return `до ${record.max_delivery_day} д`;
    }
    return '—';
};

const buildStatusOptions = (sourceType) =>
    (STATUS_OPTIONS_BY_SOURCE[sourceType] || []).map((value) => ({
        value,
        label: STATUS_LABELS[value] || value,
    }));

const SUCCESS_STATUSES = new Set([
    'ACCEPTED',
    'ARRIVED',
    'SHIPPED',
    'DELIVERED',
]);
const PROGRESS_STATUSES = new Set([
    'NEW',
    'SCHEDULED',
    'SENT',
    'ORDERED',
    'PROCESSING',
    'CONFIRMED',
    'TRANSIT',
]);
const WARNING_STATUSES = new Set([
    'RETURNED',
    'REMOVED',
]);
const ERROR_STATUSES = new Set([
    'REFUSAL',
    'ERROR',
    'FAILED',
    'CANCELLED',
]);

const getRowStatusClass = (status) => {
    if (SUCCESS_STATUSES.has(status)) {
        return 'tracking-orders-row-success';
    }
    if (ERROR_STATUSES.has(status)) {
        return 'tracking-orders-row-error';
    }
    if (WARNING_STATUSES.has(status)) {
        return 'tracking-orders-row-warning';
    }
    if (PROGRESS_STATUSES.has(status)) {
        return 'tracking-orders-row-progress';
    }
    return '';
};

const TrackingOrderHistoryTable = ({
    rows,
    loading = false,
    compact = false,
    showOem = true,
    allowEdit = false,
    allowStatusMappingSuggestion = false,
    onUpdated,
    onReorder,
    emptyText = 'История заказов пока пуста',
}) => {
    const [drafts, setDrafts] = useState({});
    const [savingKey, setSavingKey] = useState(null);
    const [reorderingKey, setReorderingKey] = useState(null);

    const suggestStatusMapping = useCallback((record, nextStatus) => {
        if (
            !allowStatusMappingSuggestion ||
            !record?.needs_status_mapping ||
            !record?.external_status_raw ||
            record.source_type !== 'site' ||
            !nextStatus
        ) {
            return;
        }
        const sourceKey = record.external_status_source || 'DRAGONZAP_SITE';
        Modal.confirm({
            title: 'Запомнить этот внешний статус?',
            content: (
                <div>
                    <div>
                        Внешний статус «{record.external_status_raw}» сейчас не
                        сопоставлен. Создать правило, чтобы в следующий раз он
                        автоматически становился «{STATUS_LABELS[nextStatus] || nextStatus}»?
                    </div>
                    <div style={{ marginTop: 8, color: '#64748b' }}>
                        Правило будет применено к источнику {sourceKey}
                        {record.provider_name ? ` и поставщику ${record.provider_name}` : ''}.
                    </div>
                </div>
            ),
            okText: 'Создать правило',
            cancelText: 'Только изменить эту строку',
            async onOk() {
                try {
                    await createOrderStatusMapping({
                        source_key: sourceKey,
                        provider_id: record.provider_id || null,
                        raw_status: record.external_status_raw,
                        match_mode: 'EXACT',
                        internal_order_status: nextStatus,
                        priority: 100,
                        is_active: true,
                        apply_existing: true,
                        notes: 'Создано из истории заказов в поиске по артикулу',
                    });
                    message.success('Правило статуса создано');
                    if (onUpdated) {
                        onUpdated();
                    }
                } catch (error) {
                    const detail = error?.response?.data?.detail;
                    message.error(detail || 'Не удалось создать правило статуса');
                }
            },
        });
    }, [allowStatusMappingSuggestion, onUpdated]);

    const updateDraft = useCallback((rowKey, patch) => {
        setDrafts((prev) => ({
            ...prev,
            [rowKey]: {
                ...prev[rowKey],
                ...patch,
            },
        }));
    }, []);

    const handleSave = useCallback(
        async (
            record,
            extraPatch = {},
            { notifyIfNoChanges = true } = {}
        ) => {
            const rowKey = `${record.source_type}:${record.item_id}`;
            const draft = {
                ...(drafts[rowKey] || {}),
                ...extraPatch,
            };
            const payload = {};
            if (
                draft.status !== undefined &&
                draft.status !== (record.order_status || record.current_status)
            ) {
                payload.status = draft.status;
            }
            if (
                draft.received_quantity !== undefined &&
                Number(draft.received_quantity) !==
                    Number(record.received_quantity ?? 0)
            ) {
                payload.received_quantity = Number(draft.received_quantity);
            }
            if (!Object.keys(payload).length) {
                if (notifyIfNoChanges) {
                    message.info('Нет изменений для сохранения');
                }
                return;
            }
            setSavingKey(rowKey);
            try {
                await updateTrackingOrderItem(
                    record.source_type,
                    record.item_id,
                    payload
                );
                message.success('Данные заказа обновлены');
                setDrafts((prev) => {
                    const next = { ...prev };
                    delete next[rowKey];
                    return next;
                });
                if (onUpdated) {
                    onUpdated();
                }
                if (payload.status) {
                    suggestStatusMapping(record, payload.status);
                }
            } catch (error) {
                const detail = error?.response?.data?.detail;
                message.error(detail || 'Не удалось обновить заказ');
            } finally {
                setSavingKey(null);
            }
        },
        [drafts, onUpdated, suggestStatusMapping]
    );

    const columns = useMemo(() => {
        const baseColumns = [
            {
                title: '',
                dataIndex: 'source_type',
                key: 'source_type',
                width: compact ? 58 : 86,
                render: (value) => {
                    const meta = SOURCE_LABELS[value] || {
                        color: 'default',
                        label: value || '—',
                    };
                    return <Tag color={meta.color}>{meta.label}</Tag>;
                },
            },
            {
                title: 'Когда',
                dataIndex: 'created_at',
                key: 'created_at',
                width: compact ? 84 : 128,
                render: formatDateTime,
            },
        ];

        if (showOem) {
            if (compact) {
                baseColumns.push({
                    title: 'Позиция',
                    key: 'position',
                    width: 146,
                    render: (_, record) => (
                        <div style={{ minWidth: 0 }}>
                            <div
                                style={{
                                    fontWeight: 600,
                                    lineHeight: 1.2,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                }}
                            >
                                {record.oem_number || '—'}
                            </div>
                            <div
                                style={{
                                    color: '#64748b',
                                    fontSize: 11,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                }}
                            >
                                {record.brand_name || '—'}
                            </div>
                        </div>
                    ),
                });
            } else {
                baseColumns.push({
                    title: 'OEM',
                    dataIndex: 'oem_number',
                    key: 'oem_number',
                    width: 132,
                    ellipsis: true,
                });
            }
        }

        baseColumns.push(
            ...(!compact
                ? [{
                    title: 'Бренд',
                    dataIndex: 'brand_name',
                    key: 'brand_name',
                    width: 116,
                    ellipsis: true,
                    render: (value) => value || '—',
                }]
                : []),
            {
                title: 'Наименование',
                dataIndex: 'autopart_name',
                key: 'autopart_name',
                width: compact ? 138 : 220,
                ellipsis: true,
                render: (value) =>
                    value ? (
                        <Tooltip title={value}>
                            <span>{value}</span>
                        </Tooltip>
                    ) : '—',
            },
            {
                title: 'Где / кто',
                key: 'provider_summary',
                width: compact ? 126 : 228,
                render: (_, record) => {
                    const providerName = record.provider_name || '—';
                    const orderedBy = record.ordered_by_email || 'Система';
                    return (
                        <Tooltip
                            title={
                                <div>
                                    <div>{providerName}</div>
                                    <div>{orderedBy}</div>
                                </div>
                            }
                        >
                            <div className="tracking-orders-provider-cell">
                                <div className="tracking-orders-provider-name">
                                    {providerName}
                                </div>
                                <div className="tracking-orders-provider-user">
                                    {orderedBy}
                                </div>
                            </div>
                        </Tooltip>
                    );
                },
            },
            {
                title: 'Цена',
                dataIndex: 'price',
                key: 'price',
                width: compact ? 66 : 88,
                render: formatMoney,
            },
            {
                title: 'Заказ',
                dataIndex: 'ordered_quantity',
                key: 'ordered_quantity',
                width: compact ? 54 : 82,
            },
            {
                title: (
                    <Tooltip title="Сколько фактически получили по этой строке">
                        <span>{compact ? 'Получ.' : 'Получено'}</span>
                    </Tooltip>
                ),
                dataIndex: 'received_quantity',
                key: 'received_quantity',
                width: compact ? 72 : 110,
                render: (value, record) => {
                    if (!allowEdit) {
                        if (value === null || value === undefined) {
                            return '—';
                        }
                        return value;
                    }
                    const rowKey = `${record.source_type}:${record.item_id}`;
                    if (
                        record.source_type === 'site' &&
                        (record.current_status || '').trim()
                    ) {
                        const title = (
                            'Количество обычно подставляется автоматически '
                            + 'при статусе "Прибыл" или "Выдан". Если факт '
                            + 'отличается, здесь можно поправить вручную.'
                        );
                        return (
                            <Tooltip title={title}>
                                <InputNumber
                                    min={0}
                                    placeholder="0"
                                    value={
                                        drafts[rowKey]?.received_quantity ??
                                        record.received_quantity
                                    }
                                    size="small"
                                    style={{ width: '100%' }}
                                    disabled={savingKey === rowKey}
                                    onChange={(next) =>
                                        updateDraft(rowKey, {
                                            received_quantity: next,
                                        })
                                    }
                                    onBlur={() => {
                                        void handleSave(
                                            record,
                                            {},
                                            { notifyIfNoChanges: false }
                                        );
                                    }}
                                />
                            </Tooltip>
                        );
                    }
                    return (
                        <InputNumber
                            min={0}
                            placeholder="0"
                            value={
                                drafts[rowKey]?.received_quantity ??
                                record.received_quantity
                            }
                            size="small"
                            style={{ width: '100%' }}
                            disabled={savingKey === rowKey}
                            onChange={(next) =>
                                updateDraft(rowKey, {
                                    received_quantity: next,
                                })
                            }
                            onBlur={() => {
                                void handleSave(
                                    record,
                                    {},
                                    { notifyIfNoChanges: false }
                                );
                            }}
                        />
                    );
                },
            },
            {
                title: 'Срок',
                key: 'lead_time',
                width: compact ? 66 : 114,
                render: (_, record) =>
                    compact
                        ? formatLeadTimeCompact(record)
                        : formatLeadTime(record),
            },
            {
                title: 'Статус',
                dataIndex: 'current_status',
                key: 'current_status',
                width: compact ? 132 : 210,
                render: (value, record) => {
                    const statusTag = (
                        <Tag color={STATUS_COLORS[value] || 'default'}>
                            {STATUS_LABELS[value] || value || '—'}
                        </Tag>
                    );
                    const externalHint = record.external_status_raw && !compact ? (
                        <div
                            style={{
                                marginTop: 4,
                                fontSize: 11,
                                lineHeight: 1.3,
                            }}
                        >
                            {record.needs_status_mapping ? (
                                <Tag color="gold" style={{ marginBottom: 4 }}>
                                    Нужно сопоставление
                                </Tag>
                            ) : null}
                            <Tooltip title={record.external_status_raw}>
                                <Text type="secondary" ellipsis>
                                    Внешний: {record.external_status_raw}
                                </Text>
                            </Tooltip>
                        </div>
                    ) : null;

                    if (!allowEdit) {
                        const className = value ? getRowStatusClass(value) : '';
                        return (
                            <Tooltip
                                title={
                                    <div>
                                        <div>
                                            {record.source_type === 'site'
                                                ? 'Статус синхронизируется с Dragonzap автоматически'
                                                : 'Статус ведется внутри программы'}
                                        </div>
                                        {record.external_status_raw ? (
                                            <div>
                                                Внешний: {record.external_status_raw}
                                            </div>
                                        ) : null}
                                    </div>
                                }
                            >
                                <div className={className}>
                                    {statusTag}
                                    {externalHint}
                                </div>
                            </Tooltip>
                        );
                    }
                    const rowKey = `${record.source_type}:${record.item_id}`;
                    const options = buildStatusOptions(record.source_type);
                    const currentValue = (
                        drafts[rowKey]?.status ??
                        record.order_status ??
                        record.current_status
                    );
                    const selectOptions = options.some(
                        (option) => option.value === currentValue
                    ) || !currentValue
                        ? options
                        : [
                            {
                                value: currentValue,
                                label: STATUS_LABELS[currentValue] || currentValue,
                            },
                            ...options,
                        ];
                    const statusSelect = (
                        <Select
                            size="small"
                            style={{ width: '100%' }}
                            value={currentValue}
                            options={selectOptions}
                            disabled={savingKey === rowKey}
                            onChange={(next) => {
                                updateDraft(rowKey, { status: next });
                                void handleSave(record, { status: next });
                            }}
                        />
                    );
                    if (record.source_type === 'site') {
                        return (
                            <Tooltip
                                title={
                                    <div>
                                        <div>
                                            Статус обычно синхронизируется с
                                            Dragonzap автоматически. Ручное
                                            изменение сохраняет текущую строку,
                                            но следующая синхронизация может
                                            снова обновить её.
                                        </div>
                                        {record.external_status_raw ? (
                                            <div>Внешний: {record.external_status_raw}</div>
                                        ) : null}
                                    </div>
                                }
                            >
                                <div>
                                    {statusSelect}
                                    {externalHint}
                                </div>
                            </Tooltip>
                        );
                    }
                    return (
                        <div>
                            {statusSelect}
                            {externalHint}
                        </div>
                    );
                },
            }
        );

        if (onReorder) {
            baseColumns.push({
                title: '',
                key: 'reorder_action',
                width: compact ? 92 : 140,
                render: (_, record) => {
                    const rowKey = `${record.source_type}:${record.item_id}`;
                    return (
                        <Button
                            size="small"
                            type="primary"
                            icon={<RedoOutlined />}
                            loading={reorderingKey === rowKey}
                            onClick={async () => {
                                setReorderingKey(rowKey);
                                try {
                                    await onReorder(record);
                                } finally {
                                    setReorderingKey(null);
                                }
                            }}
                        >
                            {compact ? 'Повтор' : 'Перезаказать'}
                        </Button>
                    );
                },
            });
        }

        return baseColumns;
    }, [
        allowEdit,
        compact,
        drafts,
        handleSave,
        onReorder,
        reorderingKey,
        savingKey,
        showOem,
        updateDraft,
    ]);

    return (
        <Table
            rowKey={(record) => `${record.source_type}:${record.item_id}`}
            columns={columns}
            dataSource={rows}
            loading={loading}
            className={`tracking-orders-table${compact ? ' tracking-orders-table-compact' : ''}`}
            size="small"
            pagination={{ pageSize: compact ? 8 : 20, showSizeChanger: false }}
            tableLayout="fixed"
            scroll={{ x: compact ? 790 : 1080 }}
            locale={{ emptyText }}
            rowClassName={(record) => getRowStatusClass(record.current_status)}
        />
    );
};

export default TrackingOrderHistoryTable;
