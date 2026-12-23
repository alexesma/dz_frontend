import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Checkbox, DatePicker, Input, InputNumber, Select, Space, Table, Tag, Typography, message } from 'antd';
import { ArrowLeftOutlined, DownloadOutlined, SaveOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api';
import { describeApiError } from '../utils/apiError';

const currency = (value) => value == null ? '—' : Number(value).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateText = (value) => value ? dayjs(value).format('DD.MM.YYYY') : '—';
const empty = { sales: [], candidates: {}, stale_reviews: 0 };
const sameIds = (first, second) => first.length === second.length && first.every((id) => second.includes(id));

export default function BarterItemReviewPage() {
    const [params] = useSearchParams();
    const [accounts, setAccounts] = useState([]);
    const [accountId, setAccountId] = useState(Number(params.get('account')) || null);
    const [month, setMonth] = useState(dayjs(params.get('month') || undefined).startOf('month'));
    const [data, setData] = useState(empty);
    const [lineId, setLineId] = useState(null);
    const [selected, setSelected] = useState([]);
    const [note, setNote] = useState('');
    const [paperConfirmed, setPaperConfirmed] = useState(false);
    const [discount, setDiscount] = useState(5);
    const [scope, setScope] = useState('all');
    const [query, setQuery] = useState('');
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const [error, setError] = useState('');
    const sequence = useRef(0);
    const account = accounts.find((row) => row.id === accountId);
    const line = data.sales.find((row) => row.id === lineId);
    const candidates = data.candidates[lineId] || [];
    const dirty = line && (!sameIds(selected, line.selected_ids) || note !== (line.review_note || ''));
    const selectedRows = candidates.filter((row) => selected.includes(row.id));
    const quantity = selectedRows.reduce((total, row) => total + row.quantity, 0);
    const hasPaper = selectedRows.some((row) => row.requires_paper_review);
    const purchaseTotal = selectedRows.reduce((total, row) => total + Number(row.purchase_price || 0) * row.quantity, 0);
    const salesTotal = Number(line?.price || 0) * quantity;
    const beforeStart = account && month.isBefore(dayjs(account.start_date), 'month');
    const monthKey = month.format('YYYY-MM-01');
    const future = month.isAfter(dayjs(), 'month');
    useEffect(() => {
        api.get('/barter/accounts').then(({ data: result }) => {
            setAccounts(result.accounts);
            setAccountId((id) => result.accounts.some((row) => row.id === id) ? id : result.accounts[0]?.id || null);
        }).catch((err) => setError(describeApiError(err, 'Не удалось получить счета Автек')));
    }, []);
    const chooseLine = useCallback((row) => {
        setLineId(row?.id || null);
        setSelected(row?.selected_ids || []);
        setNote(row?.review_note || '');
        setPaperConfirmed(false);
    }, []);
    const load = useCallback(async (preferredId = null) => {
        const request = ++sequence.current;
        if (!accountId || !account || beforeStart || future) {
            setData(empty);
            chooseLine(null);
            setLoading(false);
            return;
        }
        setLoading(true);
        setError('');
        try {
            const { data: result } = await api.get(`/barter/accounts/${accountId}/item-review`, { params: { month: monthKey } });
            if (request !== sequence.current) return;
            setData(result);
            chooseLine(result.sales.find((row) => row.id === preferredId) || result.sales[0]);
        } catch (err) {
            if (request === sequence.current) setError(describeApiError(err, 'Не удалось получить позиции сверки'));
        } finally { if (request === sequence.current) setLoading(false); }
    }, [accountId, account, beforeStart, future, monthKey, chooseLine]);
    useEffect(() => { void load(); return () => { sequence.current += 1; }; }, [load]);
    const guard = (action) => {
        if (saving || loading) return;
        if (dirty) { message.warning('Сохраните текущий выбор или отмените изменения.'); return; }
        action();
    };
    const save = async () => {
        if (!line || saving || quantity > line.review_quantity) return;
        if (hasPaper && (!paperConfirmed || !note.trim())) {
            message.warning('Подтвердите проверку бумажных документов и укажите основание.');
            return;
        }
        setSaving(true);
        try {
            const { data: saved } = await api.put(`/barter/accounts/${accountId}/item-review/${line.id}`, {
                month: monthKey, selections: selectedRows.map((row) => ({ id: row.id, fingerprint: row.fingerprint })),
                review_note: note, paper_confirmed: paperConfirmed,
            });
            message.success('Сопоставление сохранено');
            setData((previous) => ({ ...previous,
                sales: previous.sales.map((row) => row.id === line.id ? saved.sale : row),
                candidates: { ...previous.candidates, [line.id]: saved.candidates },
                stale_reviews: Math.max(0, previous.stale_reviews - (line.stale ? 1 : 0)),
            }));
            chooseLine(saved.sale);
        } catch (err) { message.error(describeApiError(err, 'Не удалось сохранить сверку')); }
        finally { setSaving(false); }
    };
    const download = async () => {
        if (dirty || downloading) return;
        setDownloading(true);
        try {
            const { data: file } = await api.get(`/barter/accounts/${accountId}/item-review/export`, { params: { month: monthKey }, responseType: 'blob' });
            const url = URL.createObjectURL(file);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = `barter_review_${accountId}_${month.format('YYYY-MM')}.xlsx`;
            anchor.click();
            URL.revokeObjectURL(url);
        } catch (err) { message.error(describeApiError(err, 'Не удалось выгрузить файл')); }
        finally { setDownloading(false); }
    };
    const filteredSales = data.sales.filter((row) => (scope === 'all' || (scope === 'from' ? row.from_avtek : row.to_avtek))
        && `${row.article} ${row.brand} ${row.name} ${row.document_number || ''}`.toLowerCase().includes(query.trim().toLowerCase()));
    const filteredCandidates = candidates.filter((row) => selected.includes(row.id) || discount == null || !row.eligible || (
        row.discount_percent != null && Math.round(Number(row.purchase_price) * 100) * 10000 <= Math.round(Number(row.sale_price) * 100) * (10000 - Math.round(Number(discount) * 100))));
    const finished = data.sales.filter((row) => !row.stale && row.checked_quantity === row.review_quantity).length;
    const leftColumns = [
        { title: 'Товар / реализация', key: 'item', width: '47%', render: (_, row) => <div style={{ minWidth: 0 }}><Typography.Text strong ellipsis={{ tooltip: `${row.brand} ${row.article} ${row.name}` }} style={{ display: 'block' }}>{row.brand} {row.article}</Typography.Text><Typography.Text ellipsis={{ tooltip: row.name }} style={{ display: 'block' }}>{row.name}</Typography.Text><Typography.Text type="secondary" style={{ fontSize: 11 }}>{row.document_number || row.shipment_id} · {dateText(row.date)}</Typography.Text></div> },
        { title: 'Кол-во', dataIndex: 'review_quantity', width: 65, align: 'right', render: (value, row) => <Typography.Text title={`Всего в реализации: ${row.quantity}`}>{value}</Typography.Text> },
        { title: 'Продажа, ₽', dataIndex: 'price', width: 100, align: 'right', render: currency },
        { title: 'Сверка', width: 91, align: 'center', render: (_, row) => <Tag color={row.stale ? 'orange' : row.checked_quantity === row.review_quantity ? 'green' : row.checked_quantity ? 'blue' : 'default'} style={{ marginInlineEnd: 0 }}>{row.stale ? 'Проверить' : `${row.checked_quantity}/${row.review_quantity}`}</Tag> },
    ];
    const rightColumns = [
        { title: 'Приход / поставщик', key: 'receipt', width: '35%', render: (_, row) => <div style={{ minWidth: 0 }}><Typography.Text strong ellipsis={{ tooltip: row.receipt_number || 'Не найден приход' }} style={{ display: 'block' }}>{row.receipt_number || 'Нет прихода'}</Typography.Text><Typography.Text ellipsis={{ tooltip: row.provider_name }} style={{ display: 'block' }}>{row.provider_name || '—'}</Typography.Text><Typography.Text type="secondary" style={{ fontSize: 11 }}>{dateText(row.receipt_date)} · партия {row.lot_id || '—'}</Typography.Text></div> },
        { title: 'Кол-во', dataIndex: 'quantity', width: 64, align: 'right' },
        { title: 'Закупка, ₽', dataIndex: 'purchase_price', width: 94, align: 'right', render: currency },
        { title: 'Снижение', dataIndex: 'discount_percent', width: 83, align: 'right', render: (value) => value == null ? '—' : `${Number(value).toLocaleString('ru-RU')}%` },
        { title: 'Документ', key: 'evidence', width: 100, render: (_, row) => !row.eligible ? <Tag color="orange">Нет связи</Tag> : row.requires_paper_review ? <Tag color="gold">Бумага</Tag> : <Tag color="green">ЭДО</Tag> },
    ];
    return <Space direction="vertical" size={12} style={{ width: '100%', padding: 16 }}>
        <Space wrap style={{ justifyContent: 'space-between', width: '100%' }}>
            <Space><Link to="/finance/barter"><Button icon={<ArrowLeftOutlined />} /></Link><Typography.Title level={3} style={{ margin: 0 }}>Сверка товарных партий Автек</Typography.Title></Space>
            <Button icon={<DownloadOutlined />} type="primary" disabled={!!dirty || loading || saving || !data.sales.some((row) => row.checked_quantity > 0)} loading={downloading} onClick={download}>Выгрузить для бухгалтерии</Button>
        </Space>
        <Space wrap>
            <Select style={{ minWidth: 220 }} value={accountId} placeholder="Фирма" onChange={(value) => guard(() => setAccountId(value))} options={accounts.map((row) => ({ label: row.name, value: row.id }))} />
            <DatePicker picker="month" value={month} allowClear={false} onChange={(value) => guard(() => setMonth(value))} disabledDate={(value) => value.isAfter(dayjs(), 'month') || (account && value.isBefore(dayjs(account.start_date), 'month'))} />
            <Button loading={loading} onClick={() => guard(() => load(lineId))}>Обновить</Button>
            <Tag color="blue">Проверено строк: {finished} из {data.sales.length}</Tag>
        </Space>
        {error && <Alert type="error" showIcon message={error} />}
        {(beforeStart || future) && <Alert type="info" showIcon message={`Сверка доступна с ${dateText(account?.start_date)}`} />}
        {data.stale_reviews > 0 && <Alert type="warning" showIcon message={`Изменившихся сопоставлений: ${data.stale_reviews}. Проверьте их повторно.`} />}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 470px), 1fr))', gap: 12, width: '100%' }}>
            <Card size="small" title="Фактические реализации" styles={{ body: { padding: 8 } }} style={{ minWidth: 0 }}>
                <Space wrap style={{ marginBottom: 8 }}><Select value={scope} onChange={setScope} style={{ width: 210 }} options={[{ value: 'all', label: 'Все по фирме' }, { value: 'from', label: 'Товары от Автек' }, { value: 'to', label: 'Отгружено Автек' }]} /><Input.Search allowClear placeholder="Артикул, название, номер" value={query} onChange={(event) => setQuery(event.target.value)} style={{ width: 210 }} /></Space>
                <Table size="small" rowKey="id" dataSource={filteredSales} columns={leftColumns} loading={loading} tableLayout="fixed" pagination={{ pageSize: 20, hideOnSinglePage: true, showSizeChanger: false }} onRow={(row) => ({ onClick: () => guard(() => chooseLine(row)), style: { cursor: 'pointer' } })} rowSelection={{ type: 'radio', selectedRowKeys: lineId ? [lineId] : [], onChange: (_, rows) => guard(() => chooseLine(rows[0])) }} />
            </Card>
            <Card size="small" title="Партии фактического списания" styles={{ body: { padding: 8 } }} style={{ minWidth: 0 }}>
                {line ? <>
                    <Space direction="vertical" size={6} style={{ width: '100%' }}>
                        <Typography.Text strong>{line.brand} {line.article} · {line.review_quantity} шт.</Typography.Text>
                        <Typography.Text type="secondary">Покупатель: {line.customer_name || '—'} · цена продажи {currency(line.price)} ₽</Typography.Text>
                        <Space wrap><Typography.Text>Минимальное снижение закупочной цены</Typography.Text><InputNumber min={0} max={100} precision={2} value={discount} onChange={setDiscount} addonAfter="%" style={{ width: 105 }} /><Button size="small" onClick={() => setDiscount(null)}>Без фильтра</Button></Space>
                    </Space>
                    <Table size="small" rowKey="id" dataSource={filteredCandidates} columns={rightColumns} tableLayout="fixed" pagination={false} style={{ marginTop: 10 }} rowSelection={{ selectedRowKeys: selected, preserveSelectedRowKeys: true, onChange: setSelected, getCheckboxProps: (row) => ({ disabled: !row.eligible || saving }) }} />
                    <Space direction="vertical" style={{ width: '100%', marginTop: 12 }}>
                        <Typography.Text>Выбрано {quantity} из {line.review_quantity} шт. · закупка {currency(purchaseTotal)} ₽ · продажа {currency(salesTotal)} ₽ · разница {currency(salesTotal - purchaseTotal)} ₽</Typography.Text>
                        {hasPaper && <Checkbox checked={paperConfirmed} onChange={(event) => setPaperConfirmed(event.target.checked)}>Проверены бумажные первичные документы выбранных партий</Checkbox>}
                        <Input.TextArea value={note} onChange={(event) => setNote(event.target.value)} rows={2} maxLength={2000} placeholder={hasPaper ? 'Номера или основание проверки бумажных документов' : 'Комментарий к сверке'} />
                        <Space wrap><Button type="primary" icon={<SaveOutlined />} loading={saving} disabled={!dirty || quantity > line.review_quantity || (hasPaper && (!paperConfirmed || !note.trim()))} onClick={save}>Сохранить сопоставление</Button><Button disabled={!dirty || saving} onClick={() => chooseLine(line)}>Отменить изменения</Button></Space>
                    </Space>
                </> : <Typography.Text type="secondary">Выберите строку реализации слева.</Typography.Text>}
            </Card>
        </div>
        <Typography.Text type="secondary">Выгрузка XLSX содержит проверенные фактические партии, ссылки на приходные документы и непроверенные количества для бухгалтера.</Typography.Text>
    </Space>;
}
