import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, InputNumber, Modal, Select, Space, Table, Tag, Typography, message } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { getOneCODataInbound, getOneCODataInboundDocument, importOneCODataReturn, importOneCODataDocument } from '../api/oneC';
import OneCCompactText from './OneCCompactText';

const kinds = [
    { value: 'inbound_sales', label: 'Расходные накладные' },
    { value: 'inbound_receipts', label: 'Приходные накладные' },
    { value: 'inbound_customer_order', label: 'Заказы покупателей' },
    { value: 'inbound_supplier_order', label: 'Заказы поставщикам' },
    { value: 'inbound_stock_receipt', label: 'Оприходования запасов' },
    { value: 'inbound_stock_writeoff', label: 'Списания запасов' },
];
const returnOperations = new Set(['ВозвратОтПокупателя', 'ВозвратОтКлиента', 'ВозвратПоставщику']);
const operations = {
    ВозвратОтПокупателя: 'Возврат от покупателя',
    ВозвратОтКлиента: 'Возврат от покупателя',
    ВозвратПоставщику: 'Возврат поставщику',
    РеализацияКлиенту: 'Реализация',
    ПродажаПокупателю: 'Реализация',
    ПокупкаУПоставщика: 'Поступление',
    ПоступлениеОтПоставщика: 'Поступление',
    ЗаказНаПродажу: 'Заказ покупателя',
    ЗаказНаЗакупку: 'Заказ поставщику',
};
const pageSize = 30;

export default function OneCODataInbound() {
    const [kind, setKind] = useState(kinds[0].value);
    const [offset, setOffset] = useState(0);
    const [refresh, setRefresh] = useState(0);
    const [state, setState] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [selected, setSelected] = useState(null);
    const [detail, setDetail] = useState(null);
    const [basisId, setBasisId] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError('');
        getOneCODataInbound({ kind, offset, limit: pageSize })
            .then(({ data }) => { if (!cancelled) setState(data); })
            .catch(() => { if (!cancelled) setError('Не удалось получить документы УНФ.'); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [kind, offset, refresh]);

    const open = async row => {
        setSelected(row);
        setDetail(null);
        setBasisId(null);
        try {
            const { data } = await getOneCODataInboundDocument(kind, row.ref);
            setDetail(data);
        } catch { message.error('Не удалось получить документ.'); }
    };
    const importDocument = async () => {
        setSaving(true);
        try {
            const { data } = basisId && returnOperations.has(detail.operation)
                ? await importOneCODataReturn(kind, selected.ref, { basis_id: basisId })
                : await importOneCODataDocument(kind, selected.ref);
            if (data.error) message.warning(data.error);
            else message.success(data.created ? `Создан документ DragonZap ID ${data.id}` : `Документ уже существует: ID ${data.id}`);
            setSelected(null);
            setRefresh(value => value + 1);
        } catch (e) { message.error(e.response?.data?.detail || 'Не удалось создать документ.'); }
        finally { setSaving(false); }
    };

    const columns = [
        { title: 'Документ', width: '25%', render: (_, row) => <Button type="link" style={{ padding: 0 }}
            onClick={() => open(row)}>{row.number || 'Без номера'}</Button> },
        { title: 'Дата', width: '18%', render: (_, row) => dayjs(row.date).format('DD.MM.YY HH:mm') },
        { title: 'Операция', width: '27%', render: (_, row) =>
            <OneCCompactText value={operations[row.operation] || row.operation || '—'} /> },
        { title: 'Статус', width: '15%', render: (_, row) => <Tag color={row.deleted ? 'red' : row.posted ? 'green' : 'gold'}>
            {row.deleted ? 'Удалён' : row.posted ? 'Проведён' : 'Черновик'}</Tag> },
        { title: 'DragonZap', width: '15%', render: (_, row) => row.import_error
            ? <Tag color="red" title={row.import_error}>Требует внимания</Tag>
            : row.linked ? <Tag color="green">ID {row.linked.entity_id}</Tag> : <Tag color="gold">Ожидает</Tag> },
    ];
    const raw = detail?.data || {};
    const directory = detail?.directory || {};
    const productLabel = row => {
        const ref = row.Номенклатура_Key || row.Номенклатура;
        const product = directory[ref] || {};
        return [product.article, product.name].filter(Boolean).join(' · ') || ref || '—';
    };
    const rows = Array.isArray(raw.Запасы) ? raw.Запасы : Array.isArray(raw.Товары) ? raw.Товары : [];
    const canImport = detail && selected && !selected.linked && detail.posted && !detail.deleted;
    return <Card size="small" title="Документы, полученные из УНФ" extra={<Button
        icon={<ReloadOutlined />} loading={loading} onClick={() => setRefresh(v => v + 1)}>Обновить</Button>}>
        {error && <Alert type="error" showIcon message={error} />}
        <Space wrap style={{ marginBottom: 8 }}>
            <Select value={kind} style={{ width: 225 }} options={kinds} onChange={value => {
                setState(null); setOffset(0); setKind(value);
            }} />
            <Tag color={state?.completed_at ? 'green' : 'gold'}>{state?.completed_at
                ? dayjs(state.completed_at).format('DD.MM.YY HH:mm') : 'Ожидает загрузки'}</Tag>
            <Tag>Документов: {state?.total ?? '—'}</Tag>
            {state?.scanning && <Tag color="blue">Обновляется</Tag>}
            {state?.auto_import_enabled !== undefined && <Tag color={state.auto_import_enabled ? "green" : "gold"}>
                Автоимпорт {state.auto_import_enabled ? "включён" : "выключен"}
            </Tag>}
        </Space>
        <Table size="small" tableLayout="fixed" rowKey="ref" loading={loading}
            columns={columns} dataSource={state?.items || []} pagination={false} />
        <Space style={{ marginTop: 8 }}>
            <Button disabled={!offset || loading} onClick={() => setOffset(v => Math.max(0, v - pageSize))}>Назад</Button>
            <Button disabled={loading || offset + pageSize >= (state?.total || 0)} onClick={() => setOffset(v => v + pageSize)}>Далее</Button>
        </Space>
        <Modal open={!!selected} title={`Документ УНФ · ${selected?.number || '—'}`} width={850}
            onCancel={() => setSelected(null)} footer={null} destroyOnClose>
            {detail ? <>
                <Space wrap style={{ marginBottom: 12 }}>
                    <Tag>{operations[detail.operation] || detail.operation || '—'}</Tag>
                    <Tag color={detail.posted && !detail.deleted ? 'green' : 'gold'}>
                        {detail.deleted ? 'Удалён' : detail.posted ? 'Проведён' : 'Не проведён'}</Tag>
                    <Typography.Text>Сумма {raw.СуммаДокумента ?? '—'}</Typography.Text>
                    {directory[raw.Контрагент_Key]?.name && <Tag>{directory[raw.Контрагент_Key].name}</Tag>}
                    {directory[raw.Организация_Key]?.name && <Tag>{directory[raw.Организация_Key].name}</Tag>}
                </Space>
                <Table size="small" tableLayout="fixed" pagination={false} dataSource={rows}
                    rowKey={(row, index) => row.LineNumber || index} columns={[
                        { title: 'Номенклатура', width: '55%', render: (_, row) =>
                            <OneCCompactText value={productLabel(row)} /> },
                        { title: 'Кол-во', width: '15%', dataIndex: 'Количество' },
                        { title: 'Цена', width: '15%', dataIndex: 'Цена' },
                        { title: 'Сумма', width: '15%', render: (_, row) => row.Всего ?? row.Сумма ?? '—' },
                    ]} />
                {detail.import_error && <Alert type="warning" showIcon style={{ marginTop: 8 }} message={detail.import_error} />}
                {canImport && <Space wrap style={{ marginTop: 16 }}>
                    {returnOperations.has(detail.operation) && <InputNumber min={1} precision={0} value={basisId} onChange={setBasisId}
                        placeholder={kind === 'inbound_receipts' ? 'ID реализации (при необходимости)' : 'ID поступления (при необходимости)'}
                        style={{ width: 210 }} />}
                    <Button type="primary" loading={saving} onClick={importDocument}>Создать документ</Button>
                </Space>}
                <Typography.Paragraph copyable={{ text: JSON.stringify(raw, null, 2) }} style={{ marginTop: 12 }}>
                    GUID {detail.ref}
                </Typography.Paragraph>
            </> : <Typography.Text type="secondary">Загрузка документа…</Typography.Text>}
        </Modal>
    </Card>;
}
