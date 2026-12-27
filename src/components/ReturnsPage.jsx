import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Button,
    Card,
    Form,
    Input,
    InputNumber,
    Modal,
    Segmented,
    Select,
    Space,
    Table,
    Tag,
    Typography,
    message,
} from 'antd';
import { PlusOutlined, ReloadOutlined, RightOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    createCustomerReturn,
    createSupplierReturn,
    listCustomerReturns,
    listSupplierReturns,
} from '../api/inventory';
import { fetchAllCustomersBrief } from '../api/customers';
import { getAllProviders } from '../api/providers';
import { getWarehouses } from '../api/storage';
import useAuth from '../context/useAuth';
import './ListPage.css';

const { Title, Text } = Typography;

const STATUS_COLORS = {
    created: 'default',
    approved: 'processing',
    shipped: 'warning',
    confirmed: 'success',
    rejected: 'error',
};

const STATUS_LABELS = {
    created: 'Создан',
    approved: 'Согласован',
    shipped: 'Отправлен',
    confirmed: 'Подтвержден',
    rejected: 'Отклонён',
};

const DIADOC_STATUS_COLORS = {
    draft: 'blue',
    sent: 'processing',
    delivered: 'cyan',
    error: 'error',
};

const DIADOC_STATUS_LABELS = {
    draft: 'Черновик',
    sent: 'Отправлен',
    delivered: 'Доставлен',
    error: 'Ошибка',
};

const RETURN_TABS = [
    { key: 'customer', label: 'От клиентов' },
    { key: 'supplier', label: 'Поставщикам' },
];

const toOptions = (rows = [], labelField = 'name') =>
    rows.map((row) => ({
        value: row.id,
        label: row[labelField] || `#${row.id}`,
    }));

const fmtDate = (value) => (value ? dayjs(value).format('DD.MM.YY HH:mm') : '—');

const LIST_LIMIT = 500;

const ReturnsPage = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();
    const [activeTab, setActiveTab] = useState('customer');
    const [loading, setLoading] = useState(false);
    const [createOpen, setCreateOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [rows, setRows] = useState([]);
    const [customers, setCustomers] = useState([]);
    const [providers, setProviders] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const [statusFilter, setStatusFilter] = useState('all');
    const [query, setQuery] = useState('');
    const [createForm] = Form.useForm();

    const loadReferenceOptions = useCallback(async () => {
        try {
            // Клиентов берём кратким списком: обычная ручка тянет их
            // прайсы целиком, а здесь нужны только имя и идентификатор.
            const [customerRows, providerRows, warehouseRes] = await Promise.all([
                fetchAllCustomersBrief(),
                getAllProviders(),
                getWarehouses({ limit: 200 }),
            ]);
            setCustomers(toOptions(customerRows));
            setProviders(toOptions(providerRows));
            setWarehouses(
                (warehouseRes.data?.items || warehouseRes.data || []).map((item) => ({
                    value: item.id,
                    label: item.name,
                }))
            );
        } catch (err) {
            console.error('Failed to load return reference options', err);
        }
    }, []);

    const loadRows = useCallback(async (tab = activeTab) => {
        setLoading(true);
        try {
            const params = { limit: LIST_LIMIT };
            const response = tab === 'customer'
                ? await listCustomerReturns(params)
                : await listSupplierReturns(params);
            setRows(response.data || []);
        } catch (err) {
            console.error('Failed to load returns', err);
            message.error('Не удалось загрузить возвраты');
        } finally {
            setLoading(false);
        }
    }, [activeTab]);

    useEffect(() => {
        loadRows();
    }, [loadRows]);

    useEffect(() => {
        const requestedTab = searchParams.get('tab');
        if (requestedTab === 'customer' || requestedTab === 'supplier') {
            setActiveTab(requestedTab);
        }
        if (searchParams.get('create') === '1') {
            setCreateOpen(true);
        }
    }, [searchParams]);

    useEffect(() => {
        if (createOpen) {
            loadReferenceOptions();
            createForm.resetFields();
        }
    }, [createOpen, createForm, loadReferenceOptions]);

    useEffect(() => {
        if (!createOpen) return;

        const nextValues = {
            warehouse_id: undefined,
            customer_id: undefined,
            shipment_document_id: undefined,
            provider_id: undefined,
            supplier_receipt_id: undefined,
        };

        if (activeTab === 'customer') {
            nextValues.customer_id = searchParams.get('customerId')
                ? Number(searchParams.get('customerId'))
                : undefined;
            nextValues.shipment_document_id = searchParams.get('shipmentId')
                ? Number(searchParams.get('shipmentId'))
                : undefined;
        } else {
            nextValues.provider_id = searchParams.get('providerId')
                ? Number(searchParams.get('providerId'))
                : undefined;
            nextValues.supplier_receipt_id = searchParams.get('supplierReceiptId')
                ? Number(searchParams.get('supplierReceiptId'))
                : undefined;
        }

        createForm.setFieldsValue(nextValues);
    }, [activeTab, createForm, createOpen, searchParams]);

    const closeCreateModal = useCallback(() => {
        setCreateOpen(false);
        if (searchParams.get('create') === '1') {
            setSearchParams({}, { replace: true });
        }
    }, [searchParams, setSearchParams]);

    const handleCreate = async () => {
        let values;
        try {
            values = await createForm.validateFields();
        } catch {
            return;
        }
        setSubmitting(true);
        try {
            const payload = {
                doc_number: values.doc_number || null,
                warehouse_id: values.warehouse_id || null,
                reason: values.reason || null,
                notes: values.notes || null,
            };
            let response;
            if (activeTab === 'customer') {
                response = await createCustomerReturn({
                    ...payload,
                    customer_id: values.customer_id || null,
                    shipment_document_id: values.shipment_document_id || null,
                });
            } else {
                response = await createSupplierReturn({
                    ...payload,
                    provider_id: values.provider_id || null,
                    supplier_receipt_id: values.supplier_receipt_id || null,
                });
            }
            message.success('Возврат создан');
            closeCreateModal();
            await loadRows();
            navigate(
                activeTab === 'customer'
                    ? `/warehouse/returns/customer/${response.data.id}`
                    : `/warehouse/returns/supplier/${response.data.id}`
            );
        } catch (err) {
            console.error('Failed to create return', err);
            message.error(err?.response?.data?.detail || 'Не удалось создать возврат');
        } finally {
            setSubmitting(false);
        }
    };

    const openReturn = useCallback(
        (record) => navigate(`/warehouse/returns/${activeTab}/${record.id}`),
        [activeTab, navigate]
    );

    const columns = useMemo(() => {
        const isCustomer = activeTab === 'customer';
        return [
            {
                title: 'Документ',
                key: 'doc',
                width: 190,
                render: (_, record) => (
                    <>
                        <Text strong ellipsis={{ tooltip: true }} className="list-line">
                            {record.doc_number || `#${record.id}`}
                        </Text>
                        <Text type="secondary" className="list-sub">{fmtDate(record.doc_date)}</Text>
                    </>
                ),
            },
            {
                title: isCustomer ? 'Клиент и причина' : 'Поставщик и причина',
                key: 'party',
                render: (_, record) => {
                    const party = (isCustomer ? record.customer_name : record.provider_name) || '—';
                    return (
                        <>
                            <Text strong ellipsis={{ tooltip: party }} className="list-line">{party}</Text>
                            <Text
                                type="secondary"
                                ellipsis={{ tooltip: record.reason }}
                                className="list-line list-sub"
                            >
                                {record.reason || 'Причина не указана'}
                            </Text>
                        </>
                    );
                },
            },
            {
                title: 'Кол-во',
                key: 'quantity',
                width: 130,
                render: (_, record) => {
                    const source = isCustomer ? record.shipment_document_id : record.supplier_receipt_id;
                    return (
                        <>
                            <Text strong className="list-line">{record.total_quantity} шт.</Text>
                            <Text type="secondary" className="list-line list-sub">
                                {source ? `${isCustomer ? 'отгр.' : 'пост.'} #${source}` : 'без основания'}
                            </Text>
                        </>
                    );
                },
            },
            {
                title: 'Статус',
                key: 'status',
                width: 170,
                render: (_, record) => {
                    const diadocStatus = record.diadoc_outgoing_status || 'draft';
                    return (
                        <Space direction="vertical" size={2}>
                            <Tag color={STATUS_COLORS[record.status] || 'default'}>
                                {STATUS_LABELS[record.status] || record.status}
                            </Tag>
                            {user?.role === 'admin' && record.diadoc_outgoing_document_id && (
                                <Button
                                    type="link"
                                    size="small"
                                    className="list-diadoc"
                                    onClick={(event) => {
                                        event.stopPropagation();
                                        navigate(`/documents/diadoc?tab=outgoing&outgoingId=${record.diadoc_outgoing_document_id}`);
                                    }}
                                >
                                    Диадок: {(DIADOC_STATUS_LABELS[diadocStatus] || 'Черновик').toLowerCase()}
                                </Button>
                            )}
                        </Space>
                    );
                },
            },
            {
                key: 'open',
                width: 56,
                render: (_, record) => (
                    <Button
                        type="text"
                        aria-label="Открыть возврат"
                        icon={<RightOutlined />}
                        onClick={(event) => {
                            event.stopPropagation();
                            openReturn(record);
                        }}
                    />
                ),
            },
        ];
    }, [activeTab, navigate, openReturn, user?.role]);

    const statusOptions = useMemo(() => [
        { value: 'all', label: `Все · ${rows.length}` },
        ...Object.entries(STATUS_LABELS)
            .map(([value, label]) => [value, label, rows.filter((row) => row.status === value).length])
            .filter(([value, , count]) => count > 0 || value === statusFilter)
            .map(([value, label, count]) => ({ value, label: `${label} · ${count}` })),
    ], [rows, statusFilter]);

    const visibleRows = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return rows.filter((row) => (
            (statusFilter === 'all' || row.status === statusFilter)
            && (!needle || [row.doc_number, `#${row.id}`, row.customer_name, row.provider_name, row.reason]
                .some((value) => String(value || '').toLowerCase().includes(needle)))
        ));
    }, [rows, statusFilter, query]);

    return (
        <div className="list-page">
            <div className="list-header">
                <div>
                    <Title level={3} style={{ margin: 0 }}>Возвраты</Title>
                    <Text type="secondary">От клиентов и поставщикам</Text>
                </div>
                <Space wrap>
                    <Button icon={<ReloadOutlined />} onClick={() => loadRows()} loading={loading}>
                        Обновить
                    </Button>
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
                        Новый возврат
                    </Button>
                </Space>
            </div>

            <Card>
                <div className="list-toolbar">
                    <Segmented
                        options={RETURN_TABS.map((item) => ({ value: item.key, label: item.label }))}
                        value={activeTab}
                        onChange={(key) => {
                            setActiveTab(key);
                            setRows([]);
                            setStatusFilter('all');
                            setQuery('');
                            if (searchParams.get('tab')) {
                                setSearchParams({}, { replace: true });
                            }
                        }}
                    />
                    <Input
                        allowClear
                        prefix={<SearchOutlined />}
                        placeholder="Номер, название или причина"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        className="list-search"
                    />
                </div>
                <Segmented
                    className="list-statuses"
                    options={statusOptions}
                    value={statusFilter}
                    onChange={setStatusFilter}
                />

                <Table
                    size="middle"
                    tableLayout="fixed"
                    className="list-table"
                    rowKey="id"
                    loading={loading}
                    dataSource={visibleRows}
                    columns={columns}
                    scroll={{ x: 720 }}
                    onRow={(record) => ({ onClick: () => openReturn(record) })}
                    pagination={{ pageSize: 20, hideOnSinglePage: true, showSizeChanger: false }}
                />
                {rows.length >= LIST_LIMIT && (
                    <Text type="secondary">Показаны последние {LIST_LIMIT} возвратов.</Text>
                )}
            </Card>

            <Modal
                open={createOpen}
                title={
                    activeTab === 'customer'
                        ? 'Новый возврат от клиента'
                        : 'Новый возврат поставщику'
                }
                onCancel={closeCreateModal}
                onOk={handleCreate}
                okText="Создать"
                cancelText="Отмена"
                confirmLoading={submitting}
                width={640}
            >
                <Form form={createForm} layout="vertical">
                    <Space style={{ width: '100%' }} size={12} align="start">
                        <Form.Item name="doc_number" label="Номер документа" style={{ flex: 1 }}>
                            <Input placeholder="Необязательно" />
                        </Form.Item>
                        <Form.Item name="warehouse_id" label="Склад" style={{ flex: 1 }}>
                            <Select allowClear options={warehouses} />
                        </Form.Item>
                    </Space>

                    {activeTab === 'customer' ? (
                        <Space style={{ width: '100%' }} size={12} align="start">
                            <Form.Item name="customer_id" label="Клиент" style={{ flex: 1 }}>
                                <Select allowClear showSearch options={customers} optionFilterProp="label" />
                            </Form.Item>
                            <Form.Item
                                name="shipment_document_id"
                                label="ID исходной отгрузки"
                                style={{ flex: 1 }}
                            >
                                <InputNumber style={{ width: '100%' }} min={1} />
                            </Form.Item>
                        </Space>
                    ) : (
                        <Space style={{ width: '100%' }} size={12} align="start">
                            <Form.Item name="provider_id" label="Поставщик" style={{ flex: 1 }}>
                                <Select allowClear showSearch options={providers} optionFilterProp="label" />
                            </Form.Item>
                            <Form.Item
                                name="supplier_receipt_id"
                                label="ID исходного поступления"
                                style={{ flex: 1 }}
                            >
                                <InputNumber style={{ width: '100%' }} min={1} />
                            </Form.Item>
                        </Space>
                    )}

                    <Form.Item name="reason" label="Причина возврата">
                        <Input placeholder="Брак, пересорт, не подошло и т.д." />
                    </Form.Item>
                    <Form.Item name="notes" label="Примечание">
                        <Input.TextArea rows={3} />
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
};

export default ReturnsPage;
