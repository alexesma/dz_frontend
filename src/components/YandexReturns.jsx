import React, { useState } from 'react';
import { Space, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { getYandexReturns } from '../api/yandex';
import YandexPeriodLoader from './YandexPeriodLoader';

const STATUSES = {
    CREATED: 'Оформлен', RECEIVED: 'Принят у покупателя', IN_TRANSIT: 'В пути',
    READY_FOR_PICKUP: 'Можно забирать', PICKED: 'Забран', LOST: 'Потерян',
    EXPIRED: 'Срок вышел', CANCELLED: 'Отменён', FULFILMENT_RECEIVED: 'Принят на склад Маркета',
    PREPARED_FOR_UTILIZATION: 'Готовится к утилизации', UTILIZED: 'Утилизирован',
    NOT_IN_DEMAND: 'Не востребован',
};
const day = (value) => (value ? dayjs(value).format('DD.MM.YYYY') : '—');

const YandexReturns = () => {
    const [rows, setRows] = useState([]);
    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <YandexPeriodLoader request={getYandexReturns} onData={setRows} />
            <Table size="small" rowKey="id" tableLayout="fixed" dataSource={rows}
                pagination={{ pageSize: 50, hideOnSinglePage: true, showSizeChanger: false }}
                locale={{ emptyText: 'Выберите период и нажмите «Показать»' }}
                columns={[
                    { title: 'Заказ', width: '22%', render: (_, row) => (
                        <div>
                            <Typography.Text copyable>{row.order_id}</Typography.Text>
                            <div><Typography.Text type="secondary">{day(row.created_at)}</Typography.Text></div>
                            <Tag>{row.type === 'UNREDEEMED' ? 'Невыкуп' : 'Возврат'}</Tag>
                        </div>
                    ) },
                    { title: 'Товары', render: (_, row) => row.items.map((item) => (
                        <div key={item.offer_id} style={{ overflowWrap: 'anywhere' }}>
                            {item.offer_id} × {item.count}
                        </div>
                    )) },
                    { title: 'Где забрать', width: '32%', render: (_, row) => (
                        <div>
                            {row.point || '—'}
                            {row.pickup_till && <div><Typography.Text type="warning">
                                до {day(row.pickup_till)}</Typography.Text></div>}
                        </div>
                    ) },
                    { title: 'Статус', width: 160, render: (_, row) => STATUSES[row.status] || row.status },
                ]} />
        </Space>
    );
};

export default YandexReturns;
