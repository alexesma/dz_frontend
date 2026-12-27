import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert, Button, DatePicker, Drawer, Form, Input, InputNumber, Modal, Popconfirm,
    Select, Space, Table, Tag, Typography, message,
} from 'antd';
import { EditOutlined, FileTextOutlined, ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '../api.js';
import './ListPage.css';

const { Text } = Typography;

const rub = (value) => `${Number(value || 0).toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ₽`;
const date = (value) => (value ? dayjs(value).format('DD.MM.YY') : '—');
const failed = (error, fallback) => message.error(error?.response?.data?.detail || fallback);

// Долги считаются по документам, расхождение с фактом закрывается поправкой.
export const DebtsTab = ({ kind, companyId }) => {
    const isCustomer = kind === 'customer';
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(false);
    const [query, setQuery] = useState('');
    const [fixing, setFixing] = useState(null);
    const [act, setAct] = useState(null);
    const [history, setHistory] = useState([]);
    const [form] = Form.useForm();
    const params = useMemo(
        () => (companyId ? { company_id: companyId } : {}),
        [companyId]
    );

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const response = await api.get('/finance/ledger/debts', { params: { kind, ...params } });
            setRows(response.data);
        } catch (error) {
            failed(error, 'Не удалось посчитать долги');
        } finally {
            setLoading(false);
        }
    }, [kind, params]);

    useEffect(() => { load(); }, [load]);

    const openFix = async (row) => {
        setFixing(row);
        form.setFieldsValue({ balance: Number(row.debt), on_date: dayjs(), comment: '' });
        const response = await api.get('/finance/ledger/adjustments', {
            params: { kind, party_id: row.party_id },
        });
        setHistory(response.data);
    };

    const saveFix = async () => {
        const values = await form.validateFields();
        try {
            await api.post('/finance/ledger/adjustments', {
                kind,
                party_id: fixing.party_id,
                balance: values.balance,
                on_date: values.on_date.format('YYYY-MM-DD'),
                company_id: companyId || null,
                comment: values.comment || null,
            });
            message.success('Долг поправлен');
            setFixing(null);
            load();
        } catch (error) {
            failed(error, 'Не удалось сохранить поправку');
        }
    };

    const removeFix = async (id) => {
        try {
            await api.delete(`/finance/ledger/adjustments/${id}`);
            setFixing(null);
            load();
        } catch (error) {
            failed(error, 'Не удалось удалить поправку');
        }
    };

    const openAct = async (row) => {
        const response = await api.get('/finance/ledger/act', {
            params: { kind, party_id: row.party_id, ...params },
        });
        setAct(response.data);
    };

    const visible = rows.filter((row) => row.name.toLowerCase().includes(query.trim().toLowerCase()));
    const total = (positive) => rows.reduce(
        (sum, row) => sum + Math.max(0, (positive ? 1 : -1) * Number(row.debt)), 0
    );

    const columns = [
        {
            title: isCustomer ? 'Клиент' : 'Поставщик',
            key: 'name',
            render: (_, row) => (
                <>
                    <Text strong ellipsis={{ tooltip: row.name }} className="list-line">{row.name}</Text>
                    <Text type="secondary" className="list-sub">
                        с {date(row.first_date)} · оплата {date(row.last_payment_date)}
                    </Text>
                </>
            ),
        },
        {
            title: isCustomer ? 'Отгружено' : 'Получено',
            key: 'documents',
            width: 140,
            align: 'right',
            render: (_, row) => (
                <>
                    <Text className="list-line">{rub(row.documents)}</Text>
                    {Number(row.returns) !== 0 && (
                        <Text type="secondary" className="list-sub">возврат {rub(row.returns)}</Text>
                    )}
                </>
            ),
        },
        { title: 'Оплачено', dataIndex: 'paid', width: 130, align: 'right', render: rub },
        {
            title: 'Долг',
            key: 'debt',
            width: 150,
            align: 'right',
            sorter: (a, b) => Number(a.debt) - Number(b.debt),
            render: (_, row) => (
                <>
                    <Text strong type={Number(row.debt) > 0 ? 'danger' : 'success'} className="list-line">
                        {rub(row.debt)}
                    </Text>
                    {Number(row.debt) < 0 && (
                        <Text type="secondary" className="list-sub">
                            {isCustomer ? 'переплата клиента' : 'наш аванс'}
                        </Text>
                    )}
                    {Number(row.adjustment) !== 0 && <Tag color="gold">с поправкой</Tag>}
                </>
            ),
        },
        {
            key: 'actions',
            width: 90,
            render: (_, row) => (
                <Space size={0}>
                    <Button type="text" title="Акт сверки" icon={<FileTextOutlined />} onClick={() => openAct(row)} />
                    <Button type="text" title="Поправить долг" icon={<EditOutlined />} onClick={() => openFix(row)} />
                </Space>
            ),
        },
    ];

    return (
        <>
            <div className="list-toolbar" style={{ marginBottom: 12 }}>
                <Space wrap>
                    <Tag color="red">{isCustomer ? 'Нам должны' : 'Мы должны'}: {rub(total(true))}</Tag>
                    <Tag color="green">{isCustomer ? 'Переплаты клиентов' : 'Наши авансы'}: {rub(total(false))}</Tag>
                    <Button icon={<ReloadOutlined />} onClick={load}>Обновить</Button>
                </Space>
                <Input.Search
                    allowClear
                    className="list-search"
                    placeholder="Название"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                />
            </div>
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 12 }}
                message={
                    isCustomer
                        ? 'Отгрузки минус проведённые возвраты и оплаты. Маркетплейсы и бартер здесь не считаются.'
                        : 'Проведённые приходы минус отправленные возвраты и оплаты. Бартер здесь не считается.'
                }
                description="Если сумма расходится с фактом, поправьте долг: программа запомнит разницу."
            />
            <Table
                size="small"
                rowKey="party_id"
                className="list-table"
                tableLayout="fixed"
                scroll={{ x: 760 }}
                loading={loading}
                dataSource={visible}
                columns={columns}
                pagination={{ pageSize: 25, hideOnSinglePage: true, showSizeChanger: false }}
            />

            <Modal
                open={Boolean(fixing)}
                title={`Поправка долга: ${fixing?.name || ''}`}
                okText="Сохранить"
                cancelText="Отмена"
                onOk={saveFix}
                onCancel={() => setFixing(null)}
            >
                <Form form={form} layout="vertical">
                    <Form.Item
                        name="balance"
                        label="Каким долг должен быть"
                        extra="Минус означает переплату или аванс"
                        rules={[{ required: true, message: 'Укажите сумму' }]}
                    >
                        <InputNumber style={{ width: '100%' }} precision={2} />
                    </Form.Item>
                    <Form.Item name="on_date" label="На дату" rules={[{ required: true }]}>
                        <DatePicker style={{ width: '100%' }} format="DD.MM.YYYY" />
                    </Form.Item>
                    <Form.Item name="comment" label="Основание">
                        <Input placeholder="Например, акт сверки" maxLength={500} />
                    </Form.Item>
                </Form>
                {history.map((item) => (
                    <div key={item.id} className="list-toolbar">
                        <Text type="secondary">{date(item.date)}: {rub(item.amount)} {item.comment || ''}</Text>
                        <Popconfirm title="Убрать поправку?" onConfirm={() => removeFix(item.id)}>
                            <Button type="link" size="small" danger>Убрать</Button>
                        </Popconfirm>
                    </div>
                ))}
            </Modal>

            <Drawer open={Boolean(act)} width={720} title={`Сверка: ${act?.customer_name || ''}`} onClose={() => setAct(null)}>
                <Table
                    size="small"
                    rowKey={(row, index) => `${row.operation_date}-${index}`}
                    pagination={{ pageSize: 50, hideOnSinglePage: true }}
                    dataSource={act?.lines || []}
                    columns={[
                        { title: 'Дата', dataIndex: 'operation_date', width: 90, render: date },
                        {
                            title: 'Документ',
                            key: 'doc',
                            render: (_, row) => `${row.description}${row.document_number ? ` ${row.document_number}` : ''}`,
                        },
                        {
                            title: 'Сумма',
                            key: 'amount',
                            width: 120,
                            align: 'right',
                            render: (_, row) => rub(Number(row.debit) - Number(row.credit)),
                        },
                        { title: 'Остаток', dataIndex: 'balance', width: 120, align: 'right', render: rub },
                    ]}
                />
            </Drawer>
        </>
    );
};

export const ProfitTab = ({ companyId, companies, accounts, reloadCompanies }) => {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        setLoading(true);
        api.get('/finance/ledger/profit', { params: companyId ? { company_id: companyId } : {} })
            .then((response) => setRows(response.data.months))
            .catch((error) => failed(error, 'Не удалось посчитать прибыль'))
            .finally(() => setLoading(false));
    }, [companyId, accounts]);

    const moveAccount = async (accountId, company) => {
        try {
            await api.put(`/finance/ledger/accounts/${accountId}`, { company_id: company });
            reloadCompanies();
        } catch (error) {
            failed(error, 'Не удалось сменить фирму счёта');
        }
    };

    const money = (title, field, width = 125) => ({ title, dataIndex: field, width, align: 'right', render: rub });

    return (
        <>
            <Space wrap style={{ marginBottom: 12 }}>
                {accounts.map((account) => (
                    <Space key={account.id} size={4}>
                        <Text type="secondary">{account.bank} …{account.number.slice(-4)}</Text>
                        <Select
                            size="small"
                            style={{ width: 220 }}
                            value={account.company_id}
                            options={companies.map((item) => ({ value: item.id, label: item.name }))}
                            onChange={(value) => moveAccount(account.id, value)}
                        />
                    </Space>
                ))}
            </Space>
            <Table
                size="small"
                rowKey="month"
                className="list-table"
                loading={loading}
                dataSource={rows}
                pagination={false}
                scroll={{ x: 760 }}
                columns={[
                    { title: 'Месяц', dataIndex: 'month', width: 90, render: (v) => dayjs(`${v}-01`).format('MM.YYYY') },
                    money('Продажи', 'revenue'),
                    money('Себестоимость', 'cost'),
                    money('Валовая', 'gross_profit'),
                    {
                        title: 'Расходы',
                        key: 'spent',
                        width: 125,
                        align: 'right',
                        render: (_, row) => rub(
                            Number(row.expenses) + Number(row.taxes) + Number(row.marketplace_fees)
                        ),
                    },
                    {
                        title: 'Прибыль',
                        dataIndex: 'profit',
                        width: 130,
                        align: 'right',
                        render: (v) => <Text strong type={Number(v) < 0 ? 'danger' : 'success'}>{rub(v)}</Text>,
                    },
                ]}
                expandable={{
                    expandedRowRender: (row) => (
                        <Space direction="vertical" size={2}>
                            <Text>Возвраты: {rub(row.returns)}</Text>
                            <Text>Комиссии и услуги маркетплейсов: {rub(row.marketplace_fees)}</Text>
                            {Number(row.marketplace_sales) > 0 && (
                                <Text type="warning">
                                    Продажи по отчёту Ozon: {rub(row.marketplace_sales)}. Если в программе продаж меньше,
                                    прибыль за месяц занижена.
                                </Text>
                            )}
                            <Text>Налоги: {rub(row.taxes)}</Text>
                            {row.by_category.map((item) => (
                                <Text key={item.name}>{item.name}: {rub(item.amount)}</Text>
                            ))}
                            <Text>Прочий доход: {rub(row.other_income)}</Text>
                            <Text type="secondary">
                                Себестоимость по последней закупке или заказу (оценка): {rub(row.cost_estimated)}
                            </Text>
                            {Number(row.cost_unknown_revenue) > 0 && (
                                <Text type="warning">
                                    Продажи без известной себестоимости, в прибыль не включены: {rub(row.cost_unknown_revenue)}
                                </Text>
                            )}
                            {Number(row.unsorted_outgoing) > 0 && (
                                <Text type="warning">
                                    Расходы из банка, не разнесённые по статьям: {rub(row.unsorted_outgoing)}
                                </Text>
                            )}
                        </Space>
                    ),
                }}
            />
        </>
    );
};
