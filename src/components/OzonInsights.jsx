import { useState } from 'react';
import { Button, Empty, Space, Table, Tag, message } from 'antd';
import { getOzonContentRating, getOzonDeliveryMethods, getOzonSellerRating } from '../api/ozon';

const issue = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'Сервер не ответил. Повторите позже.';

function Loader({ title, request, children }) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);

    async function load() {
        setLoading(true);
        try {
            const { data: result } = await request();
            setData(result);
        } catch (error) {
            message.error(issue(error));
        } finally {
            setLoading(false);
        }
    }

    return <Space direction="vertical" style={{ width: '100%' }}>
        <Button type="primary" loading={loading} onClick={load}>{title}</Button>
        {data && children(data)}
    </Space>;
}

const ratingColor = (value) => {
    const number = Number(value);
    if (!Number.isFinite(number)) return 'default';
    if (number >= 80) return 'green';
    return number >= 50 ? 'orange' : 'red';
};

export function ContentRating() {
    return <Loader title="Загрузить рейтинг контента" request={getOzonContentRating}>
        {(data) => <Table size="small" rowKey="sku" className="ozon-table" tableLayout="fixed"
            dataSource={[...(data.items || [])].sort((a, b) => Number(a.rating) - Number(b.rating))}
            pagination={{ pageSize: 50, hideOnSinglePage: true }}
            columns={[
                { title: 'Артикул', dataIndex: 'offer_id', width: 240 },
                { title: 'SKU', dataIndex: 'sku', width: 120 },
                { title: 'Рейтинг', dataIndex: 'rating', width: 100,
                    render: (value) => <Tag color={ratingColor(value)}>{value ?? '—'}</Tag> },
                { title: 'Слабые группы',
                    render: (_, row) => (row.groups || []).filter((group) => Number(group.rating) < 80)
                        .map((group) => <Tag key={group.name}>{group.name}: {group.rating}</Tag>) },
            ]} />}
    </Loader>;
}

export function SellerRating() {
    return <Loader title="Загрузить рейтинг продавца" request={getOzonSellerRating}>
        {(data) => data.groups?.length ? data.groups.map((group) => <Table key={group.name} size="small" className="ozon-table"
            tableLayout="fixed" rowKey="name" title={() => <b>{group.name}</b>}
            dataSource={group.items} pagination={false}
            columns={[
                { title: 'Показатель', dataIndex: 'name' },
                { title: 'Значение', dataIndex: 'current_value', width: 140 },
                { title: 'Было', dataIndex: 'past_value', width: 140 },
                { title: 'Оценка', dataIndex: 'status', width: 140 },
            ]} />) : <Empty description="Ozon не вернул показатели рейтинга" />}
    </Loader>;
}

export function DeliveryMethods() {
    return <Loader title="Загрузить способы доставки" request={getOzonDeliveryMethods}>
        {(data) => <Table size="small" rowKey="id" className="ozon-table" tableLayout="fixed"
            dataSource={data.items} pagination={false}
            columns={[
                { title: 'ID', dataIndex: 'id', width: 120 },
                { title: 'Название', dataIndex: 'name' },
                { title: 'Статус', dataIndex: 'status', width: 140 },
                { title: 'Склад', dataIndex: 'warehouse_id', width: 140 },
            ]} />}
    </Loader>;
}
