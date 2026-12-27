import React from 'react';
import { Alert, Card, Space, Table, Tag, Typography } from 'antd';
import { Link } from 'react-router-dom';
import { ORDER_STATUS, useOrderWatch } from './useOrderWatch';

const { Text } = Typography;

const day = (iso) => (iso ? iso.split('-').reverse().slice(0, 2).join('.') : '—');

export const OrderWatchTable = ({ rows, loading }) => (
    <Table
        size="small"
        rowKey="customer_id"
        loading={loading}
        dataSource={rows}
        pagination={false}
        scroll={{ x: 'max-content' }}
        locale={{ emptyText: 'Сегодня заказов по расписанию не ждём' }}
        columns={[
            {
                title: 'Клиент',
                dataIndex: 'customer_name',
                render: (name, row) => <Link to={`/customers/${row.customer_id}/edit`}>{name}</Link>,
            },
            {
                title: 'Статус',
                render: (_, row) => (
                    <Space size={4}>
                        <Tag color={ORDER_STATUS[row.status]?.color}>{ORDER_STATUS[row.status]?.text}</Tag>
                        {row.status === 'silent' && <Text type="secondary">дней подряд: {row.missed_days}</Text>}
                        {row.received_at && <Text type="secondary">в {row.received_at}</Text>}
                    </Space>
                ),
            },
            { title: 'Обычно', dataIndex: 'usual_time' },
            { title: 'Ждём до', dataIndex: 'deadline' },
            { title: 'Заказов в неделю', dataIndex: 'orders_per_week', responsive: ['md'] },
            { title: 'Прошлый заказ', dataIndex: 'last_order_date', render: day },
        ]}
    />
);

// Блок на Дашборде: только те, по кому пора действовать.
export const OrderWatchAlert = () => {
    const { data, error } = useOrderWatch();
    if (error) {
        return <Alert type="warning" showIcon message="Не удалось проверить заказы оптовых клиентов" />;
    }
    const rows = (data?.customers || []).filter((row) => ['late', 'silent'].includes(row.status));
    if (!rows.length) return null;
    return (
        <Card
            size="small"
            title={`Оптовые клиенты без заказа: ${rows.length}`}
            style={{ borderColor: '#ffa39e' }}
            styles={{ header: { background: '#fff1f0' } }}
            extra={<Link to="/admin/order-windows">Все клиенты</Link>}
        >
            <OrderWatchTable rows={rows} />
        </Card>
    );
};
