import { useState } from 'react';
import { Alert, Button, DatePicker, Descriptions, InputNumber, Select, Space, Table, Tabs, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { getOzonRealization, getOzonTransactions, getOzonTurnover } from '../api/ozon';

const issue = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'Сервер не ответил. Повторите позже или сократите период.';
const amount = (value) => {
    if (value == null || value === '') return '—';
    const number = Number(value);
    return Number.isFinite(number)
        ? number.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : String(value);
};
const TOTALS = {
    accruals_for_sale: 'Начислено за товары',
    sale_commission: 'Комиссия',
    processing_and_delivery: 'Обработка и доставка',
    refunds_and_cancellations: 'Возвраты и отмены',
    services_amount: 'Услуги',
    compensation_amount: 'Компенсации',
    money_transfer: 'Выплачено',
    others_amount: 'Прочее',
};

function Transactions() {
    const [period, setPeriod] = useState([dayjs().subtract(6, 'day'), dayjs()]);
    const [page, setPage] = useState(1);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);

    async function load(nextPage = 1) {
        setLoading(true);
        try {
            const { data: result } = await getOzonTransactions({
                date_from: period[0].format('YYYY-MM-DD'),
                date_to: period[1].format('YYYY-MM-DD'),
                page: nextPage,
            });
            setData((current) => ({ ...result, totals: result.totals || current?.totals }));
            setPage(nextPage);
        } catch (error) {
            message.error(issue(error));
        } finally {
            setLoading(false);
        }
    }

    return <Space direction="vertical" style={{ width: '100%' }}>
        <Space wrap>
            <DatePicker.RangePicker value={period} onChange={(value) => value && setPeriod(value)}
                disabledDate={(value) => value.isAfter(dayjs(), 'day')} allowClear={false} />
            <Button type="primary" loading={loading} onClick={() => load(1)}>Показать</Button>
        </Space>
        {data?.totals && <Descriptions size="small" bordered column={4} title="Итоги за период">
            {Object.entries(TOTALS).map(([key, label]) => data.totals[key] != null
                && <Descriptions.Item key={key} label={label}>{amount(data.totals[key])}</Descriptions.Item>)}
        </Descriptions>}
        {data && <Table size="small" rowKey={(row, index) => `${row.date}-${index}`} loading={loading}
            tableLayout="fixed" className="ozon-table" dataSource={data.items}
            pagination={{ current: page, pageSize: 100, total: data.row_count, showSizeChanger: false, onChange: load }}
            columns={[
                { title: 'Дата', dataIndex: 'date', width: 150 },
                { title: 'Операция', dataIndex: 'type' },
                { title: 'Отправление', dataIndex: 'posting_number', width: 170 },
                { title: 'Сумма', dataIndex: 'amount', align: 'right', width: 110, render: amount },
                { title: 'Комиссия', dataIndex: 'commission', align: 'right', width: 110, render: amount },
                { title: 'Доставка', dataIndex: 'delivery', align: 'right', width: 110, render: amount },
            ]} />}
    </Space>;
}

function Realization() {
    const [month, setMonth] = useState(dayjs().subtract(1, 'month').month() + 1);
    const [year, setYear] = useState(dayjs().subtract(1, 'month').year());
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);

    async function load() {
        setLoading(true);
        try {
            const { data: result } = await getOzonRealization({ month, year });
            setData(result);
        } catch (error) {
            message.error(issue(error));
        } finally {
            setLoading(false);
        }
    }

    return <Space direction="vertical" style={{ width: '100%' }}>
        <Space wrap>
            <Select value={month} onChange={setMonth} style={{ width: 140 }}
                options={Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: dayjs().month(i).format('MMMM') }))} />
            <InputNumber value={year} min={2020} max={2100} onChange={setYear} />
            <Button type="primary" loading={loading} onClick={load}>Показать отчёт</Button>
        </Space>
        <Typography.Text type="secondary">Отчёт о реализации Ozon формируется после закрытия месяца.</Typography.Text>
        {data && <Table size="small" rowKey="row_number" className="ozon-table" tableLayout="fixed"
            dataSource={data.items} pagination={{ pageSize: 50, hideOnSinglePage: true }}
            columns={[
                { title: '№', dataIndex: 'row_number', width: 60 },
                { title: 'Артикул', dataIndex: 'offer_id', width: 220 },
                { title: 'Товар', dataIndex: 'name' },
                { title: 'Цена продавца', dataIndex: 'price', align: 'right', width: 130, render: amount },
            ]} />}
    </Space>;
}

function Turnover() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);

    async function load() {
        setLoading(true);
        try {
            const { data: result } = await getOzonTurnover();
            setData(result);
        } catch (error) {
            message.error(issue(error));
        } finally {
            setLoading(false);
        }
    }

    return <Space direction="vertical" style={{ width: '100%' }}>
        <Button type="primary" loading={loading} onClick={load}>Загрузить остатки и оборачиваемость</Button>
        {data && data.total_skus > 100 && <Alert showIcon type="info"
            message={`Показаны первые 100 из ${data.total_skus} товаров.`} />}
        {data && <Table size="small" rowKey={(row, index) => `${row.sku}-${row.warehouse}-${index}`}
            className="ozon-table" tableLayout="fixed" dataSource={data.items} pagination={{ pageSize: 50, hideOnSinglePage: true }}
            columns={[
                { title: 'Артикул', dataIndex: 'offer_id', width: 220 },
                { title: 'Товар', dataIndex: 'name' },
                { title: 'Склад Ozon', dataIndex: 'warehouse', width: 180 },
                { title: 'В наличии', dataIndex: 'available', align: 'right', width: 90 },
                { title: 'В пути', dataIndex: 'transit', align: 'right', width: 80 },
                { title: 'Продаж в день', dataIndex: 'ads', align: 'right', width: 110, render: amount },
                { title: 'Хватит дней', dataIndex: 'idc', align: 'right', width: 110, render: amount },
                { title: 'Оборачиваемость', dataIndex: 'turnover_grade', width: 140 },
            ]} />}
    </Space>;
}

export default function OzonReports() {
    return <Tabs items={[
        { key: 'transactions', label: 'Транзакции', children: <Transactions /> },
        { key: 'realization', label: 'Реализация', children: <Realization /> },
        { key: 'turnover', label: 'Остатки и оборачиваемость', children: <Turnover /> },
    ]} />;
}
