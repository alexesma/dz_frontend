import { useState } from 'react';
import { Alert, Button, DatePicker, Descriptions, InputNumber, Select, Space, Table, Tabs, Typography, message } from 'antd';
import dayjs from 'dayjs';
import {
    activateOzonAction, deactivateOzonAction, getOzonActionProducts, getOzonActions,
    getOzonRealization, getOzonSupplies, getOzonTransactions, getOzonTurnover,
} from '../api/ozon';
import { OzonReportFiles, RfbsReturns } from './OzonFiles';
import OzonExtras from './OzonExtras';
import OzonPremium from './OzonPremium';
import { ContentRating, DeliveryMethods, SellerRating } from './OzonInsights';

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

function Supplies() {
    const [items, setItems] = useState(null);
    const [loading, setLoading] = useState(false);
    async function load() {
        setLoading(true);
        try {
            const { data } = await getOzonSupplies();
            setItems(data.items);
        } catch (error) {
            message.error(issue(error));
        } finally {
            setLoading(false);
        }
    }
    return <Space direction="vertical" style={{ width: '100%' }}>
        <Button type="primary" loading={loading} onClick={load}>Загрузить заявки на поставку FBO</Button>
        {items && <Table size="small" rowKey="id" className="ozon-table" tableLayout="fixed" dataSource={items}
            pagination={{ pageSize: 25, hideOnSinglePage: true }}
            columns={[
                { title: 'Заявка', dataIndex: 'number', width: 160 },
                { title: 'Статус', dataIndex: 'state', width: 260 },
                { title: 'Создана', dataIndex: 'created', width: 160 },
                { title: 'Поставок', dataIndex: 'supplies', width: 90, align: 'right' },
                { title: 'Склад отгрузки', dataIndex: 'warehouse' },
            ]} />}
    </Space>;
}

function ActionProducts({ action, candidates, writesEnabled }) {
    const [items, setItems] = useState(null);
    const [loading, setLoading] = useState(false);
    const [prices, setPrices] = useState({});
    async function load() {
        setLoading(true);
        try {
            const { data } = await getOzonActionProducts(action.id, candidates);
            setItems(data.items);
        } catch (error) {
            message.error(issue(error));
        } finally {
            setLoading(false);
        }
    }
    async function change(row) {
        try {
            const body = { offer_id: row.offer_id, price: String(prices[row.id] ?? row.max_action_price ?? ''), stock: row.stock || 0 };
            if (candidates) await activateOzonAction(action.id, body);
            else await deactivateOzonAction(action.id, body);
            message.success(candidates ? 'Товар добавлен в акцию.' : 'Товар убран из акции.');
            load();
        } catch (error) {
            message.error(issue(error));
        }
    }
    return <Space direction="vertical" style={{ width: '100%' }}>
        <Button loading={loading} onClick={load}>{candidates ? 'Показать кандидатов' : 'Показать участников'}</Button>
        {items && <Table size="small" rowKey="id" className="ozon-table" tableLayout="fixed" dataSource={items}
            pagination={{ pageSize: 25, hideOnSinglePage: true }}
            columns={[
                { title: 'Артикул', dataIndex: 'offer_id', width: 220, render: (value) => value || '—' },
                { title: 'Цена', dataIndex: 'price', align: 'right', width: 100, render: amount },
                { title: 'Цена по акции', dataIndex: 'action_price', align: 'right', width: 120, render: amount },
                { title: 'Макс. цена по акции', dataIndex: 'max_action_price', align: 'right', width: 150, render: amount },
                ...(writesEnabled ? [{ title: '', render: (_, row) => row.offer_id && <Space>
                    {candidates && <InputNumber size="small" min={1} precision={2} placeholder="Цена"
                        value={prices[row.id] ?? (Number(row.max_action_price) || undefined)}
                        onChange={(value) => setPrices((current) => ({ ...current, [row.id]: value }))} />}
                    <Button size="small" danger={!candidates} onClick={() => change(row)}>
                        {candidates ? 'Добавить' : 'Убрать'}</Button>
                </Space> }] : []),
            ]} />}
    </Space>;
}

function Actions({ writesEnabled }) {
    const [items, setItems] = useState(null);
    const [selected, setSelected] = useState(null);
    const [loading, setLoading] = useState(false);
    async function load() {
        setLoading(true);
        try {
            const { data } = await getOzonActions();
            setItems(data.items);
        } catch (error) {
            message.error(issue(error));
        } finally {
            setLoading(false);
        }
    }
    return <Space direction="vertical" style={{ width: '100%' }}>
        <Button type="primary" loading={loading} onClick={load}>Загрузить акции Ozon</Button>
        {items && <Table size="small" rowKey="id" className="ozon-table" tableLayout="fixed" dataSource={items}
            pagination={false}
            onRow={(row) => ({ onClick: () => setSelected(row), style: { cursor: 'pointer' } })}
            columns={[
                { title: 'Акция', dataIndex: 'title' },
                { title: 'Тип', dataIndex: 'action_type', width: 160 },
                { title: 'С', dataIndex: 'date_start', width: 160 },
                { title: 'По', dataIndex: 'date_end', width: 160 },
                { title: 'Участвуют', dataIndex: 'participating_products_count', align: 'right', width: 100 },
                { title: 'Кандидатов', dataIndex: 'potential_products_count', align: 'right', width: 100 },
            ]} />}
        {selected && <>
            <Typography.Title level={5}>{selected.title}</Typography.Title>
            <Tabs key={selected.id} items={[
                { key: 'in', label: 'Участвуют', children: <ActionProducts action={selected} candidates={false} writesEnabled={writesEnabled} /> },
                { key: 'out', label: 'Кандидаты', children: <ActionProducts action={selected} candidates writesEnabled={writesEnabled} /> },
            ]} />
        </>}
    </Space>;
}

export default function OzonReports({ writesEnabled }) {
    return <Tabs items={[
        { key: 'transactions', label: 'Транзакции', children: <Transactions /> },
        { key: 'realization', label: 'Реализация', children: <Realization /> },
        { key: 'turnover', label: 'Остатки и оборачиваемость', children: <Turnover /> },
        { key: 'supplies', label: 'Поставки FBO', children: <Supplies /> },
        { key: 'actions', label: 'Акции', children: <Actions writesEnabled={writesEnabled} /> },
        { key: 'files', label: 'Файлы отчётов', children: <OzonReportFiles /> },
        { key: 'rfbs', label: 'Возвраты rFBS', children: <RfbsReturns writesEnabled={writesEnabled} /> },
        { key: 'extras', label: 'Финансы, скидки, отмены', children: <OzonExtras writesEnabled={writesEnabled} /> },
        { key: 'premium', label: 'Чаты, отзывы, арбитраж', children: <OzonPremium writesEnabled={writesEnabled} /> },
        { key: 'content', label: 'Рейтинг контента', children: <ContentRating /> },
        { key: 'seller', label: 'Рейтинг продавца', children: <SellerRating /> },
        { key: 'delivery', label: 'Способы доставки', children: <DeliveryMethods /> },
    ]} />;
}
