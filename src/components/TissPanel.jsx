import React, { useEffect, useState } from 'react';
import {
    Alert, Button, Input, InputNumber, Modal, Select, Space, Spin, Table, Tabs, Tag, message,
} from 'antd';
import {
    createTissOrder, getTissOrders, getTissProducts, getTissReferences, getTissStatus,
    getTissProviders, saveTissKey, saveTissSettings, searchTissOffers,
} from '../api/tiss';

const errorText = (error) => error.response?.data?.detail || 'Не удалось выполнить запрос';
const money = (value) => Number(value).toLocaleString('ru-RU', { minimumFractionDigits: 2 });
const day = (value) => (value ? new Date(value).toLocaleDateString('ru-RU') : '—');

const BLOCKS = {
    RequestedProduct: 'Запрошенный', PairProduct: 'Парный', DiscountedProduct: 'Уценка',
    KitProduct: 'Комплект', ComponentProduct: 'Деталь комплекта',
    AnalogProduct: 'Аналог', AnalogOnOrderProduct: 'Аналог под заказ',
};
const STATUSES = {
    Draft: ['Не обработан', 'default'], Processing: ['В работе', 'blue'],
    Ready: ['Готов к выдаче', 'green'], Shipped: ['Отгружен', 'green'],
    Cancelled: ['Отменён', 'red'], Error: ['Ошибка', 'red'],
};
const status = (value) => {
    const [label, color] = STATUSES[value] || [value, 'default'];
    return <Tag color={color}>{label}</Tag>;
};

function Orders() {
    const [rows, setRows] = useState([]);
    const [days, setDays] = useState(30);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const load = async (period) => {
        setLoading(true);
        setError('');
        try {
            const { data } = await getTissOrders(period);
            setRows(data.items);
        } catch (failure) {
            setError(errorText(failure));
        } finally {
            setLoading(false);
        }
    };
    useEffect(() => { load(days); }, [days]);
    return <Space direction="vertical" style={{ width: '100%' }}>
        <Space wrap>
            <Select value={days} onChange={setDays} options={[7, 30, 90].map((value) => (
                { value, label: `За ${value} дней` }))} />
            <Button loading={loading} onClick={() => load(days)}>Обновить</Button>
        </Space>
        {error && <Alert showIcon type="error" message={error} />}
        <Table size="small" loading={loading} dataSource={rows} scroll={{ x: 700 }}
            // у предварительных записей TISS нулевой id
            rowKey={(row) => `${row.id}-${row.createdAt}-${row.status}`}
            expandable={{ expandedRowRender: (row) => <Table size="small" pagination={false}
                dataSource={row.products} rowKey={(item) => `${item.id}-${item.productCode}-${item.status}`}
                columns={[
                    { title: 'Артикул', render: (_, item) => `${item.brandName || ''} ${item.productCode}` },
                    { title: 'Наименование', dataIndex: 'productName' },
                    { title: 'Кол-во', dataIndex: 'quantity' },
                    { title: 'Сумма', dataIndex: 'totalPrice', render: money },
                    { title: 'Поставка', dataIndex: 'deliveryDate', render: day },
                    { title: 'Статус', dataIndex: 'status', render: status },
                ]} /> }}
            columns={[
                { title: 'Дата', dataIndex: 'createdAt', render: day },
                { title: 'Номер', dataIndex: 'number', render: (value) => value || 'ещё не присвоен' },
                { title: 'Статус', dataIndex: 'status', render: status },
                { title: 'Позиций', dataIndex: 'itemsCount' },
                { title: 'Сумма', dataIndex: 'totalAmount', render: money },
                { title: 'Комментарий', dataIndex: 'comment' },
            ]} />
    </Space>;
}

function Offers({ contractId, outletId, basket, onAdd }) {
    const [code, setCode] = useState('');
    const [brands, setBrands] = useState([]);
    const [brand, setBrand] = useState();
    const [rows, setRows] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [amounts, setAmounts] = useState({});

    // договор или точка изменились — прежние цены к ним не относятся
    useEffect(() => { setRows(null); }, [contractId, outletId]);

    const run = async (action) => {
        setLoading(true);
        setError('');
        try {
            await action();
        } catch (failure) {
            setError(errorText(failure));
        } finally {
            setLoading(false);
        }
    };

    const loadOffers = (article, name) => run(async () => {
        setBrand(name);
        const { data } = await searchTissOffers({
            code: article, brand: name, contract_id: contractId, outlet_id: outletId,
        });
        const catalog = Object.fromEntries(data.products.map((item) => [item.id, item]));
        setRows(data.items.map((item) => ({
            ...item, searchId: data.searchId, product: catalog[item.productId],
        })));
    });

    const search = () => run(async () => {
        setRows(null);
        setBrand(undefined);
        const { data } = await getTissProducts(code.trim());
        const names = [...new Set(data.items.map((item) => item.brandName))];
        setBrands(names);
        if (!names.length) setError('TISS не знает такого артикула');
        if (names.length === 1) await loadOffers(code.trim(), names[0]);
    });

    return <Space direction="vertical" style={{ width: '100%' }}>
        <Space wrap>
            <Input.Search style={{ width: 320 }} placeholder="Артикул" value={code} enterButton="Найти"
                disabled={!contractId || !outletId} loading={loading}
                onChange={(event) => setCode(event.target.value)} onSearch={search} />
            {brands.length > 1 && <Select style={{ minWidth: 200 }} placeholder="Выберите бренд"
                value={brand} onChange={(name) => loadOffers(code.trim(), name)}
                options={brands.map((name) => ({ value: name, label: name }))} />}
        </Space>
        {error && <Alert showIcon type="error" message={error} />}
        {rows && <Table size="small" loading={loading} dataSource={rows} rowKey="offerId"
            scroll={{ x: 900 }} locale={{ emptyText: 'Предложений нет' }}
            columns={[
                { title: 'Деталь', render: (_, row) => <>
                    <strong>{row.product?.brand?.name} {row.product?.code}</strong>
                    <div>{row.product?.name}</div>
                    <Tag>{BLOCKS[row.offeringBlockType] || row.offeringBlockType}</Tag>
                </> },
                { title: 'Склад', render: (_, row) => <>{row.warehouse?.name}
                    <div>{row.isOwnProduct ? <Tag color="green">склад TISS</Tag> : <Tag>под заказ</Tag>}
                        {!row.isReturnable && <Tag color="red">без возврата</Tag>}</div></> },
                { title: 'Поставка', sorter: (a, b) => a.deliveryInfo.workDays - b.deliveryInfo.workDays,
                    render: (_, row) => `${day(row.deliveryInfo.date)} (${row.deliveryInfo.workDays} раб. дн.)` },
                { title: 'Остаток', render: (_, row) => <>{row.amount}
                    {row.minPackSize > 1 && <div>кратно {row.minPackSize}</div>}</> },
                { title: 'Цена', dataIndex: 'price', sorter: (a, b) => a.price - b.price, render: money },
                { title: '', width: 200, render: (_, row) => {
                    const step = row.minPackSize || 1;
                    const added = basket.some((item) => item.offerId === row.offerId);
                    const quantity = amounts[row.offerId] || step;
                    return <Space.Compact>
                        <InputNumber min={step} step={step} max={row.amount} value={quantity}
                            disabled={!row.amount} style={{ width: 80 }}
                            onChange={(value) => setAmounts({ ...amounts, [row.offerId]: value })} />
                        <Button disabled={added || row.amount < step || quantity % step !== 0}
                            onClick={() => onAdd({ ...row, quantity })}>
                            {added ? 'Добавлено' : 'В заказ'}</Button>
                    </Space.Compact>;
                } },
            ]} />}
    </Space>;
}

function KeyForm({ onSaved }) {
    const [key, setKey] = useState('');
    const [saving, setSaving] = useState(false);
    const save = async () => {
        setSaving(true);
        try {
            await saveTissKey(key.trim());
            setKey('');
            message.success('Ключ принят TISS и сохранён');
            onSaved();
        } catch (failure) {
            message.error(errorText(failure));
        } finally {
            setSaving(false);
        }
    };
    return <Space.Compact style={{ width: 420, maxWidth: '100%' }}>
        <Input.Password placeholder="Ключ API TISS" value={key} autoComplete="new-password"
            onChange={(event) => setKey(event.target.value)} />
        <Button type="primary" loading={saving} disabled={key.trim().length < 8} onClick={save}>
            Сохранить</Button>
    </Space.Compact>;
}

export default function TissPanel() {
    const [configured, setConfigured] = useState(null);
    const [tail, setTail] = useState('');
    const [changing, setChanging] = useState(false);
    const [refs, setRefs] = useState({ contracts: [], outlets: [] });
    const [contractId, setContractId] = useState();
    const [outletId, setOutletId] = useState();
    const [providers, setProviders] = useState([]);
    const [providerId, setProviderId] = useState();
    const [basket, setBasket] = useState([]);
    const [phone, setPhone] = useState('');
    const [comment, setComment] = useState('');
    const [error, setError] = useState('');

    const load = async () => {
        setError('');
        try {
            const { data } = await getTissStatus();
            setConfigured(data.configured);
            setTail(data.tail);
            setChanging(false);
            setContractId(data.contract_id || undefined);
            setOutletId(data.outlet_id || undefined);
            setPhone(data.phone || '');
            setProviderId(data.provider_id || undefined);
            if (data.configured) {
                setProviders((await getTissProviders()).data.items);
                setRefs((await getTissReferences()).data);
            }
        } catch (failure) {
            setError(errorText(failure));
        }
    };
    useEffect(() => { load(); }, []);

    const outlets = refs.outlets.filter((outlet) => (
        !contractId || (outlet.contracts || []).some((item) => item.id === contractId)));
    const total = basket.reduce((sum, row) => sum + row.price * row.quantity, 0);
    const ready = contractId && outletId && basket.length && phone.trim().length >= 5;

    const save = async (values) => {
        try {
            await saveTissSettings(values);
        } catch (failure) {
            message.error(errorText(failure));
        }
    };
    const choose = (field, setter) => (value) => {
        setter(value);
        save({ [field]: value ?? null });
        setBasket([]);
    };
    const suggested = !providerId && providers.find((row) => row.suggested);

    const order = () => Modal.confirm({
        title: `Оформить заказ в TISS на ${money(total)}?`,
        content: 'Это настоящий заказ поставщику. Позиции, которые подорожают при обработке, TISS исключит.',
        okText: 'Заказать', cancelText: 'Назад',
        onOk: async () => {
            try {
                const { data } = await createTissOrder({
                    contractId, outletId, phoneNumber: phone.trim(), comment,
                    items: basket.map((row) => ({
                        searchId: row.searchId, offerId: row.offerId,
                        quantity: row.quantity, price: row.price,
                        oem: row.product?.code, brand: row.product?.brand?.name,
                        name: row.product?.name, delivery_days: row.deliveryInfo.workDays,
                    })),
                });
                setBasket([]);
                setComment('');
                message.success('Заказ отправлен в TISS. Статус смотрите на вкладке «Заказы».', 8);
                if (data.warning) message.warning(data.warning, 10);
            } catch (failure) {
                // без ответа неизвестно, создан ли заказ: повтор может его задвоить
                Modal.error({
                    title: 'Заказ не подтверждён',
                    content: `${errorText(failure)}. Перед повтором проверьте вкладку «Заказы».`,
                });
            }
        },
    });

    // ошибка загрузки (например, ключ отозван) не должна прятать ввод нового
    if (configured === null) {
        return error ? <Alert showIcon type="error" message={error} /> : <Spin />;
    }
    if (!configured) {
        return <Space direction="vertical">
            <Alert showIcon type="info" message="Введите ключ TISS"
                description="Ключ создаётся на my.tiss.ru: настройки → «Управление API ключами», под основной учётной записью." />
            <KeyForm onSaved={load} />
        </Space>;
    }

    return <Space direction="vertical" style={{ width: '100%' }}>
        {error && <Alert showIcon type="error" message={error} />}
        <Space wrap>
            <span>Ключ сохранён{tail && ` (…${tail})`}</span>
            <Button type="link" onClick={() => setChanging(!changing)}>
                {changing ? 'Отмена' : 'Заменить ключ'}</Button>
            {changing && <KeyForm onSaved={load} />}
        </Space>
        <Space wrap>
            <Select style={{ minWidth: 260 }} placeholder="Договор" value={contractId}
                onChange={choose('contract_id', setContractId)}
                options={refs.contracts.map((row) => ({ value: row.id, label: `${row.number} ${row.name}` }))} />
            <Select style={{ minWidth: 320 }} placeholder="Торговая точка" value={outletId}
                onChange={choose('outlet_id', setOutletId)}
                options={outlets.map((row) => ({ value: row.id, label: `${row.cityName}, ${row.address}` }))} />
            <Select allowClear showSearch optionFilterProp="label" style={{ minWidth: 280 }}
                placeholder="Наш поставщик для заказов TISS" value={providerId}
                onChange={(value) => { setProviderId(value); save({ provider_id: value ?? null }); }}
                options={providers.map((row) => ({
                    value: row.id,
                    label: [row.name, row.legal_name, row.inn && `ИНН ${row.inn}`].filter(Boolean).join(' · '),
                }))} />
            <Input style={{ width: 240 }} addonBefore="Телефон" placeholder="+7…" value={phone}
                onChange={(event) => setPhone(event.target.value)}
                onBlur={async () => {
                    await save({ phone: phone.trim() });
                    if (phone.trim()) message.success('Телефон сохранён');
                }} />
        </Space>
        {phone.trim().length < 5 && <Alert showIcon type="warning"
            message="Впишите телефон: без него TISS не принимает заказы." />}
        {suggested && <Alert showIcon type="info"
            message={`Похоже, TISS — это поставщик «${suggested.name}»`}
            action={<Button onClick={() => {
                setProviderId(suggested.id);
                save({ provider_id: suggested.id });
            }}>Привязать</Button>} />}
        {!providerId && !suggested && providers.length > 0 && <Alert showIcon type="info"
            message="Выберите поставщика, на которого записывать заказы TISS. Если его ещё нет, заведите в «Поставщиках»." />}
        <Tabs items={[
            { key: 'offers', label: 'Предложения', children: <Offers contractId={contractId}
                outletId={outletId} basket={basket} onAdd={(row) => setBasket([...basket, row])} /> },
            { key: 'basket', label: `Заказ (${basket.length})`, children: <Space direction="vertical"
                style={{ width: '100%' }}>
                <Table size="small" rowKey="offerId" dataSource={basket} pagination={false}
                    locale={{ emptyText: 'Добавьте позиции из предложений' }}
                    columns={[
                        { title: 'Деталь', render: (_, row) => `${row.product?.brand?.name} ${row.product?.code}` },
                        { title: 'Кол-во', dataIndex: 'quantity' },
                        { title: 'Цена', dataIndex: 'price', render: money },
                        { title: 'Поставка', render: (_, row) => day(row.deliveryInfo.date) },
                        { title: '', render: (_, row) => <Button size="small" danger onClick={() => (
                            setBasket(basket.filter((item) => item.offerId !== row.offerId)))}>
                            Убрать</Button> },
                    ]} />
                <Input.TextArea style={{ maxWidth: 480 }} placeholder="Комментарий" maxLength={1000}
                    value={comment} onChange={(event) => setComment(event.target.value)} />
                <Button type="primary" disabled={!ready} onClick={order}>
                    Оформить заказ на {money(total)}</Button>
            </Space> },
            { key: 'orders', label: 'Заказы', children: <Orders /> },
        ]} />
    </Space>;
}
