import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert,
    Badge,
    Button,
    DatePicker,
    Form,
    Input,
    InputNumber,
    Modal,
    Popconfirm,
    Progress,
    Select,
    Space,
    Spin,
    Segmented,
    Table,
    Tabs,
    Tag,
    Tooltip,
    Typography,
    message,
} from 'antd';
import {
    BankOutlined,
    DeleteOutlined,
    DollarOutlined,
    EditOutlined,
    MailOutlined,
    PercentageOutlined,
    PieChartOutlined,
    PlusOutlined,
    PrinterOutlined,
    ReloadOutlined,
    WarningOutlined,
} from '@ant-design/icons';
import api from '../api.js';
import BankStatementsTab from './BankStatementsTab';
import { DebtsTab, ProfitTab } from './FinanceLedger';
import DepositsTab from './DepositsTab';
import ExpensesTab from './ExpensesTab';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { usePrintDelivery } from '../utils/usePrintDelivery';
import {
    createCustomerPayment,
    createInvoice,
    createSupplierPayment,
    deleteCustomerPayment,
    deleteInvoice,
    deleteSupplierPayment,
    getInvoicePrintUrl,
    listCustomerPayments,
    listInvoices,
    listSupplierPayments,
    sendInvoiceEmail,
} from '../api/finance';
import { fetchAllCustomersBrief } from '../api/customers';
import { getAllProviders } from '../api/providers';

const { Title, Text } = Typography;
const { Option } = Select;
const { RangePicker } = DatePicker;

// ── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (v) =>
    v != null
        ? Number(v).toLocaleString('ru-RU', { minimumFractionDigits: 2 })
        : '—';

const fmtDate = (d) => (d ? dayjs(d).format('DD.MM.YYYY') : '—');

const INVOICE_STATUS_LABELS = {
    draft:          'Черновик',
    sent:           'Выставлен',
    partially_paid: 'Частично',
    paid:           'Оплачен',
    cancelled:      'Аннулирован',
    overdue:        'Просрочен',
};
const INVOICE_STATUS_COLORS = {
    draft:          'default',
    sent:           'blue',
    partially_paid: 'orange',
    paid:           'green',
    cancelled:      'red',
    overdue:        'volcano',
};
const PAYMENT_METHOD_LABELS = {
    bank_transfer: 'Безнал',
    cash:          'Наличные',
    card:          'Карта',
    offset:        'Взаимозачёт',
};

// ── Invoice modal ─────────────────────────────────────────────────────────────

const InvoiceModal = ({ open, onClose, onSaved, customers }) => {
    const [form]   = Form.useForm();
    const [saving, setSaving] = useState(false);

    const handleOk = async () => {
        try {
            const vals = await form.validateFields();
            setSaving(true);
            await createInvoice({
                ...vals,
                invoice_date: vals.invoice_date?.format('YYYY-MM-DD'),
                due_date:     vals.due_date?.format('YYYY-MM-DD') || null,
                total_amount: vals.total_amount,
            });
            message.success('Счёт создан');
            form.resetFields();
            onSaved();
            onClose();
        } catch (err) {
            if (err?.errorFields) return; // validation
            const msg = err?.response?.data?.detail || 'Ошибка создания счёта';
            message.error(msg);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            title="Новый счёт на оплату"
            open={open}
            onCancel={onClose}
            onOk={handleOk}
            confirmLoading={saving}
            okText="Создать"
            cancelText="Отмена"
            width={540}
            destroyOnClose
        >
            <Form form={form} layout="vertical" style={{ marginTop: 8 }}>
                <Form.Item name="customer_id" label="Клиент" rules={[{ required: true }]}>
                    <Select
                        showSearch
                        placeholder="Выберите клиента"
                        filterOption={(input, opt) =>
                            opt.children.toLowerCase().includes(input.toLowerCase())
                        }
                    >
                        {customers.map((c) => (
                            <Option key={c.id} value={c.id}>{c.name}</Option>
                        ))}
                    </Select>
                </Form.Item>
                <Form.Item name="invoice_number" label="Номер счёта" rules={[{ required: true }]}>
                    <Input placeholder="Напр. С-2026-001" />
                </Form.Item>
                <Form.Item name="invoice_date" label="Дата счёта" rules={[{ required: true }]}>
                    <DatePicker style={{ width: '100%' }} format="DD.MM.YYYY" />
                </Form.Item>
                <Form.Item name="due_date" label="Срок оплаты">
                    <DatePicker style={{ width: '100%' }} format="DD.MM.YYYY" />
                </Form.Item>
                <Form.Item name="total_amount" label="Сумма, ₽" rules={[{ required: true }]}>
                    <InputNumber style={{ width: '100%' }} min={0} precision={2} step={100} />
                </Form.Item>
                <Form.Item name="notes" label="Примечание">
                    <Input.TextArea rows={2} />
                </Form.Item>
            </Form>
        </Modal>
    );
};

// ── Customer Payment modal ────────────────────────────────────────────────────

const CustomerPaymentModal = ({ open, onClose, onSaved, customers, invoiceId, customerId }) => {
    const [form]   = Form.useForm();
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (open) {
            form.setFieldsValue({
                customer_id:    customerId || undefined,
                invoice_id:     invoiceId  || undefined,
                payment_method: 'bank_transfer',
                payment_date:   dayjs(),
            });
        }
    }, [open, customerId, invoiceId, form]);

    const handleOk = async () => {
        try {
            const vals = await form.validateFields();
            setSaving(true);
            await createCustomerPayment({
                ...vals,
                payment_date: vals.payment_date?.format('YYYY-MM-DD'),
            });
            message.success('Оплата записана');
            form.resetFields();
            onSaved();
            onClose();
        } catch (err) {
            if (err?.errorFields) return;
            message.error(err?.response?.data?.detail || 'Ошибка');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            title="Оплата от клиента"
            open={open}
            onCancel={onClose}
            onOk={handleOk}
            confirmLoading={saving}
            okText="Сохранить"
            cancelText="Отмена"
            width={480}
            destroyOnClose
        >
            <Form form={form} layout="vertical" style={{ marginTop: 8 }}>
                <Form.Item name="customer_id" label="Клиент" rules={[{ required: true }]}>
                    <Select showSearch placeholder="Клиент"
                        filterOption={(i, o) => o.children.toLowerCase().includes(i.toLowerCase())}>
                        {customers.map((c) => <Option key={c.id} value={c.id}>{c.name}</Option>)}
                    </Select>
                </Form.Item>
                <Form.Item name="invoice_id" label="Счёт (необязательно)">
                    <InputNumber style={{ width: '100%' }} placeholder="ID счёта" min={1} />
                </Form.Item>
                <Form.Item name="amount" label="Сумма, ₽" rules={[{ required: true }]}>
                    <InputNumber style={{ width: '100%' }} min={0.01} precision={2} step={100} />
                </Form.Item>
                <Form.Item name="payment_date" label="Дата" rules={[{ required: true }]}>
                    <DatePicker style={{ width: '100%' }} format="DD.MM.YYYY" />
                </Form.Item>
                <Form.Item name="payment_method" label="Способ оплаты" rules={[{ required: true }]}>
                    <Select>
                        {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                            <Option key={k} value={k}>{v}</Option>
                        ))}
                    </Select>
                </Form.Item>
                <Form.Item name="reference" label="№ платёжного поручения">
                    <Input />
                </Form.Item>
                <Form.Item name="notes" label="Примечание">
                    <Input.TextArea rows={2} />
                </Form.Item>
            </Form>
        </Modal>
    );
};

// ── Supplier Payment modal ────────────────────────────────────────────────────

const SupplierPaymentModal = ({ open, onClose, onSaved, providers }) => {
    const [form]   = Form.useForm();
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (open) {
            form.setFieldsValue({ payment_method: 'bank_transfer', payment_date: dayjs() });
        }
    }, [open, form]);

    const handleOk = async () => {
        try {
            const vals = await form.validateFields();
            setSaving(true);
            await createSupplierPayment({
                ...vals,
                payment_date: vals.payment_date?.format('YYYY-MM-DD'),
            });
            message.success('Оплата поставщику записана');
            form.resetFields();
            onSaved();
            onClose();
        } catch (err) {
            if (err?.errorFields) return;
            message.error(err?.response?.data?.detail || 'Ошибка');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            title="Оплата поставщику"
            open={open}
            onCancel={onClose}
            onOk={handleOk}
            confirmLoading={saving}
            okText="Сохранить"
            cancelText="Отмена"
            width={480}
            destroyOnClose
        >
            <Form form={form} layout="vertical" style={{ marginTop: 8 }}>
                <Form.Item name="provider_id" label="Поставщик" rules={[{ required: true }]}>
                    <Select showSearch placeholder="Поставщик"
                        filterOption={(i, o) => o.children.toLowerCase().includes(i.toLowerCase())}>
                        {providers.map((p) => <Option key={p.id} value={p.id}>{p.name}</Option>)}
                    </Select>
                </Form.Item>
                <Form.Item name="amount" label="Сумма, ₽" rules={[{ required: true }]}>
                    <InputNumber style={{ width: '100%' }} min={0.01} precision={2} step={100} />
                </Form.Item>
                <Form.Item name="payment_date" label="Дата" rules={[{ required: true }]}>
                    <DatePicker style={{ width: '100%' }} format="DD.MM.YYYY" />
                </Form.Item>
                <Form.Item name="payment_method" label="Способ оплаты" rules={[{ required: true }]}>
                    <Select>
                        {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                            <Option key={k} value={k}>{v}</Option>
                        ))}
                    </Select>
                </Form.Item>
                <Form.Item name="reference" label="№ п/п">
                    <Input />
                </Form.Item>
                <Form.Item name="notes" label="Примечание">
                    <Input.TextArea rows={2} />
                </Form.Item>
            </Form>
        </Modal>
    );
};

// ── Send email modal ──────────────────────────────────────────────────────────

const SendEmailModal = ({ open, onClose, invoice }) => {
    const [email,   setEmail]   = useState('');
    const [sending, setSending] = useState(false);

    useEffect(() => {
        if (open && invoice?.customer?.email_contact) {
            setEmail(invoice.customer.email_contact);
        }
    }, [open, invoice]);

    const handleSend = async () => {
        setSending(true);
        try {
            await sendInvoiceEmail(invoice.id, email || null);
            message.success('Счёт отправлен на ' + (email || 'email клиента'));
            onClose();
        } catch (err) {
            message.error(err?.response?.data?.detail || 'Ошибка отправки');
        } finally {
            setSending(false);
        }
    };

    return (
        <Modal
            title={`Отправить счёт № ${invoice?.invoice_number}`}
            open={open}
            onCancel={onClose}
            onOk={handleSend}
            confirmLoading={sending}
            okText="Отправить"
            cancelText="Отмена"
        >
            <p style={{ marginBottom: 12, color: '#555' }}>
                Счёт будет отправлен по email в виде HTML-письма.
                Если оставить поле пустым — будет использован email из карточки клиента.
            </p>
            <Input
                placeholder="Email получателя"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                prefix={<MailOutlined />}
            />
        </Modal>
    );
};

// ── Invoices tab ──────────────────────────────────────────────────────────────

const InvoicesTab = ({ customers }) => {
    const { printUrl } = usePrintDelivery('a4');
    const navigate = useNavigate();
    const [invoices, setInvoices] = useState([]);
    const [loading,  setLoading]  = useState(false);
    const [showCreate, setShowCreate] = useState(false);
    const [sendModal,  setSendModal]  = useState({ open: false, invoice: null });
    const [filters,   setFilters]    = useState({ status: null, customer_id: null });

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const params = {};
            if (filters.status)      params.status      = filters.status;
            if (filters.customer_id) params.customer_id = filters.customer_id;
            const res = await listInvoices(params);
            setInvoices(res.data);
        } catch {
            message.error('Ошибка загрузки счетов');
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => { load(); }, [load]);

    const handleDelete = async (id) => {
        try {
            await deleteInvoice(id);
            message.success('Счёт удалён');
            load();
        } catch (err) {
            message.error(err?.response?.data?.detail || 'Ошибка удаления');
        }
    };

    const columns = [
        {
            title: '№ счёта',
            dataIndex: 'invoice_number',
            render: (v, rec) => (
                <Button type="link" style={{ padding: 0 }}
                    onClick={() => navigate(`/finance/invoices/${rec.id}`)}>
                    {v}
                </Button>
            ),
        },
        {
            title: 'Клиент',
            dataIndex: 'customer_name',
            ellipsis: true,
        },
        {
            title: 'Дата',
            dataIndex: 'invoice_date',
            render: fmtDate,
            sorter: (a, b) => (a.invoice_date || '').localeCompare(b.invoice_date || ''),
            defaultSortOrder: 'descend',
        },
        {
            title: 'До',
            dataIndex: 'due_date',
            render: (v, rec) => {
                if (!v) return '—';
                const overdue = rec.status !== 'paid' && rec.status !== 'cancelled' && dayjs(v).isBefore(dayjs(), 'day');
                return (
                    <span style={overdue ? { color: '#c0392b', fontWeight: 600 } : {}}>
                        {fmtDate(v)}{overdue && ' ⚠'}
                    </span>
                );
            },
        },
        {
            title: 'Сумма',
            dataIndex: 'total_amount',
            render: (v) => <Text strong>{fmt(v)} ₽</Text>,
            align: 'right',
        },
        {
            title: 'Оплачено',
            render: (_, rec) => {
                const total = Number(rec.total_amount) || 0;
                const paid  = Number(rec.paid_amount)  || 0;
                const pct   = total > 0 ? Math.round((paid / total) * 100) : 0;
                return (
                    <div style={{ minWidth: 110 }}>
                        <Text style={{ fontSize: 12 }}>{fmt(paid)} ₽</Text>
                        <Progress percent={pct} size="small" showInfo={false}
                            strokeColor={pct === 100 ? '#52c41a' : '#1677ff'} />
                    </div>
                );
            },
        },
        {
            title: 'Статус',
            dataIndex: 'status',
            render: (v) => (
                <Tag color={INVOICE_STATUS_COLORS[v] || 'default'}>
                    {INVOICE_STATUS_LABELS[v] || v}
                </Tag>
            ),
            filters: Object.entries(INVOICE_STATUS_LABELS).map(([k, v]) => ({ text: v, value: k })),
            onFilter: (value, rec) => rec.status === value,
        },
        {
            title: '',
            width: 140,
            render: (_, rec) => (
                <Space size={4}>
                    <Tooltip title="Печать / PDF">
                        <Button size="small" icon={<PrinterOutlined />}
                            onClick={() => void printUrl(getInvoicePrintUrl(rec.id), `Счёт №${rec.invoice_number}`)
                                .catch((error) => message.error(error?.response?.data?.detail || error.message))} />
                    </Tooltip>
                    <Tooltip title="Отправить по email">
                        <Button size="small" icon={<MailOutlined />}
                            onClick={() => setSendModal({ open: true, invoice: rec })} />
                    </Tooltip>
                    <Tooltip title="Открыть">
                        <Button size="small" icon={<EditOutlined />}
                            onClick={() => navigate(`/finance/invoices/${rec.id}`)} />
                    </Tooltip>
                    {(rec.status === 'draft' || rec.status === 'cancelled') && (
                        <Popconfirm title="Удалить счёт?" onConfirm={() => handleDelete(rec.id)}
                            okText="Да" cancelText="Нет">
                            <Button size="small" danger icon={<DeleteOutlined />} />
                        </Popconfirm>
                    )}
                </Space>
            ),
        },
    ];

    return (
        <>
            <Space style={{ marginBottom: 12, flexWrap: 'wrap' }}>
                <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowCreate(true)}>
                    Новый счёт
                </Button>
                <Select allowClear placeholder="Фильтр по статусу" style={{ width: 180 }}
                    value={filters.status}
                    onChange={(v) => setFilters((f) => ({ ...f, status: v || null }))}>
                    {Object.entries(INVOICE_STATUS_LABELS).map(([k, v]) => (
                        <Option key={k} value={k}>{v}</Option>
                    ))}
                </Select>
                <Select allowClear showSearch placeholder="Фильтр по клиенту" style={{ width: 200 }}
                    value={filters.customer_id}
                    onChange={(v) => setFilters((f) => ({ ...f, customer_id: v || null }))}
                    filterOption={(i, o) => o.children.toLowerCase().includes(i.toLowerCase())}>
                    {customers.map((c) => <Option key={c.id} value={c.id}>{c.name}</Option>)}
                </Select>
                <Button icon={<ReloadOutlined />} onClick={load}>Обновить</Button>
            </Space>

            <Table
                rowKey="id"
                size="small"
                loading={loading}
                dataSource={invoices}
                columns={columns}
                pagination={{ pageSize: 25, showSizeChanger: true }}
            />

            <InvoiceModal
                open={showCreate}
                onClose={() => setShowCreate(false)}
                onSaved={load}
                customers={customers}
            />

            {sendModal.invoice && (
                <SendEmailModal
                    open={sendModal.open}
                    onClose={() => setSendModal({ open: false, invoice: null })}
                    invoice={sendModal.invoice}
                />
            )}
        </>
    );
};

// ── Customer Payments tab ─────────────────────────────────────────────────────

const CustomerPaymentsTab = ({ customers }) => {
    const [payments, setPayments] = useState([]);
    const [loading,  setLoading]  = useState(false);
    const [showModal, setShowModal] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await listCustomerPayments({ limit: 200 });
            setPayments(res.data);
        } catch { message.error('Ошибка загрузки'); }
        finally  { setLoading(false); }
    }, []);

    useEffect(() => { load(); }, [load]);

    const handleDelete = async (id) => {
        try {
            await deleteCustomerPayment(id);
            message.success('Оплата удалена');
            load();
        } catch (err) {
            message.error(err?.response?.data?.detail || 'Ошибка');
        }
    };

    const columns = [
        { title: 'Клиент',   dataIndex: 'customer_name', ellipsis: true },
        { title: 'Счёт',     dataIndex: 'invoice_id',
          render: (v) => v ? <Text style={{ color: '#1677ff' }}>#{v}</Text> : <Text type="secondary">Аванс</Text> },
        { title: 'Сумма',    dataIndex: 'amount',
          render: (v) => <Text strong>{fmt(v)} ₽</Text>, align: 'right' },
        { title: 'Дата',     dataIndex: 'payment_date', render: fmtDate,
          sorter: (a, b) => (a.payment_date || '').localeCompare(b.payment_date || ''),
          defaultSortOrder: 'descend' },
        { title: 'Способ',   dataIndex: 'payment_method',
          render: (v) => PAYMENT_METHOD_LABELS[v] || v },
        { title: '№ п/п',    dataIndex: 'reference', ellipsis: true,
          render: (v) => v || '—' },
        {
            title: '',
            width: 60,
            render: (_, rec) => (
                <Popconfirm title="Удалить запись об оплате?" onConfirm={() => handleDelete(rec.id)}
                    okText="Да" cancelText="Нет">
                    <Button size="small" danger icon={<DeleteOutlined />} />
                </Popconfirm>
            ),
        },
    ];

    return (
        <>
            <Space style={{ marginBottom: 12 }}>
                <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowModal(true)}>
                    Записать оплату
                </Button>
                <Button icon={<ReloadOutlined />} onClick={load}>Обновить</Button>
            </Space>
            <Table rowKey="id" size="small" loading={loading}
                dataSource={payments} columns={columns}
                pagination={{ pageSize: 25, showSizeChanger: true }} />
            <CustomerPaymentModal
                open={showModal}
                onClose={() => setShowModal(false)}
                onSaved={load}
                customers={customers}
            />
        </>
    );
};

// ── Supplier Payments tab ─────────────────────────────────────────────────────

const SupplierPaymentsTab = ({ providers }) => {
    const [payments, setPayments] = useState([]);
    const [loading,  setLoading]  = useState(false);
    const [showModal, setShowModal] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await listSupplierPayments({ limit: 200 });
            setPayments(res.data);
        } catch { message.error('Ошибка загрузки'); }
        finally  { setLoading(false); }
    }, []);

    useEffect(() => { load(); }, [load]);

    const handleDelete = async (id) => {
        try {
            await deleteSupplierPayment(id);
            message.success('Оплата удалена');
            load();
        } catch (err) {
            message.error(err?.response?.data?.detail || 'Ошибка');
        }
    };

    const columns = [
        { title: 'Поставщик', dataIndex: 'provider_name', ellipsis: true },
        { title: 'Заказ',     dataIndex: 'supplier_order_id',
          render: (v) => v ? `#${v}` : '—' },
        { title: 'Сумма',     dataIndex: 'amount',
          render: (v) => <Text strong>{fmt(v)} ₽</Text>, align: 'right' },
        { title: 'Дата',      dataIndex: 'payment_date', render: fmtDate,
          sorter: (a, b) => (a.payment_date || '').localeCompare(b.payment_date || ''),
          defaultSortOrder: 'descend' },
        { title: 'Способ',    dataIndex: 'payment_method',
          render: (v) => PAYMENT_METHOD_LABELS[v] || v },
        { title: '№ п/п',     dataIndex: 'reference', ellipsis: true,
          render: (v) => v || '—' },
        {
            title: '',
            width: 60,
            render: (_, rec) => (
                <Popconfirm title="Удалить?" onConfirm={() => handleDelete(rec.id)}
                    okText="Да" cancelText="Нет">
                    <Button size="small" danger icon={<DeleteOutlined />} />
                </Popconfirm>
            ),
        },
    ];

    return (
        <>
            <Space style={{ marginBottom: 12 }}>
                <Button type="primary" icon={<PlusOutlined />} onClick={() => setShowModal(true)}>
                    Записать оплату
                </Button>
                <Button icon={<ReloadOutlined />} onClick={load}>Обновить</Button>
            </Space>
            <Table rowKey="id" size="small" loading={loading}
                dataSource={payments} columns={columns}
                pagination={{ pageSize: 25, showSizeChanger: true }} />
            <SupplierPaymentModal
                open={showModal}
                onClose={() => setShowModal(false)}
                onSaved={load}
                providers={providers}
            />
        </>
    );
};

// ── Main page ─────────────────────────────────────────────────────────────────

const FinancePage = () => {
    const [customers,  setCustomers]  = useState([]);
    const [providers,  setProviders]  = useState([]);
    const [loadingRef, setLoadingRef] = useState(false);
    const [companies, setCompanies] = useState([]);
    const [accounts, setAccounts] = useState([]);
    const [companyId, setCompanyId] = useState(0);

    const loadCompanies = useCallback(async () => {
        try {
            const response = await api.get('/finance/ledger/companies');
            setCompanies(response.data.companies);
            setAccounts(response.data.accounts);
        } catch {
            message.error('Не удалось загрузить список фирм');
        }
    }, []);

    useEffect(() => { loadCompanies(); }, [loadCompanies]);

    useEffect(() => {
        const fetchRef = async () => {
            setLoadingRef(true);
            try {
                // Клиентов — кратким списком: обычная ручка тянет их
                // прайсы целиком, а в выпадающих нужны имя и номер.
                // Поставщиков ручка отдаёт страницами (не больше 100),
                // поэтому забираем все страницы целиком.
                const [customerRows, providerRows] = await Promise.all([
                    fetchAllCustomersBrief(),
                    getAllProviders(),
                ]);
                setCustomers(customerRows);
                setProviders(providerRows);
            } catch {
                message.error('Ошибка загрузки справочников');
            } finally {
                setLoadingRef(false);
            }
        };
        fetchRef();
    }, []);

    const tabs = [
        {
            key:      'invoices',
            label:    <span><DollarOutlined /> Счета на оплату</span>,
            children: loadingRef
                ? <Spin />
                : <InvoicesTab customers={customers} />,
        },
        {
            key:      'customer-payments',
            label:    'Оплаты от клиентов',
            children: loadingRef
                ? <Spin />
                : <CustomerPaymentsTab customers={customers} />,
        },
        {
            key:      'supplier-payments',
            label:    'Оплаты поставщикам',
            children: loadingRef
                ? <Spin />
                : <SupplierPaymentsTab providers={providers} />,
        },
        {
            key:      'debtors',
            label:    <span><WarningOutlined style={{ color: '#c0392b' }} /> Дебиторка</span>,
            children: <DebtsTab kind="customer" companyId={companyId} />,
        },
        {
            key:      'creditors',
            label:    <span><WarningOutlined style={{ color: '#d46b08' }} /> Кредиторка</span>,
            children: <DebtsTab kind="provider" companyId={companyId} />,
        },
        {
            key:      'profit',
            label:    'Прибыль',
            children: (
                <ProfitTab
                    companyId={companyId}
                    companies={companies}
                    accounts={accounts}
                    reloadCompanies={loadCompanies}
                />
            ),
        },
        {
            key:      'bank-statements',
            label:    <span><BankOutlined /> Выписки банка</span>,
            children: <BankStatementsTab />,
        },
        {
            key:      'deposits',
            label:    <span><PercentageOutlined /> Депозиты</span>,
            children: <DepositsTab />,
        },
        {
            key:      'expenses',
            label:    <span><PieChartOutlined /> Расходы</span>,
            children: <ExpensesTab />,
        },
    ];

    return (
        <div style={{ padding: '16px 20px' }}>
            <div className="list-toolbar" style={{ marginBottom: 12 }}>
                <Title level={4} style={{ margin: 0 }}>
                    <DollarOutlined style={{ marginRight: 8 }} />
                    Финансы
                </Title>
                <Segmented
                    value={companyId}
                    onChange={setCompanyId}
                    options={[
                        { value: 0, label: 'Обе фирмы' },
                        ...companies.map((item) => ({ value: item.id, label: item.name })),
                    ]}
                />
            </div>
            <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
                Выбор фирмы действует на долги и прибыль.
            </Text>
            <Tabs defaultActiveKey="debtors" size="small" items={tabs} destroyInactiveTabPane={false} />
        </div>
    );
};

export default FinancePage;
