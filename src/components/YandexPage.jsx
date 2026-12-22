import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert, Button, Card, DatePicker, Form, Input, Modal, Popconfirm, Select, Space, Table,
    Tabs, Tag, Typography, message,
} from 'antd';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import { searchAutopartsByOem } from '../api/autoparts';
import { fetchAllCustomersBrief } from '../api/customers';
import { getWarehouses } from '../api/storage';
import {
    changeYandexOrder, confirmYandexShipment, getYandexAct, getYandexLabels, getYandexOrders,
    getYandexShipments, getYandexStatus, linkYandexOffer, saveYandexKey, saveYandexSettings,
    syncYandex,
} from '../api/yandex';

const STATUSES = {
    PROCESSING: ['В обработке', 'gold'], DELIVERY: ['Доставляется', 'blue'],
    PICKUP: ['В пункте выдачи', 'cyan'], DELIVERED: ['Получен', 'green'],
    CANCELLED: ['Отменён', 'default'], UNPAID: ['Не оплачен', 'default'],
    PENDING: ['Ждёт продавца', 'orange'], RETURNED: ['Возвращён', 'red'],
    PARTIALLY_RETURNED: ['Частичный возврат', 'red'], PLACING: ['Оформляется', 'default'],
};
const day = (value) => (value ? dayjs(value).format('DD.MM.YYYY') : '—');

const errorText = async (error) => {
    let data = error.response?.data;
    if (data instanceof Blob) {
        try { data = JSON.parse(await data.text()); } catch { data = null; }
    }
    return typeof data?.detail === 'string' ? data.detail : 'Не удалось выполнить действие';
};
const fail = async (error) => message.error(await errorText(error));

const openPdf = async (request) => {
    try {
        const { data } = await request();
        const url = URL.createObjectURL(data);
        const link = document.createElement('a');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
        await fail(error);
    }
};

// Кнопки заказа зависят от модели: FBS и Экспресс отгружаем Маркету, DBS везём сами.
const actionsFor = (row) => {
    if (['FBS', 'EXPRESS'].includes(row.model)) {
        return row.status === 'PROCESSING' && row.substatus !== 'READY_TO_SHIP'
            ? [['ready', 'Собран', 'Передать Маркету, что заказ собран в одну коробку?']] : [];
    }
    if (row.model !== 'DBS') return [];
    if (row.status === 'PROCESSING') return [['delivery', 'Передан в доставку', 'Отметить заказ переданным в доставку?']];
    if (row.status === 'DELIVERY') {
        return [['pickup', 'В пункте выдачи', 'Отметить, что заказ в пункте выдачи?'],
            ['delivered', 'Получен', 'Отметить заказ полученным покупателем?']];
    }
    return row.status === 'PICKUP'
        ? [['delivered', 'Получен', 'Отметить заказ полученным покупателем?']] : [];
};

const LinkOffer = ({ offer, onClose, onDone }) => {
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
            await linkYandexOffer({ offer_id: offer, autopart_id: value });
            onDone();
        } catch (error) {
            await fail(error);
        }
    };
    return (
        <Modal open title={`Карточка для «${offer}»`} onCancel={onClose} onOk={save}
            okText="Сопоставить" cancelText="Отмена" okButtonProps={{ disabled: !value }}>
            <Select showSearch filterOption={false} onSearch={search} value={value}
                onChange={setValue} options={options} style={{ width: '100%' }}
                placeholder="Начните вводить артикул" />
        </Modal>
    );
};

const Orders = ({ reload }) => {
    const [data, setData] = useState({ items: [], total: 0 });
    const [filters, setFilters] = useState({ page: 1 });
    const [busy, setBusy] = useState('');
    const [offer, setOffer] = useState(null);

    const load = useCallback(async () => {
        try {
            setData((await getYandexOrders(filters)).data);
        } catch (error) {
            await fail(error);
        }
    }, [filters]);
    useEffect(() => { load(); }, [load]);

    const sync = async () => {
        setBusy('sync');
        try {
            const { data: result } = await syncYandex();
            message.success(`Заказов: ${result.loaded}, в сборку: ${result.created}`
                + (result.failed ? `, с ошибкой: ${result.failed}` : ''));
            await load();
            reload();
        } catch (error) {
            await fail(error);
        } finally {
            setBusy('');
        }
    };
    const act = async (row, action) => {
        setBusy(`${row.order_id}`);
        try {
            await changeYandexOrder(row.order_id, action);
            await load();
        } catch (error) {
            await fail(error);
        } finally {
            setBusy('');
        }
    };
    const change = (name, value) => setFilters((old) => ({ ...old, [name]: value, page: 1 }));

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <Space wrap>
                <Button type="primary" loading={busy === 'sync'} onClick={sync}>Загрузить из Маркета</Button>
                <Select allowClear placeholder="Модель" style={{ width: 130 }}
                    onChange={(value) => change('model', value)}
                    options={['FBS', 'EXPRESS', 'DBS', 'FBY'].map((value) => ({ value, label: value }))} />
                <Select allowClear placeholder="Статус" style={{ width: 180 }}
                    onChange={(value) => change('status', value)}
                    options={Object.entries(STATUSES).map(([value, [label]]) => ({ value, label }))} />
                <Input.Search allowClear placeholder="Номер заказа" style={{ width: 200 }}
                    onSearch={(value) => change('q', value || undefined)} />
                <Link to="/customer-orders/stock">Перейти к сборке</Link>
            </Space>
            <Table size="small" rowKey="order_id" tableLayout="fixed" dataSource={data.items}
                pagination={{
                    current: filters.page, pageSize: 50, total: data.total, showSizeChanger: false,
                    hideOnSinglePage: true,
                    onChange: (page) => setFilters((old) => ({ ...old, page })),
                }}
                columns={[
                    { title: 'Заказ', width: '24%', render: (_, row) => (
                        <div>
                            <Typography.Text copyable>{row.order_id}</Typography.Text>
                            <div><Typography.Text type="secondary">
                                {row.model} · отгрузка {day(row.shipment_date)}
                            </Typography.Text></div>
                            {row.test && <Tag>тестовый</Tag>}
                        </div>
                    ) },
                    { title: 'Товары', render: (_, row) => (
                        <div style={{ overflowWrap: 'anywhere' }}>
                            {row.items.map((item) => (
                                <div key={item.offer_id}>
                                    {item.offer_id} × {item.count} · {item.price} ₽
                                    <div><Typography.Text type="secondary">{item.name}</Typography.Text></div>
                                </div>
                            ))}
                            {row.error && <Alert type="warning" showIcon message={row.error}
                                action={row.error.startsWith('Сопоставьте') && <Button size="small"
                                    onClick={() => setOffer(row.error.split('«')[1].split('»')[0])}>
                                    Сопоставить</Button>} />}
                        </div>
                    ) },
                    { title: 'Статус', width: '26%', render: (_, row) => {
                        const [label, color] = STATUSES[row.status] || [row.status, 'default'];
                        return (
                            <Space direction="vertical" size={4}>
                                <Tag color={color}>{row.substatus === 'READY_TO_SHIP' && row.status === 'PROCESSING'
                                    ? 'Готов к отгрузке' : label}</Tag>
                                {row.cancel_requested && <Tag color="red">покупатель просит отменить</Tag>}
                                {row.customer_order_id && <Typography.Text type="secondary">
                                    {row.picked ? 'собран на складе' : 'ждёт сборки'}</Typography.Text>}
                                {actionsFor(row).map(([action, title, question]) => (
                                    <Popconfirm key={action} title={question} okText="Да" cancelText="Нет"
                                        onConfirm={() => act(row, action)}>
                                        <Button size="small" loading={busy === `${row.order_id}`}>{title}</Button>
                                    </Popconfirm>
                                ))}
                                {['FBS', 'EXPRESS', 'DBS'].includes(row.model)
                                    && ['PROCESSING', 'DELIVERY'].includes(row.status) && (
                                    <Button size="small" onClick={() => openPdf(() => getYandexLabels(row.order_id))}>
                                        Ярлыки</Button>
                                )}
                            </Space>
                        );
                    } },
                ]} />
            {offer && <LinkOffer offer={offer} onClose={() => setOffer(null)}
                onDone={() => { setOffer(null); sync(); }} />}
        </Space>
    );
};

const Shipments = ({ campaigns }) => {
    const shops = campaigns.filter((item) => item.model !== 'FBY');
    const [campaign, setCampaign] = useState(shops.find((item) => item.model === 'FBS')?.id || shops[0]?.id);
    const [period, setPeriod] = useState([dayjs().subtract(3, 'day'), dayjs().add(3, 'day')]);
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);

    const load = useCallback(async () => {
        if (!campaign) return;
        setLoading(true);
        try {
            const { data } = await getYandexShipments(campaign, {
                date_from: period[0].format('YYYY-MM-DD'), date_to: period[1].format('YYYY-MM-DD'),
            });
            setItems(data.items);
        } catch (error) {
            setItems([]);
            await fail(error);
        } finally {
            setLoading(false);
        }
    }, [campaign, period]);
    useEffect(() => { load(); }, [load]);

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <Space wrap>
                <Select value={campaign} onChange={setCampaign} style={{ width: 240 }}
                    options={shops.map((item) => ({ value: item.id, label: `${item.name} · ${item.model}` }))} />
                <DatePicker.RangePicker value={period} allowClear={false} format="DD.MM.YYYY"
                    onChange={(value) => value && setPeriod(value)} />
            </Space>
            <Table size="small" rowKey="id" tableLayout="fixed" loading={loading} dataSource={items}
                locale={{ emptyText: 'Отгрузок нет' }}
                columns={[
                    { title: 'Отгрузка', render: (_, row) => (
                        <div>{row.id}<div><Typography.Text type="secondary">
                            {day(row.planIntervalFrom)} · {row.warehouse?.name}</Typography.Text></div></div>
                    ) },
                    { title: 'Заказов', width: 100, render: (_, row) => (row.orderIds || []).length },
                    { title: 'Статус', width: '25%', render: (_, row) => row.statusDescription || row.status },
                    { title: '', width: 170, render: (_, row) => (
                        <Space direction="vertical" size={4}>
                            <Popconfirm title="Подтвердить отгрузку?" okText="Да" cancelText="Нет"
                                onConfirm={async () => {
                                    try {
                                        await confirmYandexShipment(campaign, row.id);
                                        message.success('Отгрузка подтверждена');
                                        await load();
                                    } catch (error) {
                                        await fail(error);
                                    }
                                }}>
                                <Button size="small">Подтвердить</Button>
                            </Popconfirm>
                            <Button size="small" onClick={() => openPdf(() => getYandexAct(campaign, row.id))}>
                                Акт приёма-передачи</Button>
                        </Space>
                    ) },
                ]} />
        </Space>
    );
};

const Settings = ({ status, reload }) => {
    const [customers, setCustomers] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        fetchAllCustomersBrief().then((rows) => setCustomers(rows)).catch(fail);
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
            <Form layout="vertical"
                onFinish={({ key }) => run(() => saveYandexKey(key), 'Токен принят')}>
                <Form.Item name="key" label="Api-Key токен" rules={[{ required: true, min: 10 }]}
                    extra={status.configured ? `Сохранён, заканчивается на ${status.tail}`
                        : 'Кабинет Маркета → Настройки → API и модули → Создать новый токен'}>
                    <Input.Password autoComplete="off" />
                </Form.Item>
                <Button htmlType="submit" loading={busy}>Сохранить токен</Button>
            </Form>
            {status.campaigns.length > 0 && <Typography.Text>
                Магазины: {status.campaigns.map((item) => `${item.name} (${item.model})`).join(', ')}
            </Typography.Text>}
            {status.configured && <Form layout="vertical"
                key={`${status.customer_id}-${status.warehouse_id}`}
                initialValues={status}
                onFinish={({ customer_id: customer, warehouse_id: warehouse }) => run(
                    () => saveYandexSettings({ customer_id: customer, warehouse_id: warehouse }),
                    'Настройки сохранены',
                )}>
                <Form.Item name="customer_id" label="Контрагент для заказов Маркета" rules={[{ required: true }]}>
                    <Select showSearch optionFilterProp="label"
                        options={customers.map((item) => ({ value: item.id, label: item.name }))} />
                </Form.Item>
                <Form.Item name="warehouse_id" label="Склад отгрузки" rules={[{ required: true }]}>
                    <Select options={warehouses.map((item) => ({ value: item.id, label: item.name }))} />
                </Form.Item>
                <Button type="primary" htmlType="submit" loading={busy}>Сохранить</Button>
            </Form>}
        </Space>
    );
};

const YandexPage = () => {
    const [status, setStatus] = useState(null);
    const load = useCallback(() => {
        getYandexStatus().then(({ data }) => setStatus(data)).catch(fail);
    }, []);
    useEffect(() => { load(); }, [load]);
    if (!status) return <Card loading />;
    const ready = status.configured && status.customer_id && status.warehouse_id;

    return (
        <Card title="Яндекс Маркет">
            {status.sync_error && <Alert type="warning" showIcon message={status.sync_error}
                style={{ marginBottom: 12 }} />}
            <Tabs defaultActiveKey={ready ? 'orders' : 'settings'} items={[
                { key: 'orders', label: 'Заказы', disabled: !status.configured,
                    children: <Orders reload={load} /> },
                { key: 'shipments', label: 'Отгрузки', disabled: !status.configured,
                    children: <Shipments campaigns={status.campaigns} /> },
                { key: 'settings', label: 'Настройки',
                    children: <Settings status={status} reload={load} /> },
            ]} />
        </Card>
    );
};

export default YandexPage;
