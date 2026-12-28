import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert, Button, Card, Form, Input, Modal, Select, Space, Table, Tabs, Tag, Typography, message,
} from 'antd';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import { searchAutopartsByOem } from '../api/autoparts';
import { fetchAllCustomersBrief } from '../api/customers';
import { getWarehouses } from '../api/storage';
import {
    getWbOrders, getWbStatus, linkWbOffer, saveWbKey, saveWbSettings, syncWb,
} from '../api/wb';
import { WB } from '../utils/marketplaces';
import { fail } from './yandexCommon';
import WbMoney from './WbMoney';
import WbProducts from './WbProducts';
import WbReturns from './WbReturns';
import WbReviews from './WbReviews';
import WbSupplies from './WbSupplies';

const STATUSES = {
    new: ['Новое', 'gold'], confirm: ['На сборке', 'blue'],
    complete: ['В доставке', 'green'], cancel: ['Отменено', 'default'],
};
const WB_STATUSES = {
    waiting: 'в работе', sorted: 'отсортировано', sold: 'получено', canceled: 'отменено',
    canceled_by_client: 'отказ при получении', declined_by_client: 'отменил покупатель',
    defect: 'брак', ready_for_pickup: 'в пункте выдачи', postponed_delivery: 'доставка отложена',
};
export const LinkOffer = ({ article, onClose, onDone }) => {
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
            await linkWbOffer({ article, autopart_id: value });
            onDone();
        } catch (error) {
            await fail(error);
        }
    };
    return (
        <Modal open title={`Карточка для «${article}»`} onCancel={onClose} onOk={save}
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
    const [busy, setBusy] = useState(false);
    const [article, setArticle] = useState(null);

    const load = useCallback(async () => {
        try {
            setData((await getWbOrders(filters)).data);
        } catch (error) {
            await fail(error);
        }
    }, [filters]);
    useEffect(() => { load(); }, [load]);

    const sync = async () => {
        setBusy(true);
        try {
            const { data: result } = await syncWb();
            message.success(`Заданий: ${result.loaded}, в сборку: ${result.created}`
                + (result.failed ? `, с ошибкой: ${result.failed}` : ''));
            await load();
            reload();
        } catch (error) {
            await fail(error);
        } finally {
            setBusy(false);
        }
    };
    const change = (name, value) => setFilters((old) => ({ ...old, [name]: value, page: 1 }));
    const sticker = async (number) => {
        try {
            const missing = await WB.printOrder(number);
            if (missing.length) message.warning('WB пока не отдал стикер');
        } catch (error) {
            await fail(error);
        }
    };

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <Space wrap>
                <Button type="primary" loading={busy} onClick={sync}>Загрузить из WB</Button>
                <Select allowClear placeholder="Статус" style={{ width: 180 }}
                    onChange={(value) => change('status', value)}
                    options={Object.entries(STATUSES).map(([value, [label]]) => ({ value, label }))} />
                <Input.Search allowClear placeholder="Номер или артикул" style={{ width: 220 }}
                    onSearch={(value) => change('q', value || undefined)} />
                <Link to="/customer-orders/stock/wb">Перейти к сборке</Link>
            </Space>
            <Table size="small" rowKey="order_id" tableLayout="fixed" dataSource={data.items}
                pagination={{
                    current: filters.page, pageSize: 50, total: data.total, showSizeChanger: false,
                    hideOnSinglePage: true,
                    onChange: (page) => setFilters((old) => ({ ...old, page })),
                }}
                columns={[
                    { title: 'Задание', width: '24%', render: (_, row) => (
                        <div>
                            <Typography.Text copyable>{row.order_id}</Typography.Text>
                            <div><Typography.Text type="secondary">
                                {row.created_at ? dayjs(row.created_at).format('DD.MM HH:mm') : ''}
                                {row.supply_id ? ` · ${row.supply_id}` : ''}
                            </Typography.Text></div>
                        </div>
                    ) },
                    { title: 'Товар', render: (_, row) => (
                        <div style={{ overflowWrap: 'anywhere' }}>
                            {row.article} · {row.price} ₽
                            <div><Typography.Text type="secondary">{row.name}</Typography.Text></div>
                            {row.marking && <Tag color="purple">нужна маркировка</Tag>}
                            {row.error && <Alert type="warning" showIcon message={row.error}
                                action={row.error.startsWith('Сопоставьте') && <Button size="small"
                                    onClick={() => setArticle(row.article)}>Сопоставить</Button>} />}
                        </div>
                    ) },
                    { title: 'Статус', width: '24%', render: (_, row) => {
                        const [label, color] = STATUSES[row.status] || [row.status, 'default'];
                        return (
                            <Space direction="vertical" size={4}>
                                <Tag color={color}>{label}</Tag>
                                <Typography.Text type="secondary">
                                    WB: {WB_STATUSES[row.wb_status] || row.wb_status || '—'}
                                </Typography.Text>
                                {['confirm', 'complete'].includes(row.status)
                                    && <Button size="small" onClick={() => sticker(row.order_id)}>Стикер</Button>}
                            </Space>
                        );
                    } },
                ]} />
            {article && <LinkOffer article={article} onClose={() => setArticle(null)}
                onDone={() => { setArticle(null); sync(); }} />}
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
            <Form layout="vertical" onFinish={({ key }) => run(() => saveWbKey(key), 'Токен принят')}>
                <Form.Item name="key" label="Токен WB API" rules={[{ required: true, min: 10 }]}
                    extra={status.configured ? `Сохранён, заканчивается на ${status.tail}`
                        : 'Кабинет продавца → Интеграции по API → Создать токен → Для интеграции вручную. Категории: Маркетплейс, Контент, Цены и скидки, Возвраты покупателями, Вопросы и отзывы, Финансы; доступ «Чтение и запись».'}>
                    <Input.Password autoComplete="off" />
                </Form.Item>
                <Button htmlType="submit" loading={busy}>Сохранить токен</Button>
            </Form>
            {status.seller_name && <Typography.Text>Продавец: {status.seller_name}</Typography.Text>}
            {status.configured && <Form layout="vertical"
                key={`${status.customer_id}-${status.warehouse_id}`} initialValues={status}
                onFinish={({ customer_id: customer, warehouse_id: warehouse }) => run(
                    () => saveWbSettings({ customer_id: customer, warehouse_id: warehouse }),
                    'Настройки сохранены',
                )}>
                <Form.Item name="customer_id" label="Контрагент для заказов WB" rules={[{ required: true }]}>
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

const WbPage = () => {
    const [status, setStatus] = useState(null);
    const load = useCallback(() => {
        getWbStatus().then(({ data }) => setStatus(data)).catch(fail);
    }, []);
    useEffect(() => { load(); }, [load]);
    if (!status) return <Card loading />;
    const ready = status.configured && status.customer_id && status.warehouse_id;

    return (
        <Card title="Wildberries">
            {status.sync_error && <Alert type="warning" showIcon message={status.sync_error}
                style={{ marginBottom: 12 }} />}
            <Tabs defaultActiveKey={ready ? 'orders' : 'settings'} destroyOnHidden items={[
                { key: 'orders', label: 'Заказы', disabled: !status.configured,
                    children: <Orders reload={load} /> },
                { key: 'supplies', label: 'Поставки', disabled: !status.configured,
                    children: <WbSupplies /> },
                { key: 'products', label: 'Товары, остатки, цены', disabled: !status.configured,
                    children: <WbProducts status={status} reload={load} /> },
                { key: 'returns', label: 'Возвраты', disabled: !status.configured,
                    children: <WbReturns /> },
                { key: 'reviews', label: 'Отзывы и вопросы', disabled: !status.configured,
                    children: <WbReviews /> },
                { key: 'money', label: 'Деньги', disabled: !status.configured,
                    children: <WbMoney /> },
                { key: 'settings', label: 'Настройки',
                    children: <Settings status={status} reload={load} /> },
            ]} />
        </Card>
    );
};

export default WbPage;
