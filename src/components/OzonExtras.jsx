import { useState } from 'react';
import {
    Alert, Button, DatePicker, Descriptions, Input, InputNumber, Modal, Popconfirm, Space, Table, Tabs,
    Typography, message,
} from 'antd';
import dayjs from 'dayjs';
import { decideOzon, getOzonRaw } from '../api/ozon';

import OzonRealizationFiles from './OzonRealizationFiles';

const issue = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'Сервер не ответил. Повторите позже.';

const scalar = (value) => value == null || ['string', 'number', 'boolean'].includes(typeof value);

function flatten(value, prefix = '', rows = []) {
    if (scalar(value)) {
        rows.push({ key: prefix || 'значение', value: String(value ?? '—') });
    } else if (Array.isArray(value)) {
        value.forEach((item, index) => flatten(item, `${prefix}[${index + 1}]`, rows));
    } else {
        Object.entries(value).forEach(([name, item]) => flatten(item, prefix ? `${prefix} › ${name}` : name, rows));
    }
    return rows;
}

// Схема ответов этих методов Ozon заранее не фиксируется, поэтому показываем как есть:
// списки объектов таблицей, остальное парами «поле — значение».
function ObjectTable({ rows }) {
    const keys = [...new Set(rows.flatMap((row) => Object.keys(row).filter((key) => scalar(row[key]))))];
    return <Table size="small" className="ozon-table" dataSource={rows} rowKey={(_, index) => index}
        pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: true }}
        columns={keys.map((key) => ({ title: key, dataIndex: key, ellipsis: true }))} />;
}

const isRows = (value) => Array.isArray(value) && value.length > 0
    && value.every((row) => row && typeof row === 'object' && !Array.isArray(row));

function DataView({ data }) {
    if (isRows(data)) return <ObjectTable rows={data} />;
    const lists = Object.entries(data).filter(([, value]) => isRows(value));
    const rest = Object.fromEntries(Object.entries(data).filter(([, value]) => !isRows(value)));
    return <Space direction="vertical" style={{ width: '100%' }}>
        {Object.keys(rest).length > 0 && <Descriptions size="small" bordered column={1}>
            {flatten(rest).map((row) => <Descriptions.Item key={row.key} label={row.key}>
                {/^https:\/\//.test(row.value)
                    ? <a href={row.value} target="_blank" rel="noreferrer">Скачать файл</a> : row.value}
            </Descriptions.Item>)}
        </Descriptions>}
        {lists.map(([name, rows]) => <div key={name}>
            <Typography.Text strong>{name} ({rows.length})</Typography.Text>
            <ObjectTable rows={rows} />
        </div>)}
    </Space>;
}

function Report({ section, kind, hint }) {
    const [period, setPeriod] = useState([dayjs().subtract(30, 'day'), dayjs()]);
    const [month, setMonth] = useState(dayjs().subtract(1, 'month'));
    const [data, setData] = useState(undefined);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState('');

    async function load() {
        setLoading(true);
        setData(undefined);
        const params = kind === 'search' ? { search: search.trim() } : kind === 'period'
            ? { start: period?.[0]?.format('YYYY-MM-DD'), end: period?.[1]?.format('YYYY-MM-DD') }
            : kind === 'month'
                ? { month: month?.format('YYYY-MM') }
                : kind === 'monthyear' ? { month: month?.month() + 1, year: month?.year() } : {};
        try {
            const response = await getOzonRaw(section, params);
            setData(response.data.data);
        } catch (error) {
            message.error(issue(error));
        } finally {
            setLoading(false);
        }
    }

    return <Space direction="vertical" style={{ width: '100%' }}>
        <Space wrap>
            {kind === 'period' && <DatePicker.RangePicker value={period} onChange={setPeriod}
                disabledDate={(value) => value.isAfter(dayjs(), 'day')} />}
            {kind === 'search' && <Input value={search} placeholder="Название склада" style={{ width: 240 }}
                onChange={(event) => setSearch(event.target.value)} />}
            {['month', 'monthyear'].includes(kind) && <DatePicker picker="month" value={month} onChange={setMonth} />}
            <Button type="primary" loading={loading} onClick={load} disabled={
                (kind === 'search' && search.trim().length < 4)
                || (kind === 'period' && !period)
                || (['month', 'monthyear'].includes(kind) && !month)
            }>Показать</Button>
        </Space>
        {hint && <Typography.Text type="secondary">{hint}</Typography.Text>}
        {data !== undefined && <DataView data={data} />}
    </Space>;
}

function Decisions({ section, title, idKey, approve, reject, columns, writesEnabled, priced }) {
    const [items, setItems] = useState(null);
    const [loading, setLoading] = useState(false);
    const [target, setTarget] = useState(null);
    const [comment, setComment] = useState('');
    const [price, setPrice] = useState(null);

    async function load() {
        setLoading(true);
        try {
            const { data } = await getOzonRaw(section);
            setItems(data.items);
        } catch (error) {
            message.error(issue(error));
        } finally {
            setLoading(false);
        }
    }

    async function decide(row, decision, body) {
        try {
            await decideOzon(section, row[idKey], decision, body);
            message.success('Ozon принял решение.');
            setTarget(null);
            await load();
        } catch (error) {
            message.error(issue(error));
        }
    }

    const actions = writesEnabled && {
        title: '', width: 260,
        render: (_, row) => <Space>
            <Button size="small" onClick={() => { setTarget(row); setComment(''); setPrice(row.requested_price ?? null); }}>
                {approve}</Button>
            <Popconfirm title={`${reject}?`} onConfirm={() => decide(row, priced ? 'decline' : 'reject', { comment: 'Отклонено' })}>
                <Button size="small">{reject}</Button>
            </Popconfirm>
        </Space>,
    };

    return <Space direction="vertical" style={{ width: '100%' }}>
        <Button type="primary" loading={loading} onClick={load}>{title}</Button>
        {items && items.length === 0 && <Alert showIcon type="info" message="Заявок нет." />}
        {items && items.length > 0 && <Table size="small" className="ozon-table" dataSource={items}
            rowKey={(row, index) => row[idKey] ?? index} scroll={{ x: true }}
            pagination={{ pageSize: 30, hideOnSinglePage: true }}
            columns={[...columns.map(([key, title]) => ({ title, dataIndex: key, ellipsis: true,
                render: (value) => scalar(value) ? value : JSON.stringify(value) })), ...(actions ? [actions] : [])]} />}
        {target && <Modal open title={approve} okText="Подтвердить" cancelText="Отмена"
            onCancel={() => setTarget(null)}
            onOk={() => decide(target, priced ? 'approve' : 'approve',
                priced ? { price: price == null ? null : String(price), comment } : { comment })}>
            <Space direction="vertical" style={{ width: '100%' }}>
                {priced && <InputNumber min={1} precision={2} value={price} onChange={setPrice}
                    addonAfter="₽" style={{ width: '100%' }} placeholder="Согласованная цена" />}
                <Input.TextArea rows={3} value={comment} maxLength={1000} placeholder="Комментарий"
                    onChange={(event) => setComment(event.target.value)} />
            </Space>
        </Modal>}
    </Space>;
}

export default function OzonExtras({ writesEnabled }) {
    return <Tabs size="small" items={[
        { key: 'balance', label: 'Баланс', children: <Report section="balance" kind="period"
            hint="Баланс и движение средств продавца за период (до 92 дней)." /> },
        { key: 'settlement', label: 'Взаиморасчёты', children: <Report section="settlement" kind="month"
            hint="Взаиморасчёты с Ozon за месяц." /> },
        { key: 'realization', label: 'Реализация по отправлениям', children: <OzonRealizationFiles kind="postings" /> },
        { key: 'buyout', label: 'Выкуп', children: <Report section="buyout" kind="period"
            hint="Какие товары реально выкуплены за период." /> },
        { key: 'compensation', label: 'Компенсации', children: <Report section="compensation" kind="month"
            hint="Что Ozon компенсировал продавцу за месяц (потери, повреждения). Если пришла ссылка, скачайте файл." /> },
        { key: 'decompensation', label: 'Декомпенсации', children: <Report section="decompensation" kind="month"
            hint="Что Ozon удержал с продавца обратно за месяц." /> },
        { key: 'discounts', label: 'Скидки покупателей', children: <Decisions section="discount-requests"
            title="Загрузить заявки на скидку" idKey="id" approve="Согласовать" reject="Отклонить" priced
            writesEnabled={writesEnabled}
            columns={[['offer_id', 'Артикул'], ['customer_name', 'Покупатель'], ['requested_price', 'Просит цену'],
                ['base_price', 'Базовая цена'], ['discount_percent', 'Скидка, %'], ['user_comment', 'Комментарий'],
                ['created_at', 'Создана'], ['end_at', 'Действует до']]} /> },
        { key: 'cancellations', label: 'Отмены rFBS', children: <Decisions section="cancellations"
            title="Загрузить заявки на отмену" idKey="cancellation_id" approve="Одобрить" reject="Отклонить"
            writesEnabled={writesEnabled}
            columns={[['cancellation_id', 'Заявка'], ['posting_number', 'Отправление'], ['state', 'Статус'],
                ['cancellation_initiator', 'Инициатор'], ['created_at', 'Создана']]} /> },
        { key: 'seller', label: 'Данные компании', children: <Report section="seller-info" kind="none"
            hint="Информация о продавце из Ozon: компания, ИНН, подписка." /> },
        { key: 'fbo-warehouses', label: 'Склады FBO', children: <Report section="fbo-warehouses" kind="search"
            hint="Склады Ozon для поставок. Введите не менее 4 символов названия." /> },
        { key: 'limits', label: 'Лимиты товаров', children: <Report section="product-limits" kind="none"
            hint="Сколько карточек можно создать и обновить за день." /> },
    ]} />;
}
