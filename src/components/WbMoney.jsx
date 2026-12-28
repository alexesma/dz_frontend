import React, { useState } from 'react';
import { Alert, Button, Descriptions, Input, Space, Table, Typography } from 'antd';
import dayjs from 'dayjs';
import { getWbBalance, getWbMoney } from '../api/wb';
import { fail } from './yandexCommon';

const money = (value) => (value == null ? '—'
    : `${Number(value).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽`);
const COLUMNS = [
    ['sales', 'Продажи'], ['for_pay', 'К перечислению'], ['logistics', 'Логистика'],
    ['storage', 'Хранение'], ['acceptance', 'Приёмка'], ['penalty', 'Штрафы'],
    ['deduction', 'Удержания'], ['adjustment', 'Корректировки'],
];

const WbMoney = () => {
    const [from, setFrom] = useState(dayjs().subtract(30, 'day').format('YYYY-MM-DD'));
    const [to, setTo] = useState(dayjs().format('YYYY-MM-DD'));
    const [report, setReport] = useState(null);
    const [balance, setBalance] = useState(null);
    const [busy, setBusy] = useState('');

    const run = async (name, request, save) => {
        setBusy(name);
        try {
            save((await request()).data);
        } catch (error) {
            await fail(error);
        }
        setBusy('');
    };

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <Space wrap>
                <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
                <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
                <Button type="primary" loading={busy === 'report'} onClick={() => run('report',
                    () => getWbMoney({ date_from: from, date_to: to }), setReport)}>
                    Получить отчёт</Button>
                <Button loading={busy === 'balance'}
                    onClick={() => run('balance', getWbBalance, setBalance)}>Баланс</Button>
                <Typography.Text type="secondary">WB отдаёт отчёт не чаще раза в минуту</Typography.Text>
            </Space>
            {balance && <Alert type="info" showIcon
                message={`Баланс: ${money(balance.current)}, доступно к выводу: ${money(balance.for_withdraw)}`} />}
            {report && <>
                <Descriptions size="small" bordered column={{ xs: 1, md: 3 }} items={[
                    ...COLUMNS.map(([key, label]) => ({ key, label, children: money(report.total[key]) })),
                    { key: 'result', label: 'Расчётный итог', children: <strong>{money(report.total.result)}</strong> },
                ]} />
                <Typography.Text type="secondary">
                    Итог = к перечислению минус логистика, хранение, приёмка, штрафы и удержания
                    (без корректировок). Сверяйте с отчётом в кабинете WB.
                </Typography.Text>
                <Table size="small" rowKey="title" dataSource={report.items} pagination={false}
                    scroll={{ x: 'max-content' }} locale={{ emptyText: 'За период операций нет' }}
                    columns={[
                        { title: 'Основание', dataIndex: 'title' },
                        { title: 'Строк', dataIndex: 'count' },
                        ...COLUMNS.map(([key, label]) => ({
                            title: label, dataIndex: key, align: 'right',
                            render: (value) => (value ? money(value) : '—'),
                        })),
                    ]} />
            </>}
        </Space>
    );
};

export default WbMoney;
