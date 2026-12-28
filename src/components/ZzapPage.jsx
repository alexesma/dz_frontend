import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert, Button, Card, Form, Input, Modal, Popconfirm, Select, Space, Table, Tabs, Tag,
    Typography, message,
} from 'antd';
import dayjs from 'dayjs';
import { searchAutopartsByOem } from '../api/autoparts';
import { getWarehouses } from '../api/storage';
import {
    changeZzapStatus, getZzapOrders, getZzapStatus, getZzapStatuses, linkZzapOffer,
    releaseZzapOrder, saveZzapKey, saveZzapSettings, syncZzap, takeZzapOrder,
} from '../api/zzap';
import { fail } from './yandexCommon';

const LinkPart = ({ order, onClose, onDone }) => {
    const [options, setOptions] = useState([]);
    const [value, setValue] = useState();
    const search = async (text) => {
        if (text.trim().length < 3) return;
        try {
            const { data } = await searchAutopartsByOem(text.trim(), 30);
            setOptions(data.map((part) => ({
                value: part.id, label: `${part.brand} ${part.oem_number} — ${part.name || ''}`,
            })));
        } catch (error) {
            await fail(error);
        }
    };
    const save = async () => {
        try {
            await linkZzapOffer(order.code_order, value);
            onDone();
        } catch (error) {
            await fail(error);
        }
    };
    return (
        <Modal open title={`Деталь для «${order.brand} ${order.partnumber}»`} onCancel={onClose}
            onOk={save} okText="Сопоставить" cancelText="Отмена" okButtonProps={{ disabled: !value }}>
            <Select showSearch filterOption={false} onSearch={search} value={value}
                onChange={setValue} options={options} style={{ width: '100%' }}
                placeholder="Начните вводить артикул" />
        </Modal>
    );
};

const StatusDialog = ({ order, onClose, onDone }) => {
    const [statuses, setStatuses] = useState([]);
    const [code, setCode] = useState(order.code_track);
    const [comment, setComment] = useState('');
    const [saving, setSaving] = useState(false);
    useEffect(() => {
        getZzapStatuses().then(({ data }) => setStatuses(data)).catch(fail);
    }, []);
    const save = async () => {
        setSaving(true);
        try {
            await changeZzapStatus(order.code_order, { code_track: code, comment: comment || null });
            message.success('Статус передан на ZZap');
            onDone();
        } catch (error) {
            await fail(error);
            setSaving(false);
        }
    };
    return (
        <Modal open title={`Статус заказа ${order.code_order}`} onCancel={onClose} onOk={save}
            okText="Отправить покупателю" cancelText="Отмена" confirmLoading={saving}
            okButtonProps={{ disabled: code == null }}>
            <Space direction="vertical" style={{ width: '100%' }}>
                <Select style={{ width: '100%' }} value={code} onChange={setCode}
                    options={statuses.map((item) => ({ value: item.code, label: item.name }))} />
                <Input.TextArea rows={3} maxLength={1000} value={comment}
                    placeholder="Комментарий покупателю (необязательно)"
                    onChange={(event) => setComment(event.target.value)} />
            </Space>
        </Modal>
    );
};

const Orders = ({ reload }) => {
    const [data, setData] = useState({ items: [], total: 0 });
    const [filters, setFilters] = useState({ page: 1 });
    const [busy, setBusy] = useState('');
    const [linking, setLinking] = useState(null);
    const [statusOrder, setStatusOrder] = useState(null);

    const load = useCallback(async () => {
        try {
            setData((await getZzapOrders(filters)).data);
        } catch (error) {
            await fail(error);
        }
    }, [filters]);
    useEffect(() => { load(); }, [load]);

    const run = async (name, request, text) => {
        setBusy(name);
        try {
            const { data: result } = await request();
            if (text) message.success(text(result));
        } catch (error) {
            await fail(error);
        }
        await load();
        reload();
        setBusy('');
    };

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <Space wrap>
                <Button type="primary" loading={busy === 'sync'} onClick={() => run('sync',
                    () => syncZzap(14), (result) => `Заказов: ${result.loaded}, новых: ${result.new}`)}>
                    Загрузить из ZZap</Button>
                <Input.Search allowClear placeholder="Номер заказа или артикул" style={{ width: 260 }}
                    onSearch={(q) => setFilters({ page: 1, q: q || undefined })} />
                <Button href="/customer-orders/stock">Комплектация заказов</Button>
            </Space>
            <Table size="small" rowKey="code_order" tableLayout="fixed" dataSource={data.items}
                pagination={{
                    current: filters.page, pageSize: 50, total: data.total, showSizeChanger: false,
                    hideOnSinglePage: true,
                    onChange: (page) => setFilters((old) => ({ ...old, page })),
                }}
                columns={[
                    { title: 'Заказ', width: '26%', render: (_, row) => <div style={{ overflowWrap: 'anywhere' }}>
                        <Typography.Text copyable>{row.code_order}</Typography.Text>
                        <div><Typography.Text type="secondary">
                            {row.created_at ? dayjs(row.created_at).format('DD.MM HH:mm') : ''}
                        </Typography.Text></div>
                        <div>{row.client} {row.phone}</div>
                    </div> },
                    { title: 'Товар', render: (_, row) => <div style={{ overflowWrap: 'anywhere' }}>
                        <strong>{row.brand} {row.partnumber}</strong> · {row.quantity} шт. · {row.price} ₽
                        {row.comment && <div><Typography.Text type="secondary">
                            {row.comment}</Typography.Text></div>}
                        {row.error && <Alert type="warning" showIcon message={row.error}
                            action={row.error.startsWith('Сопоставьте')
                                && <Button size="small" onClick={() => setLinking(row)}>Сопоставить</Button>} />}
                    </div> },
                    { title: 'Статус на ZZap', width: 190, render: (_, row) => <Space direction="vertical" size={4}>
                        <Tag color="blue">{row.status || '—'}</Tag>
                        <Button size="small" onClick={() => setStatusOrder(row)}>Изменить статус</Button>
                    </Space> },
                    { title: 'Комплектация', width: 180, render: (_, row) => {
                        if (row.released) return <Tag>снят с комплектации</Tag>;
                        if (!row.customer_order_id) {
                            return <Button size="small" type="primary" loading={busy === row.code_order}
                                onClick={() => run(row.code_order, () => takeZzapOrder(row.code_order),
                                    () => 'Заказ добавлен в комплектацию')}>В комплектацию</Button>;
                        }
                        return <Space direction="vertical" size={4}>
                            <Tag color="green">в комплектации</Tag>
                            <Popconfirm title="Перестать держать товар? Заказ закроется в обычный срок."
                                okText="Снять" cancelText="Назад"
                                onConfirm={() => run(row.code_order, () => releaseZzapOrder(row.code_order))}>
                                <Button size="small">Снять</Button>
                            </Popconfirm>
                        </Space>;
                    } },
                ]} />
            {linking && <LinkPart order={linking} onClose={() => setLinking(null)}
                onDone={() => {
                    const code = linking.code_order;
                    setLinking(null);
                    run(code, () => takeZzapOrder(code), () => 'Заказ добавлен в комплектацию');
                }} />}
            {statusOrder && <StatusDialog order={statusOrder} onClose={() => setStatusOrder(null)}
                onDone={() => { setStatusOrder(null); load(); }} />}
        </Space>
    );
};

const Settings = ({ status, reload }) => {
    const [warehouses, setWarehouses] = useState([]);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        getWarehouses().then(({ data }) => setWarehouses(data)).catch(fail);
    }, []);
    const run = async (request, text) => {
        setBusy(true);
        try {
            await request();
            message.success(text);
            reload();
        } catch (error) {
            await fail(error);
        } finally {
            setBusy(false);
        }
    };
    return (
        <Space direction="vertical" style={{ width: '100%', maxWidth: 560 }}>
            <Form layout="vertical" onFinish={({ key }) => run(() => saveZzapKey(key), 'Ключ принят')}>
                <Form.Item name="key" label="Ключ ZZap (zzap-api-key)" rules={[{ required: true, min: 10 }]}
                    extra={status.configured ? `Сохранён, заканчивается на ${status.tail}`
                        : 'Ключ выдаёт ваш менеджер ZZap или техподдержка по заявке.'}>
                    <Input.Password autoComplete="off" />
                </Form.Item>
                <Button htmlType="submit" loading={busy}>Сохранить ключ</Button>
            </Form>
            {status.configured && <Form layout="vertical"
                key={`${status.customer_id}-${status.warehouse_id}`} initialValues={status}
                onFinish={({ customer_id: customer, warehouse_id: warehouse }) => run(
                    () => saveZzapSettings({ customer_id: customer, warehouse_id: warehouse }),
                    'Настройки сохранены',
                )}>
                <Form.Item name="customer_id" label="Розничный контрагент для заказов ZZap"
                    rules={[{ required: true }]}>
                    <Select showSearch optionFilterProp="label" options={status.retail_customers
                        .map((item) => ({ value: item.id, label: item.name }))} />
                </Form.Item>
                <Form.Item name="warehouse_id" label="Склад отгрузки" rules={[{ required: true }]}>
                    <Select options={warehouses.map((item) => ({ value: item.id, label: item.name }))} />
                </Form.Item>
                <Button type="primary" htmlType="submit" loading={busy}>Сохранить</Button>
            </Form>}
        </Space>
    );
};

const ZzapPage = () => {
    const [status, setStatus] = useState(null);
    const load = useCallback(() => {
        getZzapStatus().then(({ data }) => setStatus(data)).catch(fail);
    }, []);
    useEffect(() => { load(); }, [load]);
    if (!status) return <Card loading />;
    const ready = status.configured && status.customer_id && status.warehouse_id;
    return (
        <Card title="ZZap">
            {status.sync_error && <Alert type="warning" showIcon message={status.sync_error}
                style={{ marginBottom: 12 }} />}
            <Tabs defaultActiveKey={ready ? 'orders' : 'settings'} items={[
                { key: 'orders', label: 'Заказы (розница)', disabled: !status.configured,
                    children: <Orders reload={load} /> },
                { key: 'settings', label: 'Настройки',
                    children: <Settings status={status} reload={load} /> },
            ]} />
        </Card>
    );
};

export default ZzapPage;
