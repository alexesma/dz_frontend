import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Select, Space, Table, Tag } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { getOneCODataBalances } from '../api/oneC';
import OneCCompactText from './OneCCompactText';

const pageSize = 30;
const quantity = value => value == null ? '—' :
    Number(value).toLocaleString('ru-RU', { maximumFractionDigits: 3 });
const money = value => value == null ? '—' :
    Number(value).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function OneCODataBalances() {
    const [kind, setKind] = useState('warehouse_balance');
    const [offset, setOffset] = useState(0);
    const [refresh, setRefresh] = useState(0);
    const [state, setState] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const accounting = kind === 'accounting_balance';

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError('');
        getOneCODataBalances({ kind, offset, limit: pageSize })
            .then(({ data }) => { if (!cancelled) setState(data); })
            .catch(() => { if (!cancelled) setError('Не удалось получить остатки УНФ.'); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [kind, offset, refresh]);

    const columns = [
        { title: 'Номенклатура', width: accounting ? '25%' : '35%', render: (_, row) =>
            <OneCCompactText value={[row.article, row.name].filter(Boolean).join(' · ') || row.product} /> },
        { title: 'Склад / организация', width: accounting ? '20%' : '30%', render: (_, row) =>
            <OneCCompactText value={[row.warehouse_name || row.warehouse, row.organization_name || row.organization].join(' · ')} /> },
        { title: 'Кол-во', align: 'right', width: '10%', render: (_, row) => quantity(row.quantity) },
        ...(accounting ? [
            { title: 'Стоимость', align: 'right', width: '12%', render: (_, row) => money(row.amount) },
            { title: 'Без НДС', align: 'right', width: '10%', render: (_, row) => money(row.net_amount) },
            { title: 'За ед.', align: 'right', width: '10%', render: (_, row) => money(row.unit_cost) },
        ] : []),
        { title: 'Сопоставление', width: accounting ? '13%' : '25%', render: (_, row) =>
            row.autopart_id ? <Tag color="green">ID {row.autopart_id}</Tag> : <Tag color="gold">Ожидает</Tag> },
    ];

    return <Card size="small" title="Остатки и себестоимость УНФ" extra={
        <Button icon={<ReloadOutlined />} loading={loading} onClick={() => setRefresh(v => v + 1)}>Обновить</Button>}>
        {error && <Alert type="error" showIcon message={error} />}
        <Space wrap style={{ marginBottom: 8 }}>
            <Select value={kind} style={{ width: 235 }} onChange={value => {
                setState(null); setOffset(0); setKind(value);
            }} options={[
                { value: 'warehouse_balance', label: 'Физические остатки' },
                { value: 'accounting_balance', label: 'Учётные остатки и стоимость' },
            ]} />
            <Tag color={state?.snapshot_at ? 'green' : 'gold'}>
                {state?.snapshot_at ? `На ${dayjs(state.snapshot_at).format('DD.MM.YY HH:mm')}` : 'Ожидает полной загрузки'}
            </Tag>
            <Tag>Строк: {state?.total ?? '—'}</Tag>
            {state?.scanning && <Tag color="blue">Обновляется</Tag>}
        </Space>
        <Table size="small" tableLayout="fixed" rowKey="ref" loading={loading} columns={columns}
            dataSource={state?.items || []} pagination={false} />
        <Space style={{ marginTop: 8 }}>
            <Button disabled={!offset || loading} onClick={() => setOffset(v => Math.max(0, v - pageSize))}>Назад</Button>
            <Button disabled={loading || offset + pageSize >= (state?.total || 0)} onClick={() => setOffset(v => v + pageSize)}>Далее</Button>
        </Space>
    </Card>;
}
