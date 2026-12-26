import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Input, Space, Statistic, Table, Typography, message } from 'antd';
import { getOneCFinance } from '../api/oneC';
import OneCActModal from './OneCActModal';

const money = (value) => (Number(value) || 0)
    .toLocaleString('ru-RU', { maximumFractionDigits: 0 });

const COLUMNS = [
    ['customer_debt', 'Должен нам'],
    ['customer_advance', 'Аванс от него'],
    ['supplier_debt', 'Мы должны'],
    ['supplier_advance', 'Наш аванс'],
    ['sales', 'Продажи за месяц'],
    ['cost', 'Себестоимость'],
    ['profit', 'Прибыль'],
    ['paid_in', 'Поступило денег'],
    ['paid_out', 'Оплачено нами'],
];

const OneCFinance = () => {
    const [data, setData] = useState({ rows: [] });
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState('');
    const [party, setParty] = useState(null);

    const load = useCallback(() => {
        setLoading(true);
        getOneCFinance()
            .then((response) => setData(response.data))
            .catch(() => message.error('Не удалось загрузить расчёты из 1С'))
            .finally(() => setLoading(false));
    }, []);

    useEffect(load, [load]);

    const rows = (data.rows || [])
        .map((row) => ({ ...row, profit: Number(row.sales || 0) - Number(row.cost || 0) }))
        .filter((row) => row.name.toLowerCase().includes(search.trim().toLowerCase()));
    const total = (key) => rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0);

    return (
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Alert
                type="info"
                showIcon
                message="Это цифры из 1С: они верны настолько, насколько там заведены оплаты и начальные остатки."
            />
            <Space wrap>
                <Input.Search
                    placeholder="Контрагент"
                    allowClear
                    onChange={(event) => setSearch(event.target.value)}
                />
                <Button onClick={load} loading={loading}>Обновить</Button>
                <Typography.Text type="secondary">
                    {data.updated_at
                        ? `Из 1С получено ${new Date(data.updated_at).toLocaleString('ru-RU')}, обновляется раз в час`
                        : 'Данные из 1С ещё не получены'}
                </Typography.Text>
            </Space>
            <Space size="large" wrap>
                {['customer_debt', 'supplier_debt', 'sales', 'profit'].map((key) => (
                    <Statistic
                        key={key}
                        title={COLUMNS.find(([name]) => name === key)[1]}
                        value={money(total(key))}
                        suffix="₽"
                    />
                ))}
            </Space>
            <Table
                rowKey="ref"
                size="small"
                loading={loading}
                dataSource={rows}
                scroll={{ x: 1200 }}
                columns={[
                    { title: 'Контрагент', dataIndex: 'name', fixed: 'left', width: 260 },
                    ...COLUMNS.map(([key, title]) => ({
                        title,
                        dataIndex: key,
                        align: 'right',
                        render: (value) => (Number(value) ? money(value) : '—'),
                        sorter: (a, b) => (Number(a[key]) || 0) - (Number(b[key]) || 0),
                    })),
                    {
                        title: '',
                        key: 'act',
                        fixed: 'right',
                        width: 110,
                        render: (_, row) => (
                            <Button size="small" onClick={() => setParty(row)}>Акт сверки</Button>
                        ),
                    },
                ]}
            />
            {party && <OneCActModal party={party} onClose={() => setParty(null)} />}
        </Space>
    );
};

export default OneCFinance;
