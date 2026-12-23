import React, { useCallback, useEffect, useRef, useState } from 'react';
import OneCState from './OneCState';
import {
    Alert,
    Badge,
    Button,
    Card,
    Col,
    DatePicker,
    Form,
    Input,
    Modal,
    Popconfirm,
    Row,
    Select,
    Space,
    Table,
    Tag,
    Tooltip,
    Typography,
    message,
} from 'antd';
import {
    CheckCircleOutlined,
    DeleteOutlined,
    ExportOutlined,
    EyeOutlined,
    FilterOutlined,
    PlusOutlined,
    ReloadOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { searchAutopartsByOem } from '../api/autoparts';
import { fetchAllCustomersBrief } from '../api/customers';
import {
    bulkSyncShipments,
    createShipment,
    deleteShipment,
    exportShipments,
    listShipments,
    syncShipment,
} from '../api/inventory';
import { getAllProviders } from '../api/providers';
import {
    getDiadocShipmentsOutboundReadiness,
    listDiadocOutboundDocuments,
} from '../api/diadoc';
import { getWarehouses } from '../api/storage';
import useAuth from '../context/useAuth';

const { Title, Text } = Typography;
const { Option } = Select;
const { RangePicker } = DatePicker;

// ── Constants ─────────────────────────────────────────────────────────────────

const STATUS_COLORS = { draft: 'default', posted: 'success', cancelled: 'error', imported: 'purple' };
const STATUS_LABELS = { draft: 'Черновик', posted: 'Проведён', cancelled: 'Отменён', imported: 'Из Диадока' };

const fmtDate = (d) => (d ? dayjs(d).format('DD.MM.YYYY HH:mm') : '—');

// ── CreateShipmentModal ───────────────────────────────────────────────────────

const CreateShipmentModal = ({ open, onClose, onCreated }) => {
    const [form]                         = Form.useForm();
    const [saving, setSaving]           = useState(false);
    const [warehouses, setWarehouses]   = useState([]);

    useEffect(() => {
        if (!open) return;
        form.resetFields();
        getWarehouses({ limit: 200 })
            .then((res) =>
                setWarehouses(
                    (res.data?.items || res.data || []).map((w) => ({
                        value: w.id,
                        label: w.name,
                    }))
                )
            )
            .catch(() => {});
    }, [open, form]);

    const handleSubmit = async () => {
        let values;
        try { values = await form.validateFields(); }
        catch { return; }
        setSaving(true);
        try {
            const res = await createShipment({
                doc_number:  values.doc_number  || null,
                warehouse_id: values.warehouse_id || null,
                reason:      values.reason       || null,
                notes:       values.notes        || null,
            });
            message.success('Накладная создана');
            onCreated(res.data.id);
            onClose();
        } catch (err) {
            message.error(err?.response?.data?.detail || 'Ошибка создания');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open={open}
            title="Новая накладная на отгрузку"
            onCancel={onClose}
            onOk={handleSubmit}
            okText="Создать"
            cancelText="Отмена"
            confirmLoading={saving}
            width={520}
        >
            <Form form={form} layout="vertical">
                <Row gutter={12}>
                    <Col span={12}>
                        <Form.Item name="doc_number" label="Номер документа">
                            <Input placeholder="Авто если пусто" />
                        </Form.Item>
                    </Col>
                    <Col span={12}>
                        <Form.Item name="warehouse_id" label="Склад">
                            <Select
                                allowClear
                                placeholder="Выберите склад"
                                options={warehouses}
                            />
                        </Form.Item>
                    </Col>
                </Row>
                <Form.Item name="reason" label="Причина отгрузки">
                    <Input placeholder="Например: продажа клиенту" />
                </Form.Item>
                <Form.Item name="notes" label="Примечание">
                    <Input.TextArea rows={2} />
                </Form.Item>
            </Form>
        </Modal>
    );
};

// ── Main Page ─────────────────────────────────────────────────────────────────

const SYNC_COLORS = { pending: 'warning', synced: 'success', error: 'error' };
const SYNC_LABELS = { pending: 'Ожидает', synced: 'Синхр.', error: 'Ошибка' };
const DIADOC_COLORS = { draft: 'default', sent: 'success', error: 'error' };
const DIADOC_LABELS = { draft: 'Черновик', sent: 'Отправлен', error: 'Ошибка' };

const ShipmentsPage = ({ title = 'Накладные на отгрузку' }) => {
    const { user } = useAuth();
    const navigate                         = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const [data, setData]                 = useState([]);
    const [loading, setLoading]           = useState(false);
    const [total, setTotal]               = useState(0);
    const [page, setPage]                 = useState(1);
    const [pageSize, setPageSize]         = useState(50);
    const [createOpen, setCreateOpen]     = useState(false);
    const [filters, setFilters]           = useState({});
    const [selectedRows, setSelectedRows] = useState([]);
    const [syncing, setSyncing]           = useState({});
    const [diadocByShipmentId, setDiadocByShipmentId] = useState({});
    const [diadocReadinessByShipmentId, setDiadocReadinessByShipmentId] = useState({});
    const [customerOptions, setCustomerOptions] = useState([]);
    const [providerOptions, setProviderOptions] = useState([]);
    const [autopartOptions, setAutopartOptions] = useState([]);
    const [searchingAutopart, setSearchingAutopart] = useState(false);
    const searchTimer = useRef(null);
    const [filterForm]               = Form.useForm();
    const canUseDiadoc = user?.role === 'admin';

    useEffect(() => {
        Promise.all([
            fetchAllCustomersBrief(),
            getAllProviders({ page_size: 100 }),
        ])
            .then(([customersResponse, providers]) => {
                const customers = customersResponse || [];
                setCustomerOptions(
                    (customers || []).map((customer) => ({
                        value: customer.id,
                        label: customer.name,
                    }))
                );
                setProviderOptions(
                    (providers || []).map((provider) => ({
                        value: provider.id,
                        label: provider.name,
                    }))
                );
            })
            .catch(() => {});
    }, []);

    useEffect(() => {
        const parsedFilters = {
            status: searchParams.get('status') || undefined,
            doc_number: searchParams.get('doc_number') || undefined,
            customer_id: searchParams.get('customer_id')
                ? Number(searchParams.get('customer_id'))
                : undefined,
            provider_id: searchParams.get('provider_id')
                ? Number(searchParams.get('provider_id'))
                : undefined,
            autopart_id: searchParams.get('autopart_id')
                ? Number(searchParams.get('autopart_id'))
                : undefined,
            posted_from: searchParams.get('posted_from') || undefined,
            posted_to: searchParams.get('posted_to') || undefined,
        };
        filterForm.setFieldsValue({
            status: parsedFilters.status,
            doc_number: parsedFilters.doc_number,
            customer_id: parsedFilters.customer_id,
            provider_id: parsedFilters.provider_id,
            autopart_id: parsedFilters.autopart_id,
            posted_range: (
                parsedFilters.posted_from && parsedFilters.posted_to
                    ? [dayjs(parsedFilters.posted_from), dayjs(parsedFilters.posted_to)]
                    : undefined
            ),
        });
        setFilters(parsedFilters);
        setPage(1);
    }, [searchParams, filterForm]);

    const loadDiadocStatuses = useCallback(async (shipmentRows = []) => {
        if (!canUseDiadoc) {
            setDiadocByShipmentId({});
            return;
        }
        const shipmentIds = new Set(
            (shipmentRows || [])
                .map((row) => Number(row?.id))
                .filter((value) => Number.isFinite(value))
        );
        if (!shipmentIds.size) {
            setDiadocByShipmentId({});
            return;
        }
        try {
            const response = await listDiadocOutboundDocuments({
                source_type: 'shipment_document',
                limit: 300,
            });
            const mapping = {};
            (response.data || []).forEach((doc) => {
                const shipmentId = Number(doc?.source_id);
                if (!shipmentIds.has(shipmentId) || mapping[shipmentId]) return;
                mapping[shipmentId] = doc;
            });
            setDiadocByShipmentId(mapping);
        } catch (err) {
            console.error('Failed to load Diadoc shipment statuses', err);
        }
    }, [canUseDiadoc]);

    const loadDiadocReadiness = useCallback(async (shipmentRows = []) => {
        if (!canUseDiadoc) {
            setDiadocReadinessByShipmentId({});
            return;
        }
        // Импортные реализации (из УПД Диадока) уже оформлены вне системы:
        // «готовность к отправке» для них не считается (иначе всегда «не готов»,
        // потому что документ не проведён у нас).
        const shipmentIds = (shipmentRows || [])
            .filter((row) => row?.status !== 'imported')
            .map((row) => Number(row?.id))
            .filter((value) => Number.isFinite(value));
        if (!shipmentIds.length) {
            setDiadocReadinessByShipmentId({});
            return;
        }
        try {
            const response = await getDiadocShipmentsOutboundReadiness(shipmentIds);
            const mapping = {};
            (response.data || []).forEach((row) => {
                const shipmentId = Number(row?.shipment_id);
                if (!Number.isFinite(shipmentId)) return;
                mapping[shipmentId] = row;
            });
            setDiadocReadinessByShipmentId(mapping);
        } catch (err) {
            console.error('Failed to load Diadoc shipment readiness', err);
            setDiadocReadinessByShipmentId({});
        }
    }, [canUseDiadoc]);

    const fetchData = useCallback(async (pg = page, ps = pageSize, flt = filters) => {
        setLoading(true);
        try {
            const params = {
                offset:  (pg - 1) * ps,
                limit: ps,
                ...Object.fromEntries(
                    Object.entries(flt).filter(([, v]) => v !== undefined && v !== null && v !== '')
                ),
            };
            const res = await listShipments(params);
            const payload = res.data;
            const items = Array.isArray(payload) ? payload : (payload.items || []);
            setData(items);
            loadDiadocStatuses(items);
            loadDiadocReadiness(items);
            setTotal(Number(res.headers?.['x-total-count'] ?? (
                Array.isArray(payload) ? payload.length : (payload.total || 0)
            )));
        } catch {
            message.error('Ошибка загрузки накладных');
        } finally {
            setLoading(false);
        }
    }, [page, pageSize, filters, loadDiadocReadiness, loadDiadocStatuses]);

    useEffect(() => { fetchData(); }, [fetchData]);

    const handleAutopartSearch = (query) => {
        clearTimeout(searchTimer.current);
        if (!query || query.length < 2) {
            setAutopartOptions([]);
            return;
        }
        searchTimer.current = setTimeout(async () => {
            setSearchingAutopart(true);
            try {
                const response = await searchAutopartsByOem(query, 30);
                setAutopartOptions(
                    (response.data || []).map((part) => ({
                        value: part.id,
                        label: `${part.oem_number} — ${part.name}${part.brand_name ? ` [${part.brand_name}]` : ''}`,
                    }))
                );
            } catch {
                setAutopartOptions([]);
            } finally {
                setSearchingAutopart(false);
            }
        }, 250);
    };

    const applyFilters = () => {
        const vals = filterForm.getFieldsValue();
        const newFilters = {
            status:     vals.status || undefined,
            doc_number: vals.doc_number || undefined,
            customer_id: vals.customer_id || undefined,
            provider_id: vals.provider_id || undefined,
            autopart_id: vals.autopart_id || undefined,
            posted_from: vals.posted_range?.[0]
                ? vals.posted_range[0].startOf('day').toISOString()
                : undefined,
            posted_to: vals.posted_range?.[1]
                ? vals.posted_range[1].endOf('day').toISOString()
                : undefined,
        };
        const nextSearch = {};
        Object.entries(newFilters).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== '') {
                nextSearch[key] = String(value);
            }
        });
        setSearchParams(nextSearch);
    };

    const resetFilters = () => {
        filterForm.resetFields();
        setAutopartOptions([]);
        setSearchParams({});
    };

    const handleDelete = async (id) => {
        try {
            await deleteShipment(id);
            message.success('Накладная удалена');
            fetchData();
        } catch (err) {
            message.error(err?.response?.data?.detail || 'Ошибка удаления');
        }
    };

    const handleCreated = (newId) => {
        navigate(`/warehouse/shipments/${newId}`);
    };

    const handleSyncOne = async (record) => {
        setSyncing((prev) => ({ ...prev, [record.id]: true }));
        try {
            await syncShipment(record.id, { sync_status: 'synced' });
            message.success('Статус синхронизации обновлён');
            fetchData();
        } catch (err) {
            message.error(err?.response?.data?.detail || 'Ошибка');
        } finally {
            setSyncing((prev) => ({ ...prev, [record.id]: false }));
        }
    };

    const handleBulkSync = async () => {
        if (!selectedRows.length) { message.warning('Выберите строки'); return; }
        try {
            const res = await bulkSyncShipments({
                items: selectedRows.map((id) => ({ shipment_id: id, sync_status: 'synced' })),
            });
            message.success(`Обновлено: ${res.data.updated ?? selectedRows.length}`);
            setSelectedRows([]);
            fetchData();
        } catch (err) {
            message.error(err?.response?.data?.detail || 'Ошибка');
        }
    };

    const handleExport1c = async () => {
        try {
            const res = await exportShipments({ sync_status: 'pending', limit: 500 });
            const items = res.data?.items || res.data || [];
            const json = JSON.stringify(items, null, 2);
            const blob = new Blob([json], { type: 'application/json' });
            const url  = URL.createObjectURL(blob);
            const a    = document.createElement('a');
            a.href     = url;
            a.download = `shipments_export_${dayjs().format('YYYYMMDD_HHmm')}.json`;
            a.click();
            URL.revokeObjectURL(url);
            message.success(`Экспортировано: ${items.length} накладных`);
        } catch {
            message.error('Ошибка экспорта');
        }
    };

    const oneLine = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 };
    const money = (v) => Number(v || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const diadocCell = (row) => {
        if (row.status === 'imported') {
            return row.source_diadoc_document_id ? (
                <Button
                    type="link"
                    size="small"
                    style={{ padding: 0, height: 'auto', fontSize: 12 }}
                    onClick={(e) => { e.stopPropagation(); navigate(`/documents/diadoc?tab=outbound&outgoingId=${row.source_diadoc_document_id}`); }}
                >
                    УПД в Диадоке #{row.source_diadoc_document_id}
                </Button>
            ) : <Text type="secondary" style={{ fontSize: 12 }}>УПД в Диадоке</Text>;
        }
        const diadocDoc = diadocByShipmentId[row.id];
        const readiness = diadocReadinessByShipmentId[row.id];
        const readinessTag = readiness ? (
            readiness.ready_formalized ? (
                <Tag color="success" style={{ margin: 0, fontSize: 11 }}>УПД готов</Tag>
            ) : readiness.ready_nonformalized ? (
                <Tag color="gold" style={{ margin: 0, fontSize: 11 }}>Только черновик</Tag>
            ) : (
                <Tag style={{ margin: 0, fontSize: 11 }}>Не готов</Tag>
            )
        ) : null;
        if (!diadocDoc) return readinessTag || null;
        return (
            <Space size={4} wrap={false}>
                <Tag color={DIADOC_COLORS[diadocDoc.status] || 'default'} style={{ margin: 0, fontSize: 11 }}>
                    {DIADOC_LABELS[diadocDoc.status] || diadocDoc.status}
                </Tag>
                <Button
                    type="link"
                    size="small"
                    style={{ padding: 0, height: 'auto', fontSize: 12 }}
                    onClick={(e) => { e.stopPropagation(); navigate(`/documents/diadoc?tab=outbound&outgoingId=${diadocDoc.id}`); }}
                >
                    #{diadocDoc.id}
                </Button>
            </Space>
        );
    };

    const columns = [
        {
            title: 'Номер',
            dataIndex: 'doc_number',
            width: 134,
            render: (num, row) => (
                <Button type="link" size="small" style={{ padding: 0 }} onClick={() => navigate(`/warehouse/shipments/${row.id}`)}>
                    {num || `#${row.id}`}
                </Button>
            ),
        },
        {
            title: 'Дата',
            dataIndex: 'doc_date',
            width: 92,
            render: (v, row) => (
                <div style={{ whiteSpace: 'nowrap' }}>
                    <div>{v ? dayjs(v).format('DD.MM.YYYY') : '—'}</div>
                    {row.posted_at && (
                        <Tooltip title={`Проведён ${fmtDate(row.posted_at)}`}>
                            <div style={{ fontSize: 11, color: '#8c8c8c' }}>пров. {dayjs(row.posted_at).format('DD.MM')}</div>
                        </Tooltip>
                    )}
                </div>
            ),
        },
        {
            title: 'Клиент',
            dataIndex: 'customer_name',
            render: (v, row) => {
                const sub = [row.warehouse_name, row.reason].filter(Boolean).join(' · ');
                return (
                    <div style={{ minWidth: 0 }}>
                        <Tooltip title={v}>
                            <div style={oneLine}>{v || <Text type="secondary">—</Text>}</div>
                        </Tooltip>
                        {sub && (
                            <Tooltip title={sub}>
                                <div style={{ ...oneLine, fontSize: 11, color: '#8c8c8c' }}>{sub}</div>
                            </Tooltip>
                        )}
                    </div>
                );
            },
        },
        {
            title: 'Заказ',
            dataIndex: 'customer_order_ids',
            width: 86,
            render: (values, row) => {
                const ids = values?.length ? values : (
                    row.customer_order_id ? [row.customer_order_id] : []
                );
                return ids.length
                    ? <Space wrap size={0}>{ids.map((id) => <Tag key={id} style={{ margin: 0 }}>#{id}</Tag>)}</Space>
                    : <Text type="secondary">—</Text>;
            },
        },
        {
            title: 'Поз.',
            dataIndex: 'item_count',
            width: 52,
            align: 'right',
            render: (v) => <Text>{v ?? '—'}</Text>,
        },
        {
            title: 'Сумма',
            dataIndex: 'total_amount',
            width: 104,
            align: 'right',
            render: (v) => <Text strong style={{ whiteSpace: 'nowrap' }}>{money(v)}</Text>,
        },
        {
            title: 'Статус',
            dataIndex: 'status',
            width: 168,
            render: (s, row) => (
                <div style={{ minWidth: 0 }}>
                    <Tag color={STATUS_COLORS[s] || 'default'} style={{ margin: 0 }}>{STATUS_LABELS[s] || s}</Tag>
                    {canUseDiadoc && <div style={{ marginTop: 2 }}>{diadocCell(row)}</div>}
                </div>
            ),
        },
        {
            title: '1С',
            dataIndex: 'sync_status',
            width: 104,
            render: (status, row) => (
                row.one_c || row.status === 'imported' ? <OneCState value={row.one_c} /> : (
                    <Space size={2} wrap={false}>
                        <Badge status={SYNC_COLORS[status] || 'default'} />
                        <Text style={{ fontSize: 12 }}>{SYNC_LABELS[status] || status}</Text>
                        {status !== 'synced' && (
                            <Tooltip title="Отметить синхронизованным">
                                <Button
                                    type="text"
                                    size="small"
                                    loading={syncing[row.id]}
                                    icon={<CheckCircleOutlined />}
                                    onClick={() => handleSyncOne(row)}
                                />
                            </Tooltip>
                        )}
                    </Space>
                )
            ),
        },
        {
            title: '',
            key: 'actions',
            width: 72,
            render: (_, row) => (
                <Space size={0}>
                    <Tooltip title="Открыть">
                        <Button
                            size="small"
                            type="text"
                            icon={<EyeOutlined />}
                            onClick={() => navigate(`/warehouse/shipments/${row.id}`)}
                        />
                    </Tooltip>
                    {row.status === 'draft' && (
                        <Popconfirm
                            title="Удалить накладную?"
                            okText="Да"
                            cancelText="Нет"
                            onConfirm={() => handleDelete(row.id)}
                        >
                            <Tooltip title="Удалить">
                                <Button size="small" type="text" icon={<DeleteOutlined />} danger />
                            </Tooltip>
                        </Popconfirm>
                    )}
                </Space>
            ),
        },
    ];

    const draftCount   = data.filter((r) => r.status === 'draft').length;
    const postedCount  = data.filter((r) => r.status === 'posted').length;
    const pendingSync  = data.filter((r) => r.sync_status === 'pending').length;
    const readinessRows = Object.values(diadocReadinessByShipmentId || {});
    const formalizedReadyCount = readinessRows.filter((row) => row?.ready_formalized).length;
    const draftOnlyCount = readinessRows.filter(
        (row) => row?.ready_nonformalized && !row?.ready_formalized
    ).length;
    const notReadyCount = readinessRows.filter(
        (row) => !row?.ready_nonformalized && !row?.ready_formalized
    ).length;

    return (
        <div style={{ padding: 24 }}>
            <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
                <Col>
                    <Title level={4} style={{ margin: 0 }}>
                        {title}
                        {pendingSync > 0 && (
                            <Badge count={pendingSync} style={{ marginLeft: 8 }} />
                        )}
                    </Title>
                    <Space style={{ marginTop: 4 }}>
                        <Tag>Черновиков: {draftCount}</Tag>
                        <Tag color="success">Проведено: {postedCount}</Tag>
                        <Tag color="processing">Сумма на странице: {money(data.reduce((sum, r) => sum + Number(r.total_amount || 0), 0))}</Tag>
                    </Space>
                </Col>
                <Col>
                    <Space>
                        <Button icon={<ReloadOutlined />} onClick={() => fetchData()}>Обновить</Button>
                        <Button onClick={() => navigate('/warehouse/shipments/shortages')}>Недостача</Button>
                        <Button icon={<ExportOutlined />} onClick={handleExport1c}>Экспорт 1С</Button>
                        {selectedRows.length > 0 && (
                            <Button icon={<CheckCircleOutlined />} onClick={handleBulkSync}>
                                Синхр. ({selectedRows.length})
                            </Button>
                        )}
                        <Button
                            type="primary"
                            icon={<PlusOutlined />}
                            onClick={() => setCreateOpen(true)}
                        >
                            Новая накладная
                        </Button>
                    </Space>
                </Col>
            </Row>

            {canUseDiadoc && (
                <Card
                    size="small"
                    title="Массовая диагностика Диадока"
                    style={{ marginBottom: 16 }}
                    loading={loading}
                >
                    <Space wrap>
                        <Tag color="success">
                            УПД готово: {formalizedReadyCount}
                        </Tag>
                        <Tag color="gold">
                            Только черновик: {draftOnlyCount}
                        </Tag>
                        <Tag color="default">
                            Не готово: {notReadyCount}
                        </Tag>
                        <Text type="secondary">
                            Диагностика считается по текущей выборке накладных на странице.
                        </Text>
                    </Space>
                </Card>
            )}

            {/* Filters */}
            <Card
                size="small"
                style={{ marginBottom: 16 }}
                title="Фильтры"
                extra={
                    <Space>
                        <Button size="small" type="primary" icon={<FilterOutlined />} onClick={applyFilters}>
                            Применить
                        </Button>
                        <Button size="small" onClick={resetFilters}>Сбросить</Button>
                    </Space>
                }
            >
                <Form form={filterForm} layout="inline">
                    <Form.Item name="status" style={{ marginBottom: 4 }}>
                        <Select allowClear placeholder="Статус" style={{ width: 140 }}>
                            <Option value="draft">Черновик</Option>
                            <Option value="posted">Проведён</Option>
                            <Option value="cancelled">Отменён</Option>
                            <Option value="imported">Из Диадока</Option>
                        </Select>
                    </Form.Item>
                    <Form.Item name="doc_number" style={{ marginBottom: 4 }}>
                        <Input placeholder="Номер документа" style={{ width: 180 }} allowClear />
                    </Form.Item>
                    <Form.Item name="customer_id" style={{ marginBottom: 4 }}>
                        <Select
                            allowClear
                            showSearch
                            placeholder="Клиент"
                            style={{ width: 220 }}
                            options={customerOptions}
                            optionFilterProp="label"
                        />
                    </Form.Item>
                    <Form.Item name="provider_id" style={{ marginBottom: 4 }}>
                        <Select
                            allowClear
                            showSearch
                            placeholder="Поставщик"
                            style={{ width: 220 }}
                            options={providerOptions}
                            optionFilterProp="label"
                        />
                    </Form.Item>
                    <Form.Item name="autopart_id" style={{ marginBottom: 4 }}>
                        <Select
                            allowClear
                            showSearch
                            placeholder="Позиция"
                            style={{ width: 320 }}
                            options={autopartOptions}
                            onSearch={handleAutopartSearch}
                            filterOption={false}
                            loading={searchingAutopart}
                            notFoundContent={searchingAutopart ? 'Поиск...' : 'Ничего не найдено'}
                        />
                    </Form.Item>
                    <Form.Item name="posted_range" style={{ marginBottom: 4 }}>
                        <RangePicker format="DD.MM.YYYY" />
                    </Form.Item>
                </Form>
            </Card>

            {(filters.provider_id || filters.autopart_id || filters.posted_from || filters.customer_id) && (
                <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="Активны расширенные фильтры отгрузок"
                    description="Список может быть открыт из отчёта по валовой прибыли и уже содержать точные фильтры по клиенту, поставщику, позиции и периоду проведения."
                />
            )}

            <Table
                rowKey="id"
                columns={columns}
                dataSource={data}
                loading={loading}
                size="small"
                rowSelection={{
                    selectedRowKeys: selectedRows,
                    onChange: setSelectedRows,
                    getCheckboxProps: (r) => ({ disabled: r.sync_status === 'synced' }),
                }}
                pagination={{
                    current: page,
                    pageSize,
                    total,
                    showSizeChanger: true,
                    pageSizeOptions: ['25', '50', '100'],
                    showTotal: (t) => `Всего: ${t}`,
                    onChange: (p, ps) => {
                        setPage(p);
                        setPageSize(ps);
                    },
                }}
                tableLayout="fixed"
                className="compact-table"
                onRow={(row) => ({
                    onDoubleClick: () => navigate(`/warehouse/shipments/${row.id}`),
                    style: { cursor: 'pointer' },
                })}
            />

            <CreateShipmentModal
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                onCreated={handleCreated}
            />
        </div>
    );
};

export default ShipmentsPage;
