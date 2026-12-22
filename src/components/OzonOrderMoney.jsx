import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, DatePicker, Input, Space, Table, Tag, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { getOzonOrderMoney, syncOzonRecords } from '../api/ozon';

const rub = (value) => (value == null ? '—'
    : `${value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽`);
const day = (value) => dayjs(value).format('DD.MM.YYYY');
const STATES = {
    accrued: { label: 'Начислено', color: 'green' },
    debt: { label: 'Мы должны Ozon', color: 'red' },
    waiting: { label: 'Ещё не начислено', color: 'gold' },
    none: { label: 'Начислений нет', color: 'default' },
};
const errorText = (error) => (typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail : 'Не удалось получить начисления');

// По каждой позиции заказа: сколько начислил Ozon; расклад — по клику на строку.
const OzonOrderMoney = () => {
    const [period, setPeriod] = useState([dayjs().subtract(20, 'day'), dayjs()]);
    const [data, setData] = useState(null);
    const [search, setSearch] = useState('');
    const [busy, setBusy] = useState('');

    const load = useCallback(async () => {
        setBusy('load');
        try {
            const response = await getOzonOrderMoney({
                date_from: period[0].format('YYYY-MM-DD'), date_to: period[1].format('YYYY-MM-DD'),
            });
            setData(response.data);
        } catch (error) {
            setData(null);
            message.error(errorText(error));
        } finally {
            setBusy('');
        }
    }, [period]);
    useEffect(() => { load(); }, [load]);

    // Ozon отдаёт начисления не больше чем за 7 дней за раз.
    const download = async () => {
        const from = period[0];
        const to = period[1].isAfter(dayjs(), 'day') ? dayjs() : period[1];
        try {
            for (let start = from; !start.isAfter(to, 'day'); start = start.add(7, 'day')) {
                const end = start.add(6, 'day').isAfter(to, 'day') ? to : start.add(6, 'day');
                setBusy(`Загружаем ${day(start)} – ${day(end)}`);
                await syncOzonRecords('finance', {
                    date_from: start.format('YYYY-MM-DD'), date_to: end.format('YYYY-MM-DD'),
                });
            }
        } catch (error) {
            message.error(errorText(error));
        }
        await load();
    };

    const rows = useMemo(() => {
        const wanted = search.trim().toLowerCase();
        return (data?.items || []).filter((row) => !wanted
            || [row.posting_number, row.offer_id, row.name]
                .some((value) => String(value || '').toLowerCase().includes(wanted)));
    }, [data, search]);
    const sum = (state, field) => rows.filter((row) => row.state === state)
        .reduce((total, row) => total + (row[field] || 0), 0);

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <Space wrap>
                <DatePicker.RangePicker value={period} allowClear={false} format="DD.MM.YYYY"
                    onChange={(value) => value && setPeriod(value)} />
                <Input.Search allowClear placeholder="Номер отправления или артикул"
                    style={{ width: 280 }} onChange={(event) => setSearch(event.target.value)} />
                <Button onClick={download} loading={Boolean(busy)}>Загрузить начисления за период</Button>
                {busy && busy !== 'load' && <Typography.Text type="secondary">{busy}</Typography.Text>}
            </Space>
            {data?.missing_days?.length > 0 && <Alert showIcon type="warning"
                message={`Начисления не загружены за ${data.missing_days.length} дн. — суммы могут быть неполными`} />}
            <Space wrap size="large">
                <span>Начислено: <strong>{rub(sum('accrued', 'total'))}</strong></span>
                <span>Мы должны: <strong>{rub(-sum('debt', 'total'))}</strong></span>
                <span>Ждём начислений по заказам на <strong>{rub(sum('waiting', 'order_amount'))}</strong></span>
            </Space>
            <Table size="small" rowKey="key" loading={busy === 'load'} dataSource={rows}
                scroll={{ x: 1000 }} pagination={{ pageSize: 50, showSizeChanger: false, hideOnSinglePage: true }}
                columns={[
                    { title: 'Заказ', dataIndex: 'posting_number', width: 190, render: (value, row) => (
                        <div><Typography.Text copyable>{value}</Typography.Text>
                            <div><Typography.Text type="secondary">{day(row.date)}</Typography.Text></div></div>
                    ) },
                    { title: 'Позиция', dataIndex: 'offer_id', width: 280, render: (value, row) => (
                        <div>{value}<div><Typography.Text type="secondary">{row.name}</Typography.Text></div></div>
                    ) },
                    { title: 'Шт.', dataIndex: 'quantity', width: 60 },
                    { title: 'Цена в заказе', dataIndex: 'order_amount', width: 120, align: 'right', render: rub },
                    { title: 'Начислено', dataIndex: 'total', width: 120, align: 'right',
                        sorter: (a, b) => (a.total || 0) - (b.total || 0),
                        render: (value) => <strong>{rub(value)}</strong> },
                    { title: '', dataIndex: 'state', width: 160,
                        filters: Object.entries(STATES).map(([value, item]) => ({ value, text: item.label })),
                        onFilter: (value, row) => row.state === value,
                        render: (value) => <Tag color={STATES[value].color}>{STATES[value].label}</Tag> },
                ]}
                expandable={{
                    rowExpandable: (row) => row.lines.length > 0,
                    expandedRowRender: (row) => <Table size="small" pagination={false}
                        rowKey={(line) => `${line.date}-${line.label}-${line.amount}`} dataSource={row.lines}
                        columns={[
                            { title: 'Дата', dataIndex: 'date', width: 120, render: day },
                            { title: 'За что', dataIndex: 'label' },
                            { title: 'Сумма', dataIndex: 'amount', width: 140, align: 'right', render: rub },
                        ]} />,
                }} />
            <Typography.Text type="secondary">
                «Начислено» — сколько Ozon записал на ваш счёт за позицию; деньги приходят общими выплатами
                за период. Общие расходы без привязки к товару сюда не входят.
            </Typography.Text>
        </Space>
    );
};

export default OzonOrderMoney;
