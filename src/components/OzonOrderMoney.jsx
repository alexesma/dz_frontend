import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert, Button, DatePicker, Input, Segmented, Space, Table, Tag, Typography, message,
} from 'antd';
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
const VIEWS = [
    { value: 'sold', label: 'Проданные', states: ['accrued'] },
    { value: 'waiting', label: 'Ждём начисления', states: ['waiting'] },
    { value: 'loss', label: 'Отмены и долги', states: ['debt', 'none'] },
    { value: 'all', label: 'Все', states: Object.keys(STATES) },
];
const errorText = (error) => (typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail : 'Не удалось получить начисления');

const Line = ({ label, value, total }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '3px 0',
        fontWeight: total ? 600 : 400, borderTop: total ? '1px solid #d9d9d9' : 0 }}>
        <span>{label}</span>
        <span style={{ whiteSpace: 'nowrap' }}>{rub(value)}</span>
    </div>
);

// По каждой позиции заказа: сколько начислил Ozon; расклад — по клику на строку.
const OzonOrderMoney = () => {
    const [period, setPeriod] = useState([dayjs().subtract(20, 'day'), dayjs()]);
    const [data, setData] = useState(null);
    const [search, setSearch] = useState('');
    const [busy, setBusy] = useState('');
    const [view, setView] = useState('sold');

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
    const shown = rows.filter((row) => VIEWS.find((item) => item.value === view)
        .states.includes(row.state));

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
                <span>Мы должны: <strong>{rub(Math.abs(sum('debt', 'total')))}</strong></span>
                <span>Ждём начислений по заказам на <strong>{rub(sum('waiting', 'order_amount'))}</strong></span>
            </Space>
            <Segmented value={view} onChange={setView}
                options={VIEWS.map(({ value, label }) => ({ value, label }))} />
            <Table size="small" rowKey="key" loading={busy === 'load'} dataSource={shown}
                tableLayout="fixed" pagination={{ pageSize: 50, showSizeChanger: false, hideOnSinglePage: true }}
                columns={[
                    { title: 'Заказ', dataIndex: 'posting_number', width: '30%', render: (value, row) => (
                        <div><Typography.Text copyable>{value}</Typography.Text>
                            <div><Typography.Text type="secondary">{day(row.date)}</Typography.Text></div></div>
                    ) },
                    { title: 'Позиция', dataIndex: 'offer_id', render: (value, row) => (
                        <div style={{ overflowWrap: 'anywhere' }}>
                            {value}{row.quantity > 1 && <strong> × {row.quantity}</strong>}
                            <div><Typography.Text type="secondary" ellipsis={{ tooltip: row.name }}
                                style={{ width: '100%' }}>{row.name}</Typography.Text></div>
                        </div>
                    ) },
                    { title: 'Получили', dataIndex: 'total', width: '24%', align: 'right',
                        sorter: (a, b) => (a.total || 0) - (b.total || 0),
                        render: (value, row) => <Space direction="vertical" size={2} align="end">
                            {row.state !== 'waiting' && <strong>{rub(value)}</strong>}
                            <Tag color={STATES[row.state].color} style={{ marginInlineEnd: 0, whiteSpace: 'normal' }}>
                                {STATES[row.state].label}</Tag>
                        </Space> },
                ]}
                expandable={{
                    expandedRowRender: (row) => <div style={{ maxWidth: 520 }}>
                        {row.state === 'waiting' && <div style={{ marginBottom: 4 }}>
                            Заказ на {rub(row.order_amount)}. Продажу Ozon начислит после доставки;
                            {row.lines.length ? ' пока списано:' : ' списаний пока нет.'}
                        </div>}
                        {row.status === 'cancelled' && <div style={{ marginBottom: 4 }}>
                            Заказ на {rub(row.order_amount)} отменён.
                        </div>}
                        {row.lines.map((line) => <Line key={line.label} label={line.label} value={line.amount} />)}
                        {row.lines.length > 0 && <Line total value={row.total}
                            label={row.state === 'waiting' ? 'Итого списано' : 'Итого получили'} />}
                    </div>,
                }} />
            <Typography.Text type="secondary">
                «Получили» — сколько Ozon записал на ваш счёт за позицию после всех удержаний; деньги приходят общими выплатами
                за период. Общие расходы без привязки к товару сюда не входят.
            </Typography.Text>
        </Space>
    );
};

export default OzonOrderMoney;
