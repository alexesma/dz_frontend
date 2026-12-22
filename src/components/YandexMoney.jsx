import React, { useState } from 'react';
import { Segmented, Space, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { getYandexMoney } from '../api/yandex';
import YandexPeriodLoader from './YandexPeriodLoader';

const STATES = {
    accrued: ['Получим', 'green'], waiting: ['Ждём доставки', 'gold'],
    debt: ['Мы должны', 'red'], cancelled: ['Отменён', 'default'],
};
const money = (value) => `${value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽`;

const Line = ({ name, value, strong }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', maxWidth: 440, gap: 16 }}>
        <Typography.Text strong={strong}>{name}</Typography.Text>
        <Typography.Text strong={strong}>{money(value)}</Typography.Text>
    </div>
);

const YandexMoney = () => {
    const [rows, setRows] = useState([]);
    const [state, setState] = useState('all');
    const shown = rows.filter((row) => state === 'all' || row.state === state);
    const total = shown.reduce((sum, row) => sum + row.net, 0);

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <YandexPeriodLoader request={getYandexMoney} onData={setRows} />
            <Segmented value={state} onChange={setState} options={[
                { value: 'all', label: 'Все' }, { value: 'accrued', label: 'Проданные' },
                { value: 'waiting', label: 'В пути' }, { value: 'debt', label: 'Долги' },
            ]} />
            <Typography.Text>Заказов: {shown.length}, итого: <b>{money(total)}</b></Typography.Text>
            <Table size="small" rowKey="order_id" tableLayout="fixed" dataSource={shown}
                pagination={{ pageSize: 50, hideOnSinglePage: true, showSizeChanger: false }}
                locale={{ emptyText: 'Выберите период и нажмите «Показать»' }}
                expandable={{ expandedRowRender: (row) => (
                    <div>
                        <Line name="Продали за" value={row.sale} />
                        {row.fees.map((fee) => (
                            <Line key={fee.name} name={fee.name} value={-fee.amount} />
                        ))}
                        <Line name="Итого" value={row.net} strong />
                        <Line name="Маркет уже перечислил" value={row.paid} />
                        {row.cost != null && <>
                            <Line name="Наша оптовая" value={row.cost} />
                            <Line name="Остаётся после оптовой" value={row.profit} strong />
                        </>}
                    </div>
                ) }}
                columns={[
                    { title: 'Заказ', width: '26%', render: (_, row) => (
                        <div>
                            <Typography.Text copyable>{row.order_id}</Typography.Text>
                            <div><Typography.Text type="secondary">
                                {row.date ? dayjs(row.date).format('DD.MM.YYYY') : ''}
                            </Typography.Text></div>
                        </div>
                    ) },
                    { title: 'Позиция', render: (_, row) => (
                        <div style={{ overflowWrap: 'anywhere' }}>
                            {row.items.map((item) => (
                                <div key={item.offer_id}>{item.offer_id} × {item.count}</div>
                            ))}
                        </div>
                    ) },
                    { title: 'Сумма', width: 170, render: (_, row) => (
                        <div>
                            <b>{money(row.net)}</b>
                            <div>
                                <Tag color={STATES[row.state][1]}>{STATES[row.state][0]}</Tag>
                                {row.profit < 0 && <Tag color="red">ниже оптовой</Tag>}
                            </div>
                        </div>
                    ) },
                ]} />
        </Space>
    );
};

export default YandexMoney;
