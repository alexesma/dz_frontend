import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, DatePicker, Popconfirm, Space, Table, Tabs, Typography, message } from 'antd';
import OneCCompactText from './OneCCompactText';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import {
    applyOneCShipmentReapply,
    getOneCOperatorIssues,
    previewOneCShipmentReapply,
    retryOneCShipmentShortage,
} from '../api/oneC';
import { describeApiError } from '../utils/apiError';

const { RangePicker } = DatePicker;
const { Text } = Typography;

const skipReasons = {
    already_sent_to_one_c: 'Уже передана в УНФ',
    already_synced_or_missing: 'Уже синхронизирована или недоступна',
    production_correction_required: 'Требуется корректировка выпуска',
};

const showDate = (date) => date ? dayjs(date).format('DD.MM.YYYY') : '—';
const showError = (error, fallback) => message.error(describeApiError(error, fallback));

function IssueTable({ kind }) {
    const [rows, setRows] = useState([]);
    const [nextId, setNextId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [retrying, setRetrying] = useState(null);

    const load = useCallback(async (beforeId) => {
        setLoading(true);
        try {
            const { data } = await getOneCOperatorIssues({ kind, before_id: beforeId });
            setRows((current) => beforeId ? [...current, ...data.items] : data.items);
            setNextId(data.next_before_id);
        } catch (error) {
            showError(error, 'Не удалось загрузить расхождения');
        } finally {
            setLoading(false);
        }
    }, [kind]);

    useEffect(() => {
        void load();
    }, [load]);

    async function retry(shipmentId) {
        setRetrying(shipmentId);
        try {
            const { data } = await retryOneCShipmentShortage(shipmentId);
            if (data.written) {
                message.success(`Списано изделий: ${data.written}`);
            } else {
                message.warning('Списание пока невозможно. Проверьте коды, партии и статус выгрузки.');
            }
            await load();
        } catch (error) {
            showError(error, 'Не удалось повторить списание');
        } finally {
            setRetrying(null);
        }
    }

    const columns = [
        {
            title: 'Документ',
            width: '18%',
            render: (_, row) => (
                <Link to={kind === 'supplier'
                    ? `/documents/incoming?openId=${row.document_id}`
                    : `/warehouse/shipments/${row.document_id}`}>
                    {row.number || `№${row.document_id}`}
                </Link>
            ),
        },
        { title: 'Дата', dataIndex: 'date', width: '14%', render: showDate },
        {
            title: 'Проблема',
            width: '38%',
            render: (_, row) => (
                <Space direction="vertical" size={0}>
                    <OneCCompactText value={row.reason} title="Причина расхождения" />
                    <Text type="secondary">
                        {kind === 'unmatched'
                            ? `Строк: ${row.quantity}`
                            : `${row.article ? `${row.article} · ` : ''}${row.shortage ?? row.quantity} шт.`}
                    </Text>
                </Space>
            ),
        },
        {
            title: 'Следующее действие',
            width: '30%',
            render: (_, row) => (
                <Space direction="vertical" size={0}>
                    <OneCCompactText value={row.action} title="Следующее действие" />
                    {kind === 'marking' && row.shortage > 0 && (
                        <Button size="small" loading={retrying === row.document_id}
                            disabled={retrying !== null}
                            onClick={() => retry(row.document_id)}>
                            Повторить списание
                        </Button>
                    )}
                </Space>
            ),
        },
    ];

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <Button loading={loading} onClick={() => load()}>Обновить список</Button>
            <Table rowKey="id" size="small" loading={loading} columns={columns} dataSource={rows}
                pagination={false} tableLayout="fixed" locale={{ emptyText: 'Расхождений нет' }} />
            {nextId && <Button loading={loading} onClick={() => load(nextId)}>Показать ещё</Button>}
        </Space>
    );
}

function ReapplyPanel({ onApplied }) {
    const [period, setPeriod] = useState(null);
    const [preview, setPreview] = useState(null);
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(null);
    const [nextShipment, setNextShipment] = useState(null);

    async function calculate(apply, afterId) {
        if (!period?.[0] || !period?.[1]) return;
        setBusy(apply ? 'apply' : 'preview');
        const values = {
            date_from: period[0].format('YYYY-MM-DD'),
            date_to: period[1].format('YYYY-MM-DD'),
        };
        try {
            if (apply) {
                const { data } = await applyOneCShipmentReapply({
                    ...values,
                    shipment_ids: preview.documents,
                });
                setResult(data);
                setPreview(null);
                await onApplied?.();
            } else {
                const { data } = await previewOneCShipmentReapply({
                    ...values,
                    after_shipment_id: afterId,
                });
                setPreview(data);
                setResult(null);
                setNextShipment(data.next_shipment_id);
            }
        } catch (error) {
            showError(error, apply ? 'Не удалось перепровести реализации' : 'Не удалось построить предпросмотр');
        } finally {
            setBusy(null);
        }
    }

    const changes = preview?.changes || [];
    const stats = result || preview;
    const formatLine = (state) => (
        <Space direction="vertical" size={0}>
            <Text>Товар №{state.autopart_id} · заказ {state.customer_order_item_id || '—'}</Text>
            <Text>Себестоимость {state.cost_total ?? '—'} · недостача {state.shortage}</Text>
            <OneCCompactText title="Состав партий"
                value={`Партии ${state.lots.map((lot) => `№${lot.id ?? '—'} × ${lot.quantity}`).join(', ') || '—'}`} />
        </Space>
    );

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <Space wrap>
                <RangePicker value={period} disabled={Boolean(busy)} format="DD.MM.YYYY"
                    onChange={(value) => {
                        setPeriod(value); setPreview(null); setResult(null); setNextShipment(null);
                    }} />
                <Button type="primary" loading={busy === 'preview'}
                    disabled={!period || busy === 'apply'} onClick={() => calculate(false)}>
                    Предпросмотр
                </Button>
                {nextShipment && (
                    <Button disabled={Boolean(busy)} onClick={() => calculate(false, nextShipment)}>
                        Следующие 50
                    </Button>
                )}
                {!!preview?.documents?.length && (
                    <Popconfirm title="Перепровести реализации за выбранный период?"
                        description="Складские движения и события УНФ будут пересчитаны по текущим данным."
                        onConfirm={() => calculate(true)} okText="Перепровести" cancelText="Отмена">
                        <Button loading={busy === 'apply'} disabled={busy === 'preview'}>Перепровести</Button>
                    </Popconfirm>
                )}
            </Space>
            {stats && (
                <Alert showIcon type={result ? 'success' : 'info'}
                    message={`${result ? 'Перепроведено' : 'К перепроведению'} ${stats.documents.length} · пропущено ${stats.skipped.length} · итоговая недостача ${stats.shortage} шт.`}
                    description={stats.technical_receipt_ids.length
                        ? `Технические приходы: ${stats.technical_receipt_ids.join(', ')}` : undefined} />
            )}
            {!!stats?.skipped?.length && (
                <Space wrap>
                    {stats.skipped.map((id) => (
                        <Link key={id} to={`/warehouse/shipments/${id}`}>
                            №{id} · {skipReasons[stats.skip_reasons[id]] || 'Требуется проверка'}
                        </Link>
                    ))}
                </Space>
            )}
            {preview && (
                <>
                    <Text type="secondary">Номера новых партий в предпросмотре условные. При запуске расчёт повторяется на актуальных остатках.</Text>
                    <Table size="small" rowKey="item_id" dataSource={changes} tableLayout="fixed"
                        locale={{ emptyText: 'Изменений в строках нет' }} columns={[
                            {
                                title: 'Реализация',
                                render: (_, row) => (
                                    <Link to={`/warehouse/shipments/${row.shipment_id}`}>
                                        {row.shipment_number || `№${row.shipment_id}`} · {row.article || `строка ${row.item_id}`}
                                    </Link>
                                ),
                            },
                            { title: 'Сейчас', dataIndex: 'before', render: formatLine },
                            { title: 'После перепроведения', dataIndex: 'after', render: formatLine },
                        ]} />
                </>
            )}
        </Space>
    );
}

export default function OneCOperatorWorkspace({ onApplied }) {
    return (
        <Card title="Работа с расхождениями">
            <Tabs destroyOnHidden items={[
                { key: 'unmatched', label: 'Строки УПД', children: <IssueTable kind="unmatched" /> },
                { key: 'marking', label: 'Маркировка', children: <IssueTable kind="marking" /> },
                { key: 'supplier', label: 'Поставщики', children: <IssueTable kind="supplier" /> },
                { key: 'reapply', label: 'Перепроведение', children: <ReapplyPanel onApplied={onApplied} /> },
            ]} />
        </Card>
    );
}
