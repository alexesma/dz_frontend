import React from 'react';
import { Alert, Badge, Button, Card, Space, Typography } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { OrderWatchTable } from './OrderWatch';
import { ORDER_STATUS, useOrderWatch } from './useOrderWatch';

const { Title, Text } = Typography;

const BADGES = { silent: 'volcano', late: 'red', waiting: 'gray', received: 'green' };

const OrderWindowsPage = () => {
    const { data, error, loading, reload } = useOrderWatch();
    const rows = data?.customers || [];

    return (
        <div style={{ padding: 24 }}>
            <Space style={{ width: '100%', justifyContent: 'space-between' }} wrap>
                <Title level={4} style={{ margin: 0 }}>Заказы оптовых клиентов сегодня</Title>
                <Button icon={<ReloadOutlined />} onClick={reload} loading={loading}>Обновить</Button>
            </Space>
            <Text type="secondary" style={{ display: 'block', margin: '8px 0 16px' }}>
                Ждём тех, кто обычно заказывает в этот день недели. Маркетплейсы, розница и бартер
                не учитываются, праздники пропускаются. Время московское.
            </Text>
            {error && <Alert type="error" showIcon message="Не удалось загрузить данные" style={{ marginBottom: 12 }} />}
            {data?.non_working_day && (
                <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 12 }}
                    message={data.holiday ? 'Сегодня праздник: заказы не ждём' : 'Сегодня выходной: ждём только тех, кто заказывает по выходным'}
                />
            )}
            <Space size="middle" style={{ marginBottom: 12 }} wrap>
                {Object.entries(ORDER_STATUS).map(([status, config]) => (
                    <Badge
                        key={status}
                        color={BADGES[status]}
                        text={`${config.text}: ${rows.filter((row) => row.status === status).length}`}
                    />
                ))}
            </Space>
            <Card size="small">
                <OrderWatchTable rows={rows} loading={loading && !data} />
            </Card>
        </div>
    );
};

export default OrderWindowsPage;
