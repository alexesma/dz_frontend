import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Select, Space, Table, Tag, Typography } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { getOneCODataReconciliation } from '../api/oneC';
import OneCCompactText from './OneCCompactText';

const labels = {
    matched: ['Совпадает', 'green'], different: ['Расхождения', 'red'],
    incomplete: ['Неполная проверка', 'gold'], missing: ['Не найден в УНФ', 'orange'],
    ambiguous: ['Неоднозначный GUID', 'red'],
};
const catalogLabels = { organization: 'Организации', counterparty: 'Контрагенты', contract: 'Договоры', product: 'Номенклатура', warehouse: 'Склады' };
const documentLabels = {
    shipment: 'Реализация', supplier_receipt: 'Поступление', customer_order: 'Заказ клиента',
    supplier_order: 'Заказ поставщику', customer_return: 'Возврат клиента',
    supplier_return: 'Возврат поставщику', stock_document: 'Складской документ',
};
const fieldLabels = {
    number: 'Номер', date: 'Дата', posted: 'Проведение', deleted: 'Удаление',
    party_ref: 'Контрагент', contract_ref: 'Договор', organization_ref: 'Организация', total: 'Итого', lines: 'Номенклатура / цена',
    document: 'Документ', basis_ref: 'Документ-основание',
};

export default function OneCODataReconciliation() {
    const [filter, setFilter] = useState('different');
    const [cursors, setCursors] = useState([0]);
    const [refresh, setRefresh] = useState(0);
    const [state, setState] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const cursor = cursors[cursors.length - 1];
    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError('');
        getOneCODataReconciliation({ after_id: cursor, limit: 30, status: filter || undefined })
            .then(({ data }) => { if (!cancelled) setState(data); })
            .catch(() => { if (!cancelled) setError('Не удалось получить результаты сверки OData.'); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [cursor, filter, refresh]);
    const columns = [
        { title: 'Документ', width: '29%', render: (_, row) => <OneCCompactText
            value={`${documentLabels[row.entity_type] || row.entity_type} · ${row.number || `ID ${row.entity_id}`}`} /> },
        { title: 'Результат', width: '25%', render: (_, row) => {
            const [label, color] = labels[row.audit?.status] || ['Ожидает', 'default'];
            return <Tag color={color}>{label}</Tag>;
        } },
        { title: 'Расхождения', width: '26%', render: (_, row) => <OneCCompactText value={
            [...new Set((row.audit?.issues || []).map(issue => fieldLabels[issue.field] || issue.field))].join(', ') ||
            (row.audit?.incomplete_fields || []).map(field => fieldLabels[field] || field).join(', ') || '—'} /> },
        { title: 'Проверен', width: '20%', render: (_, row) => row.checked_at ? dayjs(row.checked_at).format('DD.MM.YY HH:mm') : '—' },
    ];
    return <Card title="Сверка с 1С через OData" size="small" extra={<Button icon={<ReloadOutlined />}
        onClick={() => setRefresh(value => value + 1)} loading={loading}>Обновить</Button>}>
        {error && <Alert type="error" showIcon message={error} />}
        <Space wrap size={4} style={{ marginBottom: 8 }}>
            {(state?.catalogs || []).map(catalog => <Tag key={catalog.kind}
                color={catalog.completed_at ? 'green' : 'gold'}
                title={catalog.completed_at ? `Последний полный каталог: ${dayjs(catalog.completed_at).format('DD.MM.YY HH:mm')}` : 'Ожидает полной загрузки'}>
                {catalogLabels[catalog.kind]}: {catalog.completed_at ? catalog.count : 'ожидает'}{catalog.scanning ? ' · обновляется' : ''}
            </Tag>)}
        </Space>
        <Space wrap size={4} style={{ marginBottom: 8 }}>
            <Tag color="default">Ожидают сверки: {state?.unchecked ?? "—"}</Tag>
            {Object.entries(labels).map(([key, [label, color]]) => <Tag key={key} color={color}>
                {label}: {state?.counts?.[key] ?? 0}
            </Tag>)}
        </Space>
        <Space style={{ marginBottom: 8 }}>
            <Select value={filter} onChange={value => { setCursors([0]); setFilter(value); }}
                options={[{ value: '', label: 'Все результаты' }, ...Object.entries(labels).map(([value, [label]]) => ({ value, label }))]}
                style={{ minWidth: 200 }} />
        </Space>
        <Table size="small" rowKey="event_id" tableLayout="fixed" loading={loading} columns={columns}
            dataSource={state?.items || []} pagination={false}
            expandable={{ rowExpandable: row => !!(row.audit?.issues?.length || row.audit?.incomplete_fields?.length),
                expandedRowRender: row => <Space direction="vertical" size={4} style={{ width: '100%' }}>
                    {(row.audit.issues || []).map((issue, index) => <Typography.Text key={index}>
                        {fieldLabels[issue.field] || issue.field}: {issue.message || (issue.field === 'lines'
                            ? `${issue.ref} · цена ${issue.price} · количество ${issue.expected_qty} → ${issue.actual_qty} · сумма ${issue.expected_amount} → ${issue.actual_amount}`
                            : `${issue.expected} → ${issue.actual}`)}
                    </Typography.Text>)}
                    {!!row.audit.incomplete_fields?.length && <Typography.Text type="secondary">
                        Не удалось сверить: {row.audit.incomplete_fields.map(field => fieldLabels[field] || field).join(', ')}
                    </Typography.Text>}
                    {row.audit.source === 'historical_snapshot' && <Typography.Text type="secondary">Сравнение с историческим снимком DragonZap.</Typography.Text>}
                </Space> }} />
        <Space style={{ marginTop: 8 }}>
            <Button disabled={cursors.length === 1 || loading} onClick={() => setCursors(value => value.slice(0, -1))}>Назад</Button>
            <Button disabled={!state?.next_after_id || loading} onClick={() => setCursors(value => [...value, state.next_after_id])}>Далее</Button>
        </Space>
    </Card>;
}
