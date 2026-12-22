import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Input, Select, Space, Spin, Table, message } from 'antd';
import {
    SUPPLIER_APIS, getSupplierApiOrders, getSupplierApiProviders, getSupplierApiStatus,
    saveSupplierApiCredentials, saveSupplierApiProvider,
} from '../api/supplierApi';

const errorText = (error) => error.response?.data?.detail || 'Не удалось выполнить запрос';
const money = (value) => (value == null ? '—'
    : Number(value).toLocaleString('ru-RU', { minimumFractionDigits: 2 }));
const normalize = (value) => String(value || '').toLowerCase().replace(/[^a-zа-я0-9]/g, '');

function Orders({ service }) {
    const [rows, setRows] = useState([]);
    const [days, setDays] = useState(30);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const { data } = await getSupplierApiOrders(service, days);
            setRows(data.items.map((row, index) => ({ ...row, key: index })));
        } catch (failure) {
            setError(errorText(failure));
        } finally {
            setLoading(false);
        }
    }, [service, days]);
    useEffect(() => { load(); }, [load]);
    return <Space direction="vertical" style={{ width: '100%' }}>
        <Space wrap>
            <Select value={days} onChange={setDays} options={[7, 30, 90].map((value) => (
                { value, label: `За ${value} дней` }))} />
            <Button loading={loading} onClick={load}>Обновить</Button>
        </Space>
        {error && <Alert showIcon type="error" message={error} />}
        <Table size="small" loading={loading} dataSource={rows} scroll={{ x: 700 }}
            columns={[
                { title: 'Дата', dataIndex: 'date' },
                { title: 'Номер', dataIndex: 'number' },
                { title: 'Деталь', render: (_, row) => `${row.brand || ''} ${row.oem || ''}` },
                { title: 'Кол-во', dataIndex: 'quantity' },
                { title: 'Цена, ₽', dataIndex: 'price', render: money },
                { title: 'Статус', dataIndex: 'status' },
            ]} />
    </Space>;
}

export default function SupplierApiPanel({ service }) {
    const {
        title, secret, hint, note = '', names = [normalize(SUPPLIER_APIS[service].title)],
    } = SUPPLIER_APIS[service];
    const [state, setState] = useState(null);
    const [providers, setProviders] = useState([]);
    const [changing, setChanging] = useState(false);
    const [login, setLogin] = useState('');
    const [password, setPassword] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        setError('');
        try {
            const { data } = await getSupplierApiStatus(service);
            setState(data);
            setLogin(data.login);
            setChanging(false);
            if (data.configured) setProviders((await getSupplierApiProviders()).data.items);
        } catch (failure) {
            setError(errorText(failure));
        }
    }, [service]);
    useEffect(() => { load(); }, [load]);

    const save = async () => {
        setSaving(true);
        try {
            await saveSupplierApiCredentials(service, login.trim(), password.trim());
            setPassword('');
            message.success(`${title} принял доступы, они сохранены`);
            await load();
        } catch (failure) {
            message.error(errorText(failure), 8);
        } finally {
            setSaving(false);
        }
    };
    const choose = async (providerId) => {
        try {
            await saveSupplierApiProvider(service, providerId ?? null);
            await load();
        } catch (failure) {
            message.error(errorText(failure));
        }
    };

    if (!state) return error ? <Alert showIcon type="error" message={error} /> : <Spin />;
    const form = <Space wrap>
        <Input style={{ width: 220 }} placeholder="Логин" value={login} autoComplete="off"
            onChange={(event) => setLogin(event.target.value)} />
        <Input.Password style={{ width: 260 }} placeholder={secret} value={password}
            autoComplete="new-password" onChange={(event) => setPassword(event.target.value)} />
        <Button type="primary" loading={saving} disabled={!login.trim() || !password.trim()}
            onClick={save}>Проверить и сохранить</Button>
    </Space>;
    if (!state.configured) {
        return <Space direction="vertical">
            <Alert showIcon type="info" message={`Введите доступы ${title}`} description={hint} />
            {form}
        </Space>;
    }
    const suggested = !state.provider_id && providers.find((row) => (
        names.some((name) => normalize(`${row.name} ${row.legal_name}`).includes(name))));
    return <Space direction="vertical" style={{ width: '100%' }}>
        {error && <Alert showIcon type="error" message={error} />}
        <Space wrap>
            <span>Доступы сохранены (логин {state.login})</span>
            <Button type="link" onClick={() => setChanging(!changing)}>
                {changing ? 'Отмена' : 'Заменить'}</Button>
        </Space>
        {changing && form}
        <Select allowClear showSearch optionFilterProp="label" style={{ width: 420, maxWidth: '100%' }}
            placeholder={`Наш поставщик для заказов ${title}`}
            value={state.provider_id || undefined} onChange={choose}
            options={providers.map((row) => ({
                value: row.id,
                label: [row.name, row.legal_name, row.inn && `ИНН ${row.inn}`].filter(Boolean).join(' · '),
            }))} />
        {suggested && <Alert showIcon type="info"
            message={`Похоже, ${title} — это поставщик «${suggested.name}»`}
            action={<Button onClick={() => choose(suggested.id)}>Привязать</Button>} />}
        {!state.provider_id && !suggested && <Alert showIcon type="warning"
            message={`Выберите поставщика, на которого записывать заказы ${title}. Без этого заказать нельзя.`} />}
        <Alert showIcon type="info" message="Как заказывать"
            description={`Откройте «Прайсы по артикулу», найдите номер и добавьте предложение ${title} в корзину. Заказ уходит по API и виден в «Отслеживании заказов».${note}`} />
        <Orders service={service} />
    </Space>;
}
